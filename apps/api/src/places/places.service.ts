import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type {
  CreatePlaceData,
  ListPlacesQueryData,
  Place,
  UpdatePlaceData,
} from '@travel/contracts';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  lte,
  notInArray,
  type SQL,
} from 'drizzle-orm';
import { badRequest, conflict, notFound } from '../common/errors.js';
import { haversineMeters } from '../common/geo.js';
import {
  activities,
  type PlaceRow,
  placeListItems,
  places,
  tripCities,
  tripCountries,
  trips,
} from '../db/schema.js';
import type { Database } from '../db/types.js';
import { TripAccessService } from '../trips/trip-access.service.js';
import { CategoriesService } from './categories.service.js';

type CityPoint = { id: string; lat: number | null; lng: number | null };

@Injectable()
export class PlacesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly access: TripAccessService,
    private readonly categories: CategoriesService,
  ) {}

  async list(userId: string, tripId: string, query: ListPlacesQueryData): Promise<Place[]> {
    await this.access.getOwned(userId, tripId);
    const conditions: SQL[] = [eq(places.tripId, tripId)];
    if (query.cityId) conditions.push(eq(places.cityId, query.cityId));
    if (query.categoryId) conditions.push(eq(places.categoryId, query.categoryId));
    if (query.favorite !== undefined) conditions.push(eq(places.isFavorite, query.favorite));
    if (query.q) conditions.push(ilike(places.name, `%${query.q.replace(/[%_\\]/g, '\\$&')}%`));
    if (query.minRating !== undefined) conditions.push(gte(places.rating, String(query.minRating)));
    if (query.maxPriceLevel !== undefined)
      conditions.push(lte(places.priceLevel, query.maxPriceLevel));
    if (query.scheduled !== undefined) {
      const scheduled = this.db
        .select({ id: activities.placeId })
        .from(activities)
        .where(
          and(
            eq(activities.tripId, tripId),
            isNotNull(activities.placeId),
            isNotNull(activities.dayIndex),
          ),
        );
      conditions.push(
        query.scheduled ? inArray(places.id, scheduled) : notInArray(places.id, scheduled),
      );
    }
    if (query.listId) {
      const inList = this.db
        .select({ id: placeListItems.placeId })
        .from(placeListItems)
        .where(eq(placeListItems.listId, query.listId));
      conditions.push(inArray(places.id, inList));
    }
    const order =
      query.sort === 'name'
        ? [asc(places.name)]
        : query.sort === 'rating'
          ? [desc(places.rating), asc(places.name)]
          : [desc(places.createdAt)];
    const rows = await this.db
      .select()
      .from(places)
      .where(and(...conditions))
      .orderBy(...order);
    const result = await this.toPlaces(tripId, rows);
    if (query.sort === 'distance') {
      result.sort(
        (a, b) => (a.distanceFromCityMeters ?? Infinity) - (b.distanceFromCityMeters ?? Infinity),
      );
    }
    return result;
  }

  async create(userId: string, tripId: string, input: CreatePlaceData): Promise<Place> {
    await this.access.getOwned(userId, tripId);
    await this.categories.getOwned(userId, input.categoryId);
    if (input.cityId) await this.assertCity(tripId, input.cityId);
    if (input.providerRef) {
      const [dup] = await this.db
        .select({ id: places.id })
        .from(places)
        .where(and(eq(places.tripId, tripId), eq(places.providerRef, input.providerRef)))
        .limit(1);
      if (dup) throw conflict('Este lugar já está salvo nesta viagem');
    }
    const [row] = await this.db
      .insert(places)
      .values({ ...this.toColumns(input), tripId, name: input.name, categoryId: input.categoryId })
      .returning();
    await this.touch(tripId);
    return (await this.toPlaces(tripId, [row!]))[0]!;
  }

  async update(
    userId: string,
    tripId: string,
    placeId: string,
    input: UpdatePlaceData,
  ): Promise<Place> {
    await this.access.getOwned(userId, tripId);
    await this.getPlace(tripId, placeId);
    if (input.categoryId) await this.categories.getOwned(userId, input.categoryId);
    if (input.cityId) await this.assertCity(tripId, input.cityId);
    const values = this.toColumns(input);
    const [row] =
      Object.keys(values).length > 0
        ? await this.db.update(places).set(values).where(eq(places.id, placeId)).returning()
        : await this.db.select().from(places).where(eq(places.id, placeId));
    return (await this.toPlaces(tripId, [row!]))[0]!;
  }

  async remove(userId: string, tripId: string, placeId: string): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.getPlace(tripId, placeId);
    await this.db.delete(places).where(eq(places.id, placeId));
    await this.touch(tripId);
  }

  async getPlace(tripId: string, placeId: string): Promise<PlaceRow> {
    const [row] = await this.db
      .select()
      .from(places)
      .where(and(eq(places.id, placeId), eq(places.tripId, tripId)))
      .limit(1);
    if (!row) throw notFound('Lugar');
    return row;
  }

  private toColumns(input: UpdatePlaceData): Partial<typeof places.$inferInsert> {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined) continue;
      out[key] = key === 'rating' && value !== null ? String(value) : value;
    }
    if (input.entryPrice && !input.entryPriceSource && !('entryPriceSource' in out)) {
      out.entryPriceSource = 'MANUAL';
    }
    return out as Partial<typeof places.$inferInsert>;
  }

  private async assertCity(tripId: string, cityId: string) {
    const [row] = await this.db
      .select({ id: tripCities.id })
      .from(tripCities)
      .innerJoin(tripCountries, eq(tripCountries.id, tripCities.tripCountryId))
      .where(and(eq(tripCities.id, cityId), eq(tripCountries.tripId, tripId)))
      .limit(1);
    if (!row) throw badRequest('Cidade não pertence a esta viagem', 'cityId');
  }

  private async toPlaces(tripId: string, rows: PlaceRow[]): Promise<Place[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const memberships = await this.db
      .select()
      .from(placeListItems)
      .where(inArray(placeListItems.placeId, ids));
    const listsByPlace = new Map<string, string[]>();
    for (const m of memberships)
      listsByPlace.set(m.placeId, [...(listsByPlace.get(m.placeId) ?? []), m.listId]);

    const scheduledRows = await this.db
      .select({ placeId: activities.placeId, dayIndex: activities.dayIndex })
      .from(activities)
      .where(and(inArray(activities.placeId, ids), isNotNull(activities.dayIndex)));
    const daysByPlace = new Map<string, number[]>();
    for (const r of scheduledRows) {
      if (!r.placeId || r.dayIndex === null) continue;
      const list = daysByPlace.get(r.placeId) ?? [];
      if (!list.includes(r.dayIndex)) list.push(r.dayIndex);
      daysByPlace.set(
        r.placeId,
        list.sort((a, b) => a - b),
      );
    }

    const cityIds = [
      ...new Set(rows.map((r) => r.cityId).filter((id): id is string => id !== null)),
    ];
    const cities: CityPoint[] =
      cityIds.length > 0
        ? await this.db
            .select({ id: tripCities.id, lat: tripCities.lat, lng: tripCities.lng })
            .from(tripCities)
            .where(inArray(tripCities.id, cityIds))
        : [];
    const cityById = new Map(cities.map((c) => [c.id, c]));

    return rows.map((row) => {
      const city = row.cityId ? cityById.get(row.cityId) : undefined;
      const distance =
        city && city.lat !== null && city.lng !== null && row.lat !== null && row.lng !== null
          ? haversineMeters({ lat: city.lat, lng: city.lng }, { lat: row.lat, lng: row.lng })
          : null;
      return {
        id: row.id,
        tripId,
        cityId: row.cityId,
        categoryId: row.categoryId,
        name: row.name,
        description: row.description,
        address: row.address,
        lat: row.lat,
        lng: row.lng,
        providerRef: row.providerRef,
        website: row.website,
        bookingUrl: row.bookingUrl,
        photoUrl: row.photoUrl,
        openingHours: row.openingHours,
        rating: row.rating !== null ? Number(row.rating) : null,
        priceLevel: row.priceLevel,
        entryPrice: row.entryPrice,
        entryCurrency: row.entryCurrency,
        entryPriceSource: row.entryPriceSource,
        visitMinutes: row.visitMinutes,
        isFavorite: row.isFavorite,
        notes: row.notes,
        listIds: listsByPlace.get(row.id) ?? [],
        scheduledDays: daysByPlace.get(row.id) ?? [],
        distanceFromCityMeters: distance,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  private async touch(tripId: string) {
    await this.db.update(trips).set({ updatedAt: new Date() }).where(eq(trips.id, tripId));
  }
}
