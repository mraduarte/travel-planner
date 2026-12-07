import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { type ApiError, type ErrorCode, ErrorCodes } from '@travel/contracts';
import type { Response } from 'express';

const codeByStatus: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCodes.VALIDATION_FAILED,
  [HttpStatus.UNAUTHORIZED]: ErrorCodes.UNAUTHORIZED,
  [HttpStatus.NOT_FOUND]: ErrorCodes.NOT_FOUND,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCodes.TOO_MANY_REQUESTS,
};

/** Converte qualquer erro para o formato único ApiError. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toApiError(exception);
    if (body.statusCode >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }
    response.status(body.statusCode).json(body);
  }

  private toApiError(exception: unknown): ApiError {
    if (!(exception instanceof HttpException)) {
      return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        code: ErrorCodes.INTERNAL,
        message: 'Erro inesperado. Tente novamente em instantes.',
      };
    }
    const statusCode = exception.getStatus();
    const raw = exception.getResponse();
    const payload = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    const message =
      typeof payload.message === 'string'
        ? payload.message
        : Array.isArray(payload.message)
          ? payload.message.join('; ')
          : exception.message;
    const code =
      (typeof payload.code === 'string' ? (payload.code as ErrorCode) : undefined) ??
      codeByStatus[statusCode] ??
      (statusCode >= 500 ? ErrorCodes.INTERNAL : ErrorCodes.VALIDATION_FAILED);
    const errors = Array.isArray(payload.errors)
      ? (payload.errors as ApiError['errors'])
      : undefined;
    return { statusCode, code, message, ...(errors ? { errors } : {}) };
  }
}
