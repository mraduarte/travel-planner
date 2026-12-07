import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module.js';
import { TripsModule } from '../trips/trips.module.js';
import { ActivitiesController } from './activities.controller.js';
import { ActivitiesService } from './activities.service.js';

@Module({
  imports: [TripsModule, FinanceModule],
  controllers: [ActivitiesController],
  providers: [ActivitiesService],
})
export class ItineraryModule {}
