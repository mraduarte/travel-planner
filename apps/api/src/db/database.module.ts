import { Module } from '@nestjs/common';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import { AppConfig } from '../config/app-config.service.js';

@Module({
  imports: [
    DrizzleModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        drizzle,
        connection: { connectionString: config.databaseUrl, max: 5 },
      }),
    }),
  ],
})
export class DatabaseModule {}
