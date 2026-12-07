import { Module } from '@nestjs/common';
import { TripsModule } from '../trips/trips.module.js';
import { ActivitiesController } from './activities.controller.js';
import { ActivitiesService } from './activities.service.js';

@Module({
  imports: [TripsModule],
  controllers: [ActivitiesController],
  providers: [ActivitiesService],
})
export class ItineraryModule {}
