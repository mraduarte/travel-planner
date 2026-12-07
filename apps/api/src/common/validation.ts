import { HttpStatus, StandardSchemaValidationPipe } from '@nestjs/common';
import { ErrorCodes } from '@travel/contracts';
import { AppException } from './app-exception.js';

export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_FAILED,
        'Alguns campos estão inválidos',
        issues.map((issue) => ({
          path: (issue.path ?? [])
            .map((segment) => (typeof segment === 'object' ? String(segment.key) : String(segment)))
            .join('.'),
          message: issue.message,
        })),
      ),
  });
}
