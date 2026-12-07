import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  addDays,
  cityDayRanges,
  consecutivePairs,
  type CreateCustomLegData,
  type CreateTransportOptionData,
  haversineMeters,
  optionTotal,
  type PayActivityData,
  type TransportLeg,
  transportModeLabels,
  type TransportOption,
  type TripCity,
  type TripDetail,
  type UpdateLegData,
  type UpdateTransportOptionData,
} from '@travel/contracts';
import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm';
import { badRequest, notFound } from '../common/errors.js';
import {
  expenses,
  type TransportLegRow,
  type TransportOptionRow,
  transportLegs,
  transportOptions,
} from '../db/schema.js';
import type { Database } from '../db/types.js';
import { ExpensesService } from '../finance/expenses.service.js';
import { defined } from '../finance/refs.js';
import { TripsService } from '../trips/trips.service.js';

const pairKey = (from: string | null, to: string | null) => `${from}>${to}`;

function toOption(row: TransportOptionRow, paidExpenseId: string | null): TransportOption {
  return {
    id: row.id,
    legId: row.legId,
    mode: row.mode,
    company: row.company,
    departureTime: row.departureTime,
    arrivalTime: row.arrivalTime,
    durationMinutes: row.durationMinutes,
    price: row.price,
    currency: row.currency,
    priceSource: row.priceSource,
    priceUnit: row.priceUnit,
    bookingUrl: row.bookingUrl,
    notes: row.notes,
    paid: paidExpenseId !== null,
    paidExpenseId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Data do trecho: a informada, ou a saída da cidade de origem (pelas datas ou pelas noites). */
function legDate(
  leg: TransportLegRow,
  trip: TripDetail,
  cities: Map<string, TripCity>,
  ranges: Map<string, { from: number; to: number }>,
): Pick<TransportLeg, 'date' | 'dateSource'> {
  if (leg.date) return { date: leg.date, dateSource: 'MANUAL' };
  let date: string | null = null;
  if (leg.kind === 'START') date = trip.startDate;
  else if (leg.kind === 'END') date = trip.endDate;
  else {
    const from = leg.fromCityId ? cities.get(leg.fromCityId) : undefined;
    const to = leg.toCityId ? cities.get(leg.toCityId) : undefined;
    const range = from ? ranges.get(from.id) : undefined;
    date =
      from?.departureDate ??
      to?.arrivalDate ??
      (trip.startDate && range ? addDays(trip.startDate, range.to) : null);
  }
  return { date, dateSource: date ? 'CITIES' : null };
}

/**
 * Transportes da viagem. Os trechos entre cidades seguem a ordem do roteiro: a cada leitura,
 * pares novos ganham trecho, e trechos que deixaram de existir somem, a menos que tenham
 * reserva paga ou opções salvas (aí ficam, com alerta).
 */
@Injectable()
export class TransportService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly trips: TripsService,
    private readonly expenses: ExpensesService,
  ) {}

  async list(userId: string, tripId: string): Promise<TransportLeg[]> {
    const trip = await this.trips.get(userId, tripId);
    const cityList = trip.destinations.flatMap((c) => c.cities);
    const cities = new Map(cityList.map((c) => [c.id, c]));
    const pairs = consecutivePairs(cityList);
    const desired = new Map(pairs.map(([a, b], i) => [pairKey(a.id, b.id), { a, b, i }]));

    let legs = await this.db
      .select()
      .from(transportLegs)
      .where(eq(transportLegs.tripId, tripId))
      .orderBy(asc(transportLegs.createdAt));
    const { options, paid } = await this.loadOptions(legs.map((l) => l.id));

    // Pares novos ganham trecho.
    const existing = new Set(
      legs.filter((l) => l.kind === 'AUTO').map((l) => pairKey(l.fromCityId, l.toCityId)),
    );
    const missing = pairs.filter(([a, b]) => !existing.has(pairKey(a.id, b.id)));
    if (missing.length > 0) {
      await this.db
        .insert(transportLegs)
        .values(
          missing.map(([a, b]) => ({
            tripId,
            kind: 'AUTO' as const,
            fromCityId: a.id,
            toCityId: b.id,
            fromName: a.name,
            toName: b.name,
          })),
        )
        .onConflictDoNothing();
    }

    // Trechos que saíram da ordem: some se vazio, fica com alerta se tiver opções ou reserva.
    const stale = legs.filter(
      (l) => l.kind === 'AUTO' && !desired.has(pairKey(l.fromCityId, l.toCityId)),
    );
    const removable = stale.filter((l) => (options.get(l.id) ?? []).length === 0).map((l) => l.id);
    if (removable.length > 0)
      await this.db.delete(transportLegs).where(inArray(transportLegs.id, removable));

    // Cidade renomeada: atualiza o nome gravado no trecho.
    for (const leg of legs) {
      const from = leg.fromCityId ? cities.get(leg.fromCityId) : undefined;
      const to = leg.toCityId ? cities.get(leg.toCityId) : undefined;
      if (
        leg.kind === 'AUTO' &&
        ((from && from.name !== leg.fromName) || (to && to.name !== leg.toName))
      ) {
        await this.db
          .update(transportLegs)
          .set({ fromName: from?.name ?? leg.fromName, toName: to?.name ?? leg.toName })
          .where(eq(transportLegs.id, leg.id));
      }
    }

    if (missing.length > 0 || removable.length > 0) {
      legs = await this.db
        .select()
        .from(transportLegs)
        .where(eq(transportLegs.tripId, tripId))
        .orderBy(asc(transportLegs.createdAt));
    }

    const ranges = cityDayRanges(trip);
    const rank = (leg: TransportLegRow) => {
      if (leg.kind === 'START') return -1;
      if (leg.kind === 'END') return 1e6;
      return desired.get(pairKey(leg.fromCityId, leg.toCityId))?.i ?? 1e5;
    };
    return [...legs]
      .sort((x, y) => rank(x) - rank(y))
      .map((leg) => {
        const legOptions = options.get(leg.id) ?? [];
        const from = leg.fromCityId ? cities.get(leg.fromCityId) : undefined;
        const to = leg.toCityId ? cities.get(leg.toCityId) : undefined;
        const orphan = leg.kind === 'AUTO' && !desired.has(pairKey(leg.fromCityId, leg.toCityId));
        return {
          id: leg.id,
          kind: leg.kind,
          fromCityId: leg.fromCityId,
          toCityId: leg.toCityId,
          fromName: from?.name ?? leg.fromName,
          toName: to?.name ?? leg.toName,
          ...legDate(leg, trip, cities, ranges),
          distanceKm:
            from?.lat != null && from.lng != null && to?.lat != null && to.lng != null
              ? Math.round(
                  haversineMeters({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }) /
                    1000,
                )
              : null,
          selectedOptionId: leg.selectedOptionId,
          orphaned: orphan ? (legOptions.some((o) => paid.has(o.id)) ? 'PAID' : 'OPTIONS') : null,
          notes: leg.notes,
          options: legOptions.map((o) => toOption(o, paid.get(o.id) ?? null)),
        };
      });
  }

  async createLeg(
    userId: string,
    tripId: string,
    input: CreateCustomLegData,
  ): Promise<TransportLeg[]> {
    await this.trips.get(userId, tripId);
    await this.db.insert(transportLegs).values({ ...input, tripId });
    return this.list(userId, tripId);
  }

  async updateLeg(
    userId: string,
    tripId: string,
    legId: string,
    input: UpdateLegData,
  ): Promise<TransportLeg[]> {
    await this.trips.get(userId, tripId);
    const leg = await this.getLeg(tripId, legId);
    if (leg.kind === 'AUTO' && (input.fromName || input.toName)) {
      throw badRequest('Trechos entre cidades usam os nomes das cidades', 'fromName');
    }
    if (input.selectedOptionId) await this.getOption(legId, input.selectedOptionId);
    const values = defined(input);
    if (Object.keys(values).length > 0) {
      await this.db.update(transportLegs).set(values).where(eq(transportLegs.id, legId));
    }
    return this.list(userId, tripId);
  }

  async removeLeg(userId: string, tripId: string, legId: string): Promise<TransportLeg[]> {
    const current = await this.list(userId, tripId);
    const leg = current.find((l) => l.id === legId);
    if (!leg) throw notFound('Trecho');
    if (leg.kind === 'AUTO' && !leg.orphaned) {
      throw badRequest(
        'Trechos entre cidades seguem a ordem do roteiro. Mude as cidades em Destinos.',
      );
    }
    await this.db.delete(transportLegs).where(eq(transportLegs.id, legId));
    return this.list(userId, tripId);
  }

  async createOption(
    userId: string,
    tripId: string,
    legId: string,
    input: CreateTransportOptionData,
  ): Promise<TransportLeg[]> {
    const trip = await this.trips.get(userId, tripId);
    const leg = await this.getLeg(tripId, legId);
    const [row] = await this.db
      .insert(transportOptions)
      .values({ ...input, currency: input.currency ?? (input.price ? trip.currency : null), legId })
      .returning();
    // A primeira opção já fica escolhida; dá para trocar depois.
    if (!leg.selectedOptionId) {
      await this.db
        .update(transportLegs)
        .set({ selectedOptionId: row!.id })
        .where(eq(transportLegs.id, legId));
    }
    return this.list(userId, tripId);
  }

  async updateOption(
    userId: string,
    tripId: string,
    legId: string,
    optionId: string,
    input: UpdateTransportOptionData,
  ): Promise<TransportLeg[]> {
    const trip = await this.trips.get(userId, tripId);
    await this.getLeg(tripId, legId);
    const current = await this.getOption(legId, optionId);
    const values: Partial<typeof transportOptions.$inferInsert> = defined(input);
    if (values.price && values.currency === undefined && !current.currency)
      values.currency = trip.currency;
    if (Object.keys(values).length > 0) {
      await this.db.update(transportOptions).set(values).where(eq(transportOptions.id, optionId));
    }
    return this.list(userId, tripId);
  }

  async removeOption(
    userId: string,
    tripId: string,
    legId: string,
    optionId: string,
  ): Promise<TransportLeg[]> {
    await this.trips.get(userId, tripId);
    const leg = await this.getLeg(tripId, legId);
    await this.getOption(legId, optionId);
    await this.db.delete(transportOptions).where(eq(transportOptions.id, optionId));
    if (leg.selectedOptionId === optionId) {
      await this.db
        .update(transportLegs)
        .set({ selectedOptionId: null })
        .where(eq(transportLegs.id, legId));
    }
    return this.list(userId, tripId);
  }

  /** Marca a opção como paga: escolhe a opção, confirma o preço e lança a despesa de transporte. */
  async pay(
    userId: string,
    tripId: string,
    legId: string,
    optionId: string,
    input: PayActivityData,
  ): Promise<TransportLeg[]> {
    const trip = await this.trips.get(userId, tripId);
    const leg = await this.getLeg(tripId, legId);
    const option = await this.getOption(legId, optionId);
    const [already] = await this.db
      .select({ id: expenses.id })
      .from(expenses)
      .where(eq(expenses.transportOptionId, optionId))
      .limit(1);
    if (!already) {
      const total = optionTotal(option, trip.travelers);
      if (total === null)
        throw badRequest('Informe o preço da opção antes de marcar como paga', 'price');
      const company = option.company ? ` (${option.company})` : '';
      await this.expenses.create(userId, tripId, {
        description: `${transportModeLabels[option.mode]} ${leg.fromName} para ${leg.toName}${company}`,
        category: 'TRANSPORT',
        cityId: leg.toCityId,
        transportOptionId: option.id,
        amount: total.toFixed(2),
        currency: option.currency ?? trip.currency,
        date: input.date ?? new Date().toISOString().slice(0, 10),
        amountInTripCurrency: input.amountInTripCurrency ?? null,
        notes: null,
      });
    }
    await this.db
      .update(transportOptions)
      .set({ priceSource: 'CONFIRMED' })
      .where(eq(transportOptions.id, optionId));
    await this.db
      .update(transportLegs)
      .set({ selectedOptionId: optionId })
      .where(eq(transportLegs.id, legId));
    return this.list(userId, tripId);
  }

  async unpay(
    userId: string,
    tripId: string,
    legId: string,
    optionId: string,
  ): Promise<TransportLeg[]> {
    await this.trips.get(userId, tripId);
    await this.getLeg(tripId, legId);
    await this.getOption(legId, optionId);
    await this.db
      .delete(expenses)
      .where(and(eq(expenses.tripId, tripId), eq(expenses.transportOptionId, optionId)));
    return this.list(userId, tripId);
  }

  private async loadOptions(legIds: string[]) {
    const options = new Map<string, TransportOptionRow[]>();
    const paid = new Map<string, string>();
    if (legIds.length === 0) return { options, paid };
    const rows = await this.db
      .select()
      .from(transportOptions)
      .where(inArray(transportOptions.legId, legIds))
      .orderBy(asc(transportOptions.createdAt));
    for (const r of rows) options.set(r.legId, [...(options.get(r.legId) ?? []), r]);
    if (rows.length > 0) {
      const linked = await this.db
        .select({ id: expenses.id, optionId: expenses.transportOptionId })
        .from(expenses)
        .where(
          and(
            isNotNull(expenses.transportOptionId),
            inArray(
              expenses.transportOptionId,
              rows.map((r) => r.id),
            ),
          ),
        );
      for (const e of linked) if (e.optionId && !paid.has(e.optionId)) paid.set(e.optionId, e.id);
    }
    return { options, paid };
  }

  private async getLeg(tripId: string, legId: string): Promise<TransportLegRow> {
    const [leg] = await this.db
      .select()
      .from(transportLegs)
      .where(and(eq(transportLegs.id, legId), eq(transportLegs.tripId, tripId)))
      .limit(1);
    if (!leg) throw notFound('Trecho');
    return leg;
  }

  private async getOption(legId: string, optionId: string): Promise<TransportOptionRow> {
    const [option] = await this.db
      .select()
      .from(transportOptions)
      .where(and(eq(transportOptions.id, optionId), eq(transportOptions.legId, legId)))
      .limit(1);
    if (!option) throw notFound('Opção de transporte');
    return option;
  }
}
