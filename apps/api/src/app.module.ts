import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './db/database.module.js';
import { HealthController } from './health/health.controller.js';
import { IntegrationsModule } from './integrations/integrations.module.js';
import { FinanceModule } from './finance/finance.module.js';
import { TransportModule } from './transport/transport.module.js';
import { ItineraryModule } from './itinerary/itinerary.module.js';
import { PlacesModule } from './places/places.module.js';
import { ReferenceModule } from './reference/reference.module.js';
import { TripsModule } from './trips/trips.module.js';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
      // Os testes de integração fazem muitos cadastros seguidos.
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
    AuthModule,
    ReferenceModule,
    TripsModule,
    IntegrationsModule,
    PlacesModule,
    ItineraryModule,
    FinanceModule,
    TransportModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
