import type { AppConfig } from '../config/app-config.service.js';
import type { RefreshTokenRow, UserRow } from '../db/schema.js';
import type { UsersRepository } from '../users/users.repository.js';
import { AuthService } from './auth.service.js';
import type { PasswordService } from './password.service.js';
import type { RefreshTokenRepository } from './refresh-token.repository.js';
import type { TokenService } from './token.service.js';

const user: UserRow = {
  id: 'u1',
  name: 'Carlos',
  email: 'carlos@ex.com',
  passwordHash: 'hash',
  defaultCurrency: 'BRL',
  locale: 'pt-BR',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};

function tokenRow(overrides: Partial<RefreshTokenRow> = {}): RefreshTokenRow {
  return {
    id: 't1',
    userId: 'u1',
    familyId: 'f1',
    tokenHash: 'h',
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
    replacedById: null,
    userAgent: null,
    createdAt: new Date(),
    ...overrides,
  };
}

function setup() {
  const users = { findByEmail: vi.fn(), findById: vi.fn(), create: vi.fn() };
  const refreshTokens = {
    insert: vi.fn(),
    findByHash: vi.fn(),
    rotate: vi.fn(),
    revokeFamily: vi.fn(),
  };
  const passwords = {
    hash: vi.fn(),
    verify: vi.fn(),
    verifyAgainstDummy: vi.fn(),
  };
  const tokens = {
    signAccessToken: vi.fn().mockResolvedValue('access'),
    generateRefreshToken: vi.fn().mockReturnValue('refresh'),
    hashRefreshToken: vi.fn((t: string) => `hash:${t}`),
  };
  const config = {
    accessTokenTtlSeconds: 900,
    refreshTokenTtlMs: 1000,
  } as AppConfig;
  const service = new AuthService(
    users as unknown as UsersRepository,
    refreshTokens as unknown as RefreshTokenRepository,
    passwords as unknown as PasswordService,
    tokens as unknown as TokenService,
    config,
  );
  return { service, users, refreshTokens, passwords };
}

describe('AuthService', () => {
  it('gasta o tempo de verificação mesmo quando o e-mail não existe', async () => {
    const { service, users, passwords } = setup();
    users.findByEmail.mockResolvedValue(undefined);
    await expect(service.login({ email: 'x@y.com', password: 'p' }, {})).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(passwords.verifyAgainstDummy).toHaveBeenCalledOnce();
  });

  it('trata reuso logo após a rotação como corrida entre abas, sem revogar', async () => {
    const { service, refreshTokens } = setup();
    refreshTokens.findByHash.mockResolvedValue(
      tokenRow({ revokedAt: new Date(), replacedById: 't2' }),
    );
    await expect(service.refresh('old', {})).rejects.toMatchObject({
      code: 'REFRESH_CONFLICT',
    });
    expect(refreshTokens.revokeFamily).not.toHaveBeenCalled();
  });

  it('revoga a família ao detectar reuso de refresh token fora da janela de tolerância', async () => {
    const { service, refreshTokens } = setup();
    refreshTokens.findByHash.mockResolvedValue(
      tokenRow({
        revokedAt: new Date(Date.now() - 60_000),
        replacedById: 't2',
      }),
    );
    await expect(service.refresh('old', {})).rejects.toMatchObject({
      code: 'REFRESH_INVALID',
    });
    expect(refreshTokens.revokeFamily).toHaveBeenCalledWith('f1');
  });

  it('recusa refresh expirado sem girar', async () => {
    const { service, refreshTokens } = setup();
    refreshTokens.findByHash.mockResolvedValue(tokenRow({ expiresAt: new Date(Date.now() - 1) }));
    await expect(service.refresh('t', {})).rejects.toMatchObject({
      code: 'REFRESH_INVALID',
    });
    expect(refreshTokens.rotate).not.toHaveBeenCalled();
  });

  it('recusa quando outra requisição girou o mesmo token antes', async () => {
    const { service, users, refreshTokens } = setup();
    refreshTokens.findByHash.mockResolvedValue(tokenRow());
    users.findById.mockResolvedValue(user);
    refreshTokens.rotate.mockResolvedValue(null);
    await expect(service.refresh('t', {})).rejects.toMatchObject({
      code: 'REFRESH_INVALID',
    });
  });

  it('gira o token e devolve nova sessão', async () => {
    const { service, users, refreshTokens } = setup();
    refreshTokens.findByHash.mockResolvedValue(tokenRow());
    users.findById.mockResolvedValue(user);
    refreshTokens.rotate.mockResolvedValue(tokenRow({ id: 't2' }));
    const result = await service.refresh('t', {});
    expect(result.refreshToken).toBe('refresh');
    expect(result.response.user.email).toBe('carlos@ex.com');
    expect(refreshTokens.rotate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 't1' }),
      expect.objectContaining({ familyId: 'f1', tokenHash: 'hash:refresh' }),
    );
  });
});
