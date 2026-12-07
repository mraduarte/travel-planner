import { Module } from '@nestjs/common';
import { DestinationsService } from './destinations.service.js';
import { TripAccessService } from './trip-access.service.js';
import { TripsController } from './trips.controller.js';
import { TripsService } from './trips.service.js';

@Module({
  controllers: [TripsController],
  providers: [TripsService, DestinationsService, TripAccessService],
  exports: [TripAccessService, TripsService],
})
export class TripsModule {}
