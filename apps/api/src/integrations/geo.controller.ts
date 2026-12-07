import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type GeoResult,
  type GeoSearchQueryData,
  geoSearchQuerySchema,
  type PlaceSearchQueryData,
  placeSearchQuerySchema,
  type PlaceSearchResult,
  type RouteQueryData,
  routeQuerySchema,
  type RouteResult,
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

  /** POST porque a lista de pontos não cabe bem numa query string. Não grava nada. */
  @Post('route')
  @HttpCode(HttpStatus.OK)
  @Throttle(SEARCH_LIMIT)
  route(@Body({ schema: routeQuerySchema }) body: RouteQueryData): Promise<RouteResult> {
    return this.geo.route(body);
  }
}
