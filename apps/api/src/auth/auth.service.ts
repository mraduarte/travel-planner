import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  type AuthResponse,
  ErrorCodes,
  type LoginInput,
  type RegisterInput,
} from '@travel/contracts';
import { AppException } from '../common/app-exception.js';
import { AppConfig } from '../config/app-config.service.js';
import type { UserRow } from '../db/schema.js';
import { toPublicUser, UsersRepository } from '../users/users.repository.js';
import { PasswordService } from './password.service.js';
import { RefreshTokenRepository } from './refresh-token.repository.js';
import { TokenService } from './token.service.js';

/** Janela em que reusar um token recém-girado é tratado como corrida entre abas, não roubo. */
export const REFRESH_GRACE_MS = 15_000;

export interface SessionResult {
  response: AuthResponse;
  refreshToken: string;
}

export interface ClientInfo {
  userAgent?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly config: AppConfig,
  ) {}

  async register(input: RegisterInput, client: ClientInfo): Promise<SessionResult> {
    const passwordHash = await this.passwords.hash(input.password);
    const user = await this.users.create({
      name: input.name,
      email: input.email,
      passwordHash,
    });
    if (!user) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCodes.EMAIL_IN_USE,
        'Já existe uma conta com este e-mail',
      );
    }
    return this.startSession(user, randomUUID(), client);
  }

  async login(input: LoginInput, client: ClientInfo): Promise<SessionResult> {
    const user = await this.users.findByEmail(input.email);
    if (!user) {
      await this.passwords.verifyAgainstDummy(input.password);
      throw this.invalidCredentials();
    }
    const valid = await this.passwords.verify(user.passwordHash, input.password);
    if (!valid) throw this.invalidCredentials();
    return this.startSession(user, randomUUID(), client);
  }

  async refresh(refreshToken: string | undefined, client: ClientInfo): Promise<SessionResult> {
    if (!refreshToken) throw this.refreshInvalid();
    const current = await this.refreshTokens.findByHash(this.tokens.hashRefreshToken(refreshToken));
    if (!current) throw this.refreshInvalid();

    if (current.revokedAt) {
      // Duas abas renovando ao mesmo tempo: a outra já recebeu o sucessor (o cookie é compartilhado).
      if (current.replacedById && Date.now() - current.revokedAt.getTime() < REFRESH_GRACE_MS) {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCodes.REFRESH_CONFLICT,
          'A sessão acabou de ser renovada. Tente novamente.',
        );
      }
      // Token já usado: possível roubo. Encerra todas as sessões desta família.
      this.logger.warn(`Reuso de refresh token detectado; família ${current.familyId} revogada`);
      await this.refreshTokens.revokeFamily(current.familyId);
      throw this.refreshInvalid();
    }
    if (current.expiresAt.getTime() <= Date.now()) throw this.refreshInvalid();

    const user = await this.users.findById(current.userId);
    if (!user) throw this.refreshInvalid();

    const nextToken = this.tokens.generateRefreshToken();
    const rotated = await this.refreshTokens.rotate(current, {
      userId: user.id,
      familyId: current.familyId,
      tokenHash: this.tokens.hashRefreshToken(nextToken),
      expiresAt: new Date(Date.now() + this.config.refreshTokenTtlMs),
      userAgent: client.userAgent?.slice(0, 512),
    });
    if (!rotated) throw this.refreshInvalid();

    return {
      response: await this.buildResponse(user),
      refreshToken: nextToken,
    };
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const current = await this.refreshTokens.findByHash(this.tokens.hashRefreshToken(refreshToken));
    if (current) await this.refreshTokens.revokeFamily(current.familyId);
  }

  async me(userId: string) {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new AppException(HttpStatus.UNAUTHORIZED, ErrorCodes.UNAUTHORIZED, 'Sessão inválida');
    }
    return toPublicUser(user);
  }

  private async startSession(
    user: UserRow,
    familyId: string,
    client: ClientInfo,
  ): Promise<SessionResult> {
    const refreshToken = this.tokens.generateRefreshToken();
    await this.refreshTokens.insert({
      userId: user.id,
      familyId,
      tokenHash: this.tokens.hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + this.config.refreshTokenTtlMs),
      userAgent: client.userAgent?.slice(0, 512),
    });
    return { response: await this.buildResponse(user), refreshToken };
  }

  private async buildResponse(user: UserRow): Promise<AuthResponse> {
    return {
      accessToken: await this.tokens.signAccessToken(user.id),
      expiresIn: this.config.accessTokenTtlSeconds,
      user: toPublicUser(user),
    };
  }

  private invalidCredentials() {
    return new AppException(
      HttpStatus.UNAUTHORIZED,
      ErrorCodes.INVALID_CREDENTIALS,
      'E-mail ou senha incorretos',
    );
  }

  private refreshInvalid() {
    return new AppException(
      HttpStatus.UNAUTHORIZED,
      ErrorCodes.REFRESH_INVALID,
      'Sua sessão expirou. Entre novamente.',
    );
  }
}
