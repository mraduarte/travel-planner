import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { createValidationPipe } from './common/validation.js';
import { AppConfig } from './config/app-config.service.js';

/** Configuração compartilhada entre o servidor e os testes de integração. */
export function setupApp(app: INestApplication): void {
  const config = app.get(AppConfig);
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(cookieParser());
  app.useGlobalPipes(createValidationPipe());
  app.enableCors({ origin: config.webOrigin, credentials: true });
  app.enableShutdownHooks();
}
