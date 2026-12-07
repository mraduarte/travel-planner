import { JwtService } from '@nestjs/jwt';
import type { AppConfig } from '../config/app-config.service.js';
import { TokenService } from './token.service.js';

const config = {
  jwtAccessSecret: 'unit-test-secret-with-at-least-32-chars',
  accessTokenTtlSeconds: 60,
} as AppConfig;

describe('TokenService', () => {
  const service = new TokenService(new JwtService(), config);

  it('assina e valida o access token', async () => {
    const token = await service.signAccessToken('user-1');
    await expect(service.verifyAccessToken(token)).resolves.toMatchObject({
      sub: 'user-1',
    });
  });

  it('rejeita token assinado com outro segredo', async () => {
    const other = new TokenService(new JwtService(), {
      ...config,
      jwtAccessSecret: 'another-secret-with-at-least-32-characters',
    } as AppConfig);
    const token = await other.signAccessToken('user-1');
    await expect(service.verifyAccessToken(token)).resolves.toBeNull();
  });

  it('gera refresh tokens únicos e com hash determinístico de 64 caracteres', () => {
    const a = service.generateRefreshToken();
    const b = service.generateRefreshToken();
    expect(a).not.toBe(b);
    expect(service.hashRefreshToken(a)).toHaveLength(64);
    expect(service.hashRefreshToken(a)).toBe(service.hashRefreshToken(a));
  });
});
