import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode } from '@travel/contracts';

/** Exceção de domínio com código estável que o front pode tratar. */
export class AppException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    message: string,
    readonly errors?: { path: string; message: string }[],
  ) {
    super({ statusCode: status, code, message, errors }, status);
  }
}
