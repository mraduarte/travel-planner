import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type {
  AddTripCityData,
  AddTripCountryData,
  TripCity,
  TripCountry,
  UpdateTripCityData,
  UpdateTripCountryData,
} from '@travel/contracts';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { badRequest, conflict, notFound } from '../common/errors.js';
import { isSamePermutation, positionAfter, positionsFor } from '../common/ordering.js';
import { tripCities, tripCountries, trips } from '../db/schema.js';
import type { Database } from '../db/types.js';
import { CountryReferenceService } from '../reference/country-reference.service.js';
import { TripAccessService } from './trip-access.service.js';
import { toTripCity, TripsService } from './trips.service.js';

function checkRange(
  start: string | null | undefined,
  end: string | null | undefined,
  path: string,
) {
  if (start && end && start > end) throw badRequest('A saída precisa ser depois da chegada', path);
}

function defined<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

/** Países e cidades de uma viagem: cadastro, edição e reordenação. */
@Injectable()
export class DestinationsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly access: TripAccessService,
    private readonly trips: TripsService,
    private readonly countriesRef: CountryReferenceService,
  ) {}

  async addCountry(
    userId: string,
    tripId: string,
    input: AddTripCountryData,
  ): Promise<TripCountry> {
    await this.access.getOwned(userId, tripId);
    if (!this.countriesRef.exists(input.countryCode))
      throw badRequest('País desconhecido', 'countryCode');
    checkRange(input.arrivalDate, input.departureDate, 'departureDate');

    const [last] = await this.db
      .select({ position: tripCountries.position })
      .from(tripCountries)
      .where(eq(tripCountries.tripId, tripId))
      .orderBy(desc(tripCountries.position))
      .limit(1);

    const [row] = await this.db
      .insert(tripCountries)
      .values({
        ...defined(input),
        tripId,
        countryCode: input.countryCode,
        position: positionAfter(last?.position),
      })
      .onConflictDoNothing({ target: [tripCountries.tripId, tripCountries.countryCode] })
      .returning();
    if (!row) throw conflict('Este país já está na viagem');
    await this.touch(tripId);
    return this.trips.toTripCountry(row, []);
  }

  async updateCountry(
    userId: string,
    tripId: string,
    countryId: string,
    input: UpdateTripCountryData,
  ): Promise<TripCountry> {
    await this.access.getOwned(userId, tripId);
    const current = await this.getCountry(tripId, countryId);
    checkRange(
      input.arrivalDate !== undefined ? input.arrivalDate : current.arrivalDate,
      input.departureDate !== undefined ? input.departureDate : current.departureDate,
      'departureDate',
    );
    const values = defined(input);
    const [row] =
      Object.keys(values).length > 0
        ? await this.db
            .update(tripCountries)
            .set(values)
            .where(eq(tripCountries.id, countryId))
            .returning()
        : [current];
    await this.touch(tripId);
    const cities = await this.citiesOf([countryId]);
    return this.trips.toTripCountry(row!, cities);
  }

  async removeCountry(userId: string, tripId: string, countryId: string): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.getCountry(tripId, countryId);
    await this.db.delete(tripCountries).where(eq(tripCountries.id, countryId));
    await this.touch(tripId);
  }

  async reorderCountries(userId: string, tripId: string, ids: string[]): Promise<void> {
    await this.access.getOwned(userId, tripId);
    const current = await this.db
      .select({ id: tripCountries.id })
      .from(tripCountries)
      .where(eq(tripCountries.tripId, tripId));
    if (
      !isSamePermutation(
        current.map((c) => c.id),
        ids,
      )
    ) {
      throw badRequest('A nova ordem precisa conter todos os países da viagem', 'ids');
    }
    const positions = positionsFor(ids.length);
    await this.db.transaction(async (tx) => {
      for (const [index, id] of ids.entries()) {
        await tx
          .update(tripCountries)
          .set({ position: positions[index]! })
          .where(eq(tripCountries.id, id));
      }
    });
    await this.touch(tripId);
  }

  async addCity(
    userId: string,
    tripId: string,
    countryId: string,
    input: AddTripCityData,
  ): Promise<TripCity> {
    await this.access.getOwned(userId, tripId);
    await this.getCountry(tripId, countryId);
    checkRange(input.arrivalDate, input.departureDate, 'departureDate');
    const [last] = await this.db
      .select({ position: tripCities.position })
      .from(tripCities)
      .where(eq(tripCities.tripCountryId, countryId))
      .orderBy(desc(tripCities.position))
      .limit(1);
    const [row] = await this.db
      .insert(tripCities)
      .values({
        ...defined(input),
        name: input.name,
        tripCountryId: countryId,
        position: positionAfter(last?.position),
      })
      .returning();
    await this.touch(tripId);
    return toTripCity(row!);
  }

  async updateCity(
    userId: string,
    tripId: string,
    cityId: string,
    input: UpdateTripCityData,
  ): Promise<TripCity> {
    await this.access.getOwned(userId, tripId);
    const current = await this.getCity(tripId, cityId);
    checkRange(
      input.arrivalDate !== undefined ? input.arrivalDate : current.arrivalDate,
      input.departureDate !== undefined ? input.departureDate : current.departureDate,
      'departureDate',
    );
    const values = defined(input);
    const [row] =
      Object.keys(values).length > 0
        ? await this.db.update(tripCities).set(values).where(eq(tripCities.id, cityId)).returning()
        : [current];
    await this.touch(tripId);
    return toTripCity(row!);
  }

  async removeCity(userId: string, tripId: string, cityId: string): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.getCity(tripId, cityId);
    await this.db.delete(tripCities).where(eq(tripCities.id, cityId));
    await this.touch(tripId);
  }

  /**
   * Reordena as cidades de um país. Também aceita cidades vindas de outro país da mesma viagem:
   * nesse caso elas mudam de país.
   */
  async reorderCities(
    userId: string,
    tripId: string,
    countryId: string,
    ids: string[],
  ): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.getCountry(tripId, countryId);
    const tripCountryIds = (
      await this.db
        .select({ id: tripCountries.id })
        .from(tripCountries)
        .where(eq(tripCountries.tripId, tripId))
    ).map((c) => c.id);
    const found = await this.db
      .select({ id: tripCities.id, tripCountryId: tripCities.tripCountryId })
      .from(tripCities)
      .where(and(inArray(tripCities.id, ids), inArray(tripCities.tripCountryId, tripCountryIds)));
    const current = await this.db
      .select({ id: tripCities.id })
      .from(tripCities)
      .where(eq(tripCities.tripCountryId, countryId));
    const ownIds = current.map((c) => c.id);
    const unique = new Set(ids);
    if (
      unique.size !== ids.length ||
      found.length !== ids.length ||
      !ownIds.every((id) => unique.has(id))
    ) {
      throw badRequest('A nova ordem precisa conter todas as cidades do país, sem repetir', 'ids');
    }
    const positions = positionsFor(ids.length);
    await this.db.transaction(async (tx) => {
      for (const [index, id] of ids.entries()) {
        await tx
          .update(tripCities)
          .set({ position: positions[index]!, tripCountryId: countryId })
          .where(eq(tripCities.id, id));
      }
    });
    await this.touch(tripId);
  }

  private async getCountry(tripId: string, countryId: string) {
    const [row] = await this.db
      .select()
      .from(tripCountries)
      .where(and(eq(tripCountries.id, countryId), eq(tripCountries.tripId, tripId)))
      .limit(1);
    if (!row) throw notFound('País');
    return row;
  }

  private async getCity(tripId: string, cityId: string) {
    const [row] = await this.db
      .select({ city: tripCities })
      .from(tripCities)
      .innerJoin(tripCountries, eq(tripCountries.id, tripCities.tripCountryId))
      .where(and(eq(tripCities.id, cityId), eq(tripCountries.tripId, tripId)))
      .limit(1);
    if (!row) throw notFound('Cidade');
    return row.city;
  }

  private async citiesOf(countryIds: string[]): Promise<TripCity[]> {
    const rows = await this.db
      .select()
      .from(tripCities)
      .where(inArray(tripCities.tripCountryId, countryIds))
      .orderBy(asc(tripCities.position));
    return rows.map(toTripCity);
  }

  /** Atualiza o "editado em" da viagem, usado na ordenação do dashboard. */
  private async touch(tripId: string) {
    await this.db.update(trips).set({ updatedAt: new Date() }).where(eq(trips.id, tripId));
  }
}
