import { Module } from '@nestjs/common';
import { TripsModule } from '../trips/trips.module.js';
import { CategoriesService } from './categories.service.js';
import { ListsService } from './lists.service.js';
import { PlaceCategoriesController, PlacesController } from './places.controller.js';
import { PlacesService } from './places.service.js';

@Module({
  imports: [TripsModule],
  controllers: [PlaceCategoriesController, PlacesController],
  providers: [CategoriesService, PlacesService, ListsService],
})
export class PlacesModule {}
