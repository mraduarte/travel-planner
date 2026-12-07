import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module.js';
import { TripsModule } from '../trips/trips.module.js';
import { TransportController } from './transport.controller.js';
import { TransportService } from './transport.service.js';

@Module({
  imports: [TripsModule, FinanceModule],
  controllers: [TransportController],
  providers: [TransportService],
})
export class TransportModule {}
