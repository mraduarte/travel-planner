import { Controller, Get, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type GeoResult,
  type GeoSearchQueryData,
  geoSearchQuerySchema,
  type PlaceSearchQueryData,
  placeSearchQuerySchema,
  type PlaceSearchResult,
} from '@travel/contracts';
import { GeoService, type WithMeta } from './geo.service.js';

const SEARCH_LIMIT = { default: { limit: 30, ttl: 60_000 } };

@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('search')
  @Throttle(SEARCH_LIMIT)
  search(
    @Query({ schema: geoSearchQuerySchema }) query: GeoSearchQueryData,
  ): Promise<WithMeta<GeoResult[]>> {
    return this.geo.geocode(query);
  }

  @Get('places')
  @Throttle(SEARCH_LIMIT)
  places(
    @Query({ schema: placeSearchQuerySchema }) query: PlaceSearchQueryData,
  ): Promise<WithMeta<PlaceSearchResult[]>> {
    return this.geo.searchPlaces(query);
  }
}
