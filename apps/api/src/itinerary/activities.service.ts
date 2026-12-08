import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type {
  Activity,
  ApplyPlanData,
  CreateActivityData,
  PayActivityData,
  UpdateActivityData,
} from '@travel/contracts';
import { and, asc, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import { badRequest, notFound } from '../common/errors.js';
import { costCategoryForSlug } from '../finance/budget.service.js';
import { ExpensesService } from '../finance/expenses.service.js';
import { positionAfter, positionsFor } from '../common/ordering.js';
import {
  type ActivityRow,
  activities,
  expenses,
  placeCategories,
  places,
  tripCities,
  tripCountries,
  trips,
} from '../db/schema.js';
import type { Database } from '../db/types.js';
import { TripAccessService } from '../trips/trip-access.service.js';

export function toActivity(row: ActivityRow, paidExpenseId: string | null = null): Activity {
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
    paid: paidExpenseId !== null,
    paidExpenseId,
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
    private readonly expenses: ExpensesService,
  ) {}

  /** Despesa ligada a cada atividade (a primeira, se houver mais de uma). */
  private async payments(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db
      .select({ id: expenses.id, activityId: expenses.activityId })
      .from(expenses)
      .where(inArray(expenses.activityId, ids))
      .orderBy(asc(expenses.createdAt));
    const map = new Map<string, string>();
    for (const r of rows) if (r.activityId && !map.has(r.activityId)) map.set(r.activityId, r.id);
    return map;
  }

  private async withPayment(row: ActivityRow): Promise<Activity> {
    return toActivity(row, (await this.payments([row.id])).get(row.id) ?? null);
  }

  /**
   * Marca como paga: lança a despesa (preço por pessoa × viajantes) ligada à atividade,
   * passa o preço para "confirmado" e a atividade para "reservado".
   */
  async pay(
    userId: string,
    tripId: string,
    activityId: string,
    input: PayActivityData,
  ): Promise<Activity> {
    const trip = await this.access.getOwned(userId, tripId);
    const row = await this.get(tripId, activityId);
    if ((await this.payments([row.id])).has(row.id)) return this.withPayment(row);
    if (!row.price)
      throw badRequest('Informe o preço da atividade antes de marcar como paga', 'price');
    const [category] = row.categoryId
      ? await this.db
          .select({ slug: placeCategories.slug })
          .from(placeCategories)
          .where(eq(placeCategories.id, row.categoryId))
          .limit(1)
      : [];
    await this.expenses.create(userId, tripId, {
      description: row.name,
      category: costCategoryForSlug(category?.slug ?? null),
      cityId: row.cityId,
      activityId: row.id,
      amount: (Number(row.price) * trip.travelers).toFixed(2),
      currency: row.currency ?? trip.currency,
      date: input.date ?? new Date().toISOString().slice(0, 10),
      amountInTripCurrency: input.amountInTripCurrency ?? null,
      notes: null,
    });
    const booked = ['WANT_TO_VISIT', 'NEEDS_PLANNING', 'PLANNED'].includes(row.status);
    const [updated] = await this.db
      .update(activities)
      .set({ priceSource: 'CONFIRMED', ...(booked ? { status: 'BOOKED' as const } : {}) })
      .where(eq(activities.id, row.id))
      .returning();
    return this.withPayment(updated!);
  }

  /** Desfaz o pagamento: apaga as despesas ligadas à atividade. */
  async unpay(userId: string, tripId: string, activityId: string): Promise<Activity> {
    await this.access.getOwned(userId, tripId);
    const row = await this.get(tripId, activityId);
    await this.db
      .delete(expenses)
      .where(and(eq(expenses.tripId, tripId), eq(expenses.activityId, row.id)));
    return this.withPayment(row);
  }

  async list(userId: string, tripId: string): Promise<Activity[]> {
    await this.access.getOwned(userId, tripId);
    const rows = await this.db
      .select()
      .from(activities)
      .where(eq(activities.tripId, tripId))
      .orderBy(asc(activities.dayIndex), asc(activities.position));
    const paid = await this.payments(rows.map((r) => r.id));
    return rows.map((r) => toActivity(r, paid.get(r.id) ?? null));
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
    return this.withPayment(row!);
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
    return this.withPayment(row!);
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
    return this.withPayment(row!);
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

  /**
   * Aplica o plano do montador numa transação: cada dia recebe a ordem informada
   * (o que já estava no dia e não veio na lista vai para o fim) e os horários sugeridos.
   */
  async applyPlan(userId: string, tripId: string, plan: ApplyPlanData): Promise<Activity[]> {
    await this.access.getOwned(userId, tripId);
    const ids = [...new Set([...plan.days.flatMap((d) => d.ids), ...plan.times.map((t) => t.id)])];
    const all = await this.db
      .select({ id: activities.id, dayIndex: activities.dayIndex, position: activities.position })
      .from(activities)
      .where(eq(activities.tripId, tripId));
    const known = new Set(all.map((a) => a.id));
    if (ids.some((id) => !known.has(id)))
      throw badRequest('Alguma atividade não pertence a esta viagem', 'days');
    const listed = new Set(plan.days.flatMap((d) => d.ids));
    if (listed.size !== plan.days.reduce((s, d) => s + d.ids.length, 0)) {
      throw badRequest('Uma atividade aparece em mais de um dia', 'days');
    }

    await this.db.transaction(async (tx) => {
      for (const day of plan.days) {
        const leftovers = all
          .filter((a) => a.dayIndex === day.dayIndex && !listed.has(a.id))
          .sort((x, y) => (x.position < y.position ? -1 : 1))
          .map((a) => a.id);
        const order = [...day.ids, ...leftovers];
        const positions = positionsFor(order.length);
        for (const [i, id] of order.entries()) {
          await tx
            .update(activities)
            .set({ dayIndex: day.dayIndex, position: positions[i]! })
            .where(eq(activities.id, id));
        }
      }
      for (const t of plan.times) {
        await tx
          .update(activities)
          .set({ startTime: t.startTime ?? null, endTime: t.endTime ?? null })
          .where(eq(activities.id, t.id));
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
