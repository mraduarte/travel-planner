import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { Activity, CreateActivityData, UpdateActivityData } from '@travel/contracts';
import { and, asc, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import { badRequest, notFound } from '../common/errors.js';
import { positionAfter, positionsFor } from '../common/ordering.js';
import {
  type ActivityRow,
  activities,
  placeCategories,
  places,
  tripCities,
  tripCountries,
  trips,
} from '../db/schema.js';
import type { Database } from '../db/types.js';
import { TripAccessService } from '../trips/trip-access.service.js';

export function toActivity(row: ActivityRow): Activity {
  return {
    id: row.id,
    tripId: row.tripId,
    placeId: row.placeId,
    cityId: row.cityId,
    categoryId: row.categoryId,
    dayIndex: row.dayIndex,
    position: row.position,
    name: row.name,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    startTime: row.startTime,
    endTime: row.endTime,
    durationMinutes: row.durationMinutes,
    price: row.price,
    currency: row.currency,
    priceSource: row.priceSource,
    officialUrl: row.officialUrl,
    photoUrl: row.photoUrl,
    requiresBooking: row.requiresBooking,
    status: row.status,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function defined<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

/** Atividades do roteiro: cadastro, edição, duplicação e movimentação entre dias. */
@Injectable()
export class ActivitiesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly access: TripAccessService,
  ) {}

  async list(userId: string, tripId: string): Promise<Activity[]> {
    await this.access.getOwned(userId, tripId);
    const rows = await this.db
      .select()
      .from(activities)
      .where(eq(activities.tripId, tripId))
      .orderBy(asc(activities.dayIndex), asc(activities.position));
    return rows.map(toActivity);
  }

  async create(userId: string, tripId: string, input: CreateActivityData): Promise<Activity> {
    const trip = await this.access.getOwned(userId, tripId);
    await this.assertRefs(userId, tripId, input);

    // A partir de um lugar salvo: copia o que a atividade não informou.
    let fromPlace: Partial<typeof activities.$inferInsert> = {};
    if (input.placeId) {
      const [place] = await this.db
        .select()
        .from(places)
        .where(and(eq(places.id, input.placeId), eq(places.tripId, tripId)))
        .limit(1);
      if (!place) throw badRequest('Lugar não pertence a esta viagem', 'placeId');
      fromPlace = {
        name: place.name,
        cityId: place.cityId,
        categoryId: place.categoryId,
        address: place.address,
        lat: place.lat,
        lng: place.lng,
        durationMinutes: place.visitMinutes,
        price: place.entryPrice,
        currency: place.entryCurrency,
        priceSource: place.entryPriceSource,
        officialUrl: place.bookingUrl ?? place.website,
        photoUrl: place.photoUrl,
      };
    }

    const dayIndex = input.dayIndex ?? null;
    const values = { ...defined(fromPlace), ...defined(input) };
    if (values.price && !values.priceSource) values.priceSource = 'MANUAL';
    if (values.price && !values.currency) values.currency = trip.currency;
    const [row] = await this.db
      .insert(activities)
      .values({
        ...values,
        name: (input.name ?? fromPlace.name)!,
        tripId,
        dayIndex,
        position: positionAfter(await this.lastPosition(tripId, dayIndex)),
      })
      .returning();
    await this.touch(tripId);
    return toActivity(row!);
  }

  async update(
    userId: string,
    tripId: string,
    activityId: string,
    input: UpdateActivityData,
  ): Promise<Activity> {
    const trip = await this.access.getOwned(userId, tripId);
    const current = await this.get(tripId, activityId);
    await this.assertRefs(userId, tripId, input);
    const start = input.startTime !== undefined ? input.startTime : current.startTime;
    const end = input.endTime !== undefined ? input.endTime : current.endTime;
    if (start && end && start >= end)
      throw badRequest('O término precisa ser depois do início', 'endTime');

    const values: Partial<typeof activities.$inferInsert> = defined(input);
    // Mudou de dia pelo formulário: vai para o fim do dia novo.
    if (input.dayIndex !== undefined && input.dayIndex !== current.dayIndex) {
      values.position = positionAfter(await this.lastPosition(tripId, input.dayIndex));
    }
    if (values.price && values.priceSource === undefined && !current.priceSource)
      values.priceSource = 'MANUAL';
    if (values.price && values.currency === undefined && !current.currency) {
      values.currency = trip.currency;
    }
    const [row] =
      Object.keys(values).length > 0
        ? await this.db
            .update(activities)
            .set(values)
            .where(eq(activities.id, activityId))
            .returning()
        : [current];
    await this.touch(tripId);
    return toActivity(row!);
  }

  async duplicate(userId: string, tripId: string, activityId: string): Promise<Activity> {
    await this.access.getOwned(userId, tripId);
    const {
      id: _id,
      createdAt: _c,
      updatedAt: _u,
      position: _p,
      ...rest
    } = await this.get(tripId, activityId);
    const [row] = await this.db
      .insert(activities)
      .values({
        ...rest,
        name: `${rest.name} (cópia)`,
        position: positionAfter(await this.lastPosition(tripId, rest.dayIndex)),
      })
      .returning();
    await this.touch(tripId);
    return toActivity(row!);
  }

  async remove(userId: string, tripId: string, activityId: string): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.get(tripId, activityId);
    await this.db.delete(activities).where(eq(activities.id, activityId));
    await this.touch(tripId);
  }

  /**
   * Define a ordem completa do dia de destino. Atividades que estavam em outro dia mudam para este.
   * Todas as atividades já presentes no destino precisam estar na lista, para nada sumir por engano.
   */
  async move(
    userId: string,
    tripId: string,
    dayIndex: number | null,
    ids: string[],
  ): Promise<Activity[]> {
    await this.access.getOwned(userId, tripId);
    if (new Set(ids).size !== ids.length)
      throw badRequest('Há atividades repetidas na nova ordem', 'ids');
    const found =
      ids.length > 0
        ? await this.db
            .select({ id: activities.id })
            .from(activities)
            .where(and(eq(activities.tripId, tripId), inArray(activities.id, ids)))
        : [];
    if (found.length !== ids.length)
      throw badRequest('Alguma atividade não pertence a esta viagem', 'ids');
    const inTarget = await this.db
      .select({ id: activities.id })
      .from(activities)
      .where(and(eq(activities.tripId, tripId), this.dayCondition(dayIndex)));
    const missing = inTarget.filter((a) => !ids.includes(a.id));
    if (missing.length > 0) {
      throw badRequest(
        'A nova ordem precisa conter todas as atividades que já estão neste dia',
        'ids',
      );
    }
    const positions = positionsFor(ids.length);
    await this.db.transaction(async (tx) => {
      for (const [i, id] of ids.entries()) {
        await tx
          .update(activities)
          .set({ dayIndex, position: positions[i]! })
          .where(eq(activities.id, id));
      }
    });
    await this.touch(tripId);
    return this.list(userId, tripId);
  }

  private dayCondition(dayIndex: number | null): SQL {
    return dayIndex === null ? isNull(activities.dayIndex) : eq(activities.dayIndex, dayIndex);
  }

  private async lastPosition(tripId: string, dayIndex: number | null): Promise<string | null> {
    const [last] = await this.db
      .select({ position: activities.position })
      .from(activities)
      .where(and(eq(activities.tripId, tripId), this.dayCondition(dayIndex)))
      .orderBy(desc(activities.position))
      .limit(1);
    return last?.position ?? null;
  }

  private async get(tripId: string, activityId: string): Promise<ActivityRow> {
    const [row] = await this.db
      .select()
      .from(activities)
      .where(and(eq(activities.id, activityId), eq(activities.tripId, tripId)))
      .limit(1);
    if (!row) throw notFound('Atividade');
    return row;
  }

  private async assertRefs(userId: string, tripId: string, input: UpdateActivityData) {
    if (input.cityId) {
      const [city] = await this.db
        .select({ id: tripCities.id })
        .from(tripCities)
        .innerJoin(tripCountries, eq(tripCountries.id, tripCities.tripCountryId))
        .where(and(eq(tripCities.id, input.cityId), eq(tripCountries.tripId, tripId)))
        .limit(1);
      if (!city) throw badRequest('Cidade não pertence a esta viagem', 'cityId');
    }
    if (input.categoryId) {
      const [category] = await this.db
        .select({ id: placeCategories.id })
        .from(placeCategories)
        .where(and(eq(placeCategories.id, input.categoryId), eq(placeCategories.userId, userId)))
        .limit(1);
      if (!category) throw badRequest('Categoria inválida', 'categoryId');
    }
  }

  private async touch(tripId: string) {
    await this.db.update(trips).set({ updatedAt: new Date() }).where(eq(trips.id, tripId));
  }
}
