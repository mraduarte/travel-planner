import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type AuthResponse,
  ErrorCodes,
  loginSchema,
  type LoginInput,
  registerSchema,
  type RegisterInput,
  type User,
} from '@travel/contracts';
import type { Request, Response } from 'express';
import { AppException } from '../common/app-exception.js';
import { AppConfig } from '../config/app-config.service.js';
import { AuthService, type SessionResult } from './auth.service.js';
import { CurrentUser, Public } from './decorators.js';

export const REFRESH_COOKIE = 'tp_refresh';
const REFRESH_COOKIE_PATH = '/api/auth';
const AUTH_LIMIT = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfig,
  ) {}

  @Public()
  @Throttle(AUTH_LIMIT)
  @Post('register')
  async register(
    @Body({ schema: registerSchema }) body: RegisterInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.withCookie(res, await this.auth.register(body, this.client(req)));
  }

  @Public()
  @Throttle(AUTH_LIMIT)
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.withCookie(res, await this.auth.login(body, this.client(req)));
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    try {
      return this.withCookie(res, await this.auth.refresh(this.readCookie(req), this.client(req)));
    } catch (error) {
      // Em corrida entre abas, o cookie atual já é o novo token: não apagar.
      if (!(error instanceof AppException && error.code === ErrorCodes.REFRESH_CONFLICT)) {
        this.clearCookie(res);
      }
      throw error;
    }
  }

  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(this.readCookie(req));
    this.clearCookie(res);
  }

  @Get('me')
  me(@CurrentUser('id') userId: string): Promise<User> {
    return this.auth.me(userId);
  }

  private withCookie(res: Response, session: SessionResult): AuthResponse {
    res.cookie(REFRESH_COOKIE, session.refreshToken, {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
      maxAge: this.config.refreshTokenTtlMs,
    });
    return session.response;
  }

  private clearCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
    });
  }

  private readCookie(req: Request): string | undefined {
    const value: unknown = req.cookies?.[REFRESH_COOKIE];
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  }

  private client(req: Request) {
    return { userAgent: req.get('user-agent') ?? undefined };
  }
}
