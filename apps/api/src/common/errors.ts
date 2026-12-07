import { HttpStatus } from '@nestjs/common';
import { ErrorCodes } from '@travel/contracts';
import { AppException } from './app-exception.js';

export const notFound = (what: string) =>
  new AppException(HttpStatus.NOT_FOUND, ErrorCodes.NOT_FOUND, `${what} não encontrado(a)`);

export const conflict = (message: string) =>
  new AppException(HttpStatus.CONFLICT, ErrorCodes.CONFLICT, message);

export const badRequest = (message: string, path?: string) =>
  new AppException(
    HttpStatus.BAD_REQUEST,
    ErrorCodes.VALIDATION_FAILED,
    message,
    path ? [{ path, message }] : undefined,
  );
