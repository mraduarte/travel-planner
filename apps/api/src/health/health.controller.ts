import { Controller, Get, HttpStatus } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { ErrorCodes } from '@travel/contracts';
import { sql } from 'drizzle-orm';
import { Public } from '../auth/decorators.js';
import { AppException } from '../common/app-exception.js';
import type { Database } from '../db/types.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  @Get()
  async check() {
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCodes.INTERNAL,
        'Banco de dados indisponível',
      );
    }
    return { status: 'ok', database: 'up', time: new Date().toISOString() };
  }
}
