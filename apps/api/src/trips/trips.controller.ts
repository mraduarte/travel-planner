import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  type AddTripCityData,
  addTripCitySchema,
  type AddTripCountryData,
  addTripCountrySchema,
  type CreateTripData,
  createTripSchema,
  idParamSchema,
  reorderSchema,
  type ReorderInput,
  type TripCity,
  type TripCountry,
  type TripDetail,
  type TripSummary,
  type UpdateTripCityData,
  updateTripCitySchema,
  type UpdateTripCountryData,
  updateTripCountrySchema,
  type UpdateTripData,
  updateTripSchema,
} from '@travel/contracts';
import { CurrentUser } from '../auth/decorators.js';
import { DestinationsService } from './destinations.service.js';
import { TripsService } from './trips.service.js';

const id = { schema: idParamSchema };

@Controller('trips')
export class TripsController {
  constructor(
    private readonly trips: TripsService,
    private readonly destinations: DestinationsService,
  ) {}

  @Get()
  list(@CurrentUser('id') userId: string): Promise<TripSummary[]> {
    return this.trips.list(userId);
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createTripSchema }) body: CreateTripData,
  ): Promise<TripDetail> {
    return this.trips.create(userId, body);
  }

  @Get(':tripId')
  get(@CurrentUser('id') userId: string, @Param('tripId', id) tripId: string): Promise<TripDetail> {
    return this.trips.get(userId, tripId);
  }

  @Patch(':tripId')
  update(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: updateTripSchema }) body: UpdateTripData,
  ): Promise<TripDetail> {
    return this.trips.update(userId, tripId, body);
  }

  @Delete(':tripId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser('id') userId: string, @Param('tripId', id) tripId: string): Promise<void> {
    return this.trips.remove(userId, tripId);
  }

  @Post(':tripId/countries')
  addCountry(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: addTripCountrySchema }) body: AddTripCountryData,
  ): Promise<TripCountry> {
    return this.destinations.addCountry(userId, tripId, body);
  }

  @Put(':tripId/countries/order')
  @HttpCode(HttpStatus.NO_CONTENT)
  reorderCountries(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Body({ schema: reorderSchema }) body: ReorderInput,
  ): Promise<void> {
    return this.destinations.reorderCountries(userId, tripId, body.ids);
  }

  @Patch(':tripId/countries/:countryId')
  updateCountry(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('countryId', id) countryId: string,
    @Body({ schema: updateTripCountrySchema }) body: UpdateTripCountryData,
  ): Promise<TripCountry> {
    return this.destinations.updateCountry(userId, tripId, countryId, body);
  }

  @Delete(':tripId/countries/:countryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeCountry(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('countryId', id) countryId: string,
  ): Promise<void> {
    return this.destinations.removeCountry(userId, tripId, countryId);
  }

  @Post(':tripId/countries/:countryId/cities')
  addCity(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('countryId', id) countryId: string,
    @Body({ schema: addTripCitySchema }) body: AddTripCityData,
  ): Promise<TripCity> {
    return this.destinations.addCity(userId, tripId, countryId, body);
  }

  @Put(':tripId/countries/:countryId/cities/order')
  @HttpCode(HttpStatus.NO_CONTENT)
  reorderCities(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('countryId', id) countryId: string,
    @Body({ schema: reorderSchema }) body: ReorderInput,
  ): Promise<void> {
    return this.destinations.reorderCities(userId, tripId, countryId, body.ids);
  }

  @Patch(':tripId/cities/:cityId')
  updateCity(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('cityId', id) cityId: string,
    @Body({ schema: updateTripCitySchema }) body: UpdateTripCityData,
  ): Promise<TripCity> {
    return this.destinations.updateCity(userId, tripId, cityId, body);
  }

  @Delete(':tripId/cities/:cityId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeCity(
    @CurrentUser('id') userId: string,
    @Param('tripId', id) tripId: string,
    @Param('cityId', id) cityId: string,
  ): Promise<void> {
    return this.destinations.removeCity(userId, tripId, cityId);
  }
}
