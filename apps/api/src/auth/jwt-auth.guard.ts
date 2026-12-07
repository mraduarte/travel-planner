import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCodes } from '@travel/contracts';
import { AppException } from '../common/app-exception.js';
import { type AuthenticatedRequest, IS_PUBLIC_KEY } from './decorators.js';
import { TokenService } from './token.service.js';

/** Guard global: toda rota exige Bearer token válido, exceto as marcadas com @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const payload = token ? await this.tokens.verifyAccessToken(token) : null;
    if (!payload) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.UNAUTHORIZED,
        'Sessão expirada ou inválida',
      );
    }
    request.user = { id: payload.sub };
    return true;
  }
}
