import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type {
  CreateTripData,
  TripCity,
  TripCountry,
  TripDetail,
  TripSummary,
  UpdateTripData,
} from '@travel/contracts';
import { asc, count, desc, eq, inArray } from 'drizzle-orm';
import {
  places,
  type TripCityRow,
  tripCities,
  type TripCountryRow,
  tripCountries,
  type TripRow,
  trips,
} from '../db/schema.js';
import type { Database } from '../db/types.js';
import { badRequest } from '../common/errors.js';
import { CountryReferenceService } from '../reference/country-reference.service.js';
import { cityNights, tripDays } from './days.js';
import { TripAccessService } from './trip-access.service.js';

@Injectable()
export class TripsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly access: TripAccessService,
    private readonly countriesRef: CountryReferenceService,
  ) {}

  async list(userId: string): Promise<TripSummary[]> {
    const rows = await this.db
      .select()
      .from(trips)
      .where(eq(trips.userId, userId))
      .orderBy(desc(trips.updatedAt));
    return this.summarize(rows);
  }

  async get(userId: string, tripId: string): Promise<TripDetail> {
    const trip = await this.access.getOwned(userId, tripId);
    const [summary] = await this.summarize([trip]);
    const destinations = await this.destinations([trip.id]);
    return { ...summary!, destinations: destinations.get(trip.id) ?? [] };
  }

  async create(userId: string, input: CreateTripData): Promise<TripDetail> {
    const [row] = await this.db
      .insert(trips)
      .values({ ...this.toColumns(input), name: input.name, userId })
      .returning();
    return this.get(userId, row!.id);
  }

  async update(userId: string, tripId: string, input: UpdateTripData): Promise<TripDetail> {
    const current = await this.access.getOwned(userId, tripId);
    const values = this.toColumns(input);
    const startDate = 'startDate' in values ? values.startDate : current.startDate;
    const endDate = 'endDate' in values ? values.endDate : current.endDate;
    if (startDate && endDate && startDate > endDate) {
      throw badRequest('A data final precisa ser depois da inicial', 'endDate');
    }
    if (Object.keys(values).length > 0) {
      await this.db.update(trips).set(values).where(eq(trips.id, tripId));
    }
    return this.get(userId, tripId);
  }

  async remove(userId: string, tripId: string): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.db.delete(trips).where(eq(trips.id, tripId));
  }

  /** Converte a entrada validada em colunas, só com os campos presentes. */
  private toColumns(input: UpdateTripData): Partial<typeof trips.$inferInsert> {
    const out: Partial<typeof trips.$inferInsert> = {};
    const set = <K extends keyof typeof trips.$inferInsert>(key: K, value: unknown) => {
      if (value !== undefined) out[key] = value as (typeof trips.$inferInsert)[K];
    };
    set('name', input.name);
    set('description', input.description);
    set('coverImageUrl', input.coverImageUrl);
    set('startDate', input.startDate);
    set('endDate', input.endDate);
    set('plannedDays', input.plannedDays);
    set('travelers', input.travelers);
    set('budgetAmount', input.budgetAmount);
    set('currency', input.currency);
    set('travelStyle', input.travelStyle);
    set('status', input.status);
    set('notes', input.notes);
    return out;
  }

  private async summarize(rows: TripRow[]): Promise<TripSummary[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const destinations = await this.destinations(ids);
    const placeCounts = await this.db
      .select({ tripId: places.tripId, total: count() })
      .from(places)
      .where(inArray(places.tripId, ids))
      .groupBy(places.tripId);
    const placesByTrip = new Map(placeCounts.map((p) => [p.tripId, Number(p.total)]));

    return rows.map((row) => {
      const countries = destinations.get(row.id) ?? [];
      const cities = countries.flatMap((c) => c.cities);
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        coverImageUrl: row.coverImageUrl,
        startDate: row.startDate,
        endDate: row.endDate,
        plannedDays: row.plannedDays,
        days: tripDays(
          row,
          cities.map((c) => c.nights),
        ),
        travelers: row.travelers,
        budgetAmount: row.budgetAmount,
        currency: row.currency,
        travelStyle: row.travelStyle,
        status: row.status,
        notes: row.notes,
        countries: countries.map((c) => ({ code: c.countryCode, name: c.name, flag: c.flag })),
        cityCount: cities.length,
        placeCount: placesByTrip.get(row.id) ?? 0,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  /** Países e cidades de várias viagens, já ordenados. */
  async destinations(tripIds: string[]): Promise<Map<string, TripCountry[]>> {
    const result = new Map<string, TripCountry[]>();
    if (tripIds.length === 0) return result;
    const countryRows = await this.db
      .select()
      .from(tripCountries)
      .where(inArray(tripCountries.tripId, tripIds))
      .orderBy(asc(tripCountries.position));
    const countryIds = countryRows.map((c) => c.id);
    const cityRows =
      countryIds.length === 0
        ? []
        : await this.db
            .select()
            .from(tripCities)
            .where(inArray(tripCities.tripCountryId, countryIds))
            .orderBy(asc(tripCities.position));

    const citiesByCountry = new Map<string, TripCity[]>();
    for (const city of cityRows) {
      const list = citiesByCountry.get(city.tripCountryId) ?? [];
      list.push(toTripCity(city));
      citiesByCountry.set(city.tripCountryId, list);
    }
    for (const country of countryRows) {
      const list = result.get(country.tripId) ?? [];
      list.push(this.toTripCountry(country, citiesByCountry.get(country.id) ?? []));
      result.set(country.tripId, list);
    }
    return result;
  }

  toTripCountry(row: TripCountryRow, cities: TripCity[]): TripCountry {
    const ref = this.countriesRef.find(row.countryCode);
    return {
      id: row.id,
      tripId: row.tripId,
      countryCode: row.countryCode,
      name: ref?.name ?? row.countryCode,
      flag: ref?.flag ?? '',
      currencies: ref?.currencies.map((c) => c.code) ?? [],
      languages: ref?.languages ?? [],
      arrivalDate: row.arrivalDate,
      departureDate: row.departureDate,
      plannedDays: row.plannedDays,
      budgetAmount: row.budgetAmount,
      notes: row.notes,
      position: row.position,
      cities,
    };
  }
}

export function toTripCity(row: TripCityRow): TripCity {
  return {
    id: row.id,
    tripCountryId: row.tripCountryId,
    name: row.name,
    lat: row.lat,
    lng: row.lng,
    providerRef: row.providerRef,
    arrivalDate: row.arrivalDate,
    departureDate: row.departureDate,
    plannedNights: row.plannedNights,
    nights: cityNights(row),
    budgetAmount: row.budgetAmount,
    notes: row.notes,
    position: row.position,
  };
}
