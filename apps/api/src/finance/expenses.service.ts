import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { CreateExpenseData, Expense, UpdateExpenseData } from '@travel/contracts';
import { and, desc, eq } from 'drizzle-orm';
import { notFound } from '../common/errors.js';
import { type ExpenseRow, expenses } from '../db/schema.js';
import type { Database } from '../db/types.js';
import { RatesService } from '../integrations/rates/rates.service.js';
import { TripAccessService } from '../trips/trip-access.service.js';
import { assertTripRefs, defined } from './refs.js';

export function toExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    tripId: row.tripId,
    cityId: row.cityId,
    activityId: row.activityId,
    transportOptionId: row.transportOptionId,
    description: row.description,
    category: row.category,
    amount: row.amount,
    currency: row.currency,
    date: row.date,
    amountInTripCurrency: row.amountInTripCurrency,
    conversionSource: row.conversionSource,
    rate: row.rate,
    rateDate: row.rateDate,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class ExpensesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly access: TripAccessService,
    private readonly rates: RatesService,
  ) {}

  async list(userId: string, tripId: string): Promise<Expense[]> {
    await this.access.getOwned(userId, tripId);
    const rows = await this.db
      .select()
      .from(expenses)
      .where(eq(expenses.tripId, tripId))
      .orderBy(desc(expenses.date), desc(expenses.createdAt));
    return rows.map(toExpense);
  }

  async create(userId: string, tripId: string, input: CreateExpenseData): Promise<Expense> {
    const trip = await this.access.getOwned(userId, tripId);
    await assertTripRefs(this.db, tripId, input);
    const conversion = await this.convert(
      trip.currency,
      input.amount,
      input.currency,
      input.amountInTripCurrency ?? null,
    );
    const [row] = await this.db
      .insert(expenses)
      .values({
        ...input,
        ...conversion,
        cityId: input.cityId ?? null,
        activityId: input.activityId ?? null,
        tripId,
      })
      .returning();
    return toExpense(row!);
  }

  async update(
    userId: string,
    tripId: string,
    id: string,
    input: UpdateExpenseData,
  ): Promise<Expense> {
    const trip = await this.access.getOwned(userId, tripId);
    const current = await this.get(tripId, id);
    await assertTripRefs(this.db, tripId, input);
    const values: Partial<typeof expenses.$inferInsert> = defined(input);
    // Valor, moeda ou valor cobrado mudaram: refaz a conversão.
    if (
      input.amount !== undefined ||
      input.currency !== undefined ||
      input.amountInTripCurrency !== undefined
    ) {
      const manual =
        input.amountInTripCurrency !== undefined
          ? input.amountInTripCurrency
          : current.conversionSource === 'MANUAL'
            ? current.amountInTripCurrency
            : null;
      Object.assign(
        values,
        await this.convert(
          trip.currency,
          input.amount ?? current.amount,
          input.currency ?? current.currency,
          manual,
        ),
      );
    }
    const [row] =
      Object.keys(values).length > 0
        ? await this.db.update(expenses).set(values).where(eq(expenses.id, id)).returning()
        : [current];
    return toExpense(row!);
  }

  async remove(userId: string, tripId: string, id: string): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.get(tripId, id);
    await this.db.delete(expenses).where(eq(expenses.id, id));
  }

  /**
   * Converte para a moeda da viagem na hora do lançamento e guarda de onde veio.
   * Sem cotação disponível, fica pendente (null) e o resumo tenta converter depois.
   */
  private async convert(
    tripCurrency: string,
    amount: string,
    currency: string,
    manual: string | null,
  ) {
    if (manual !== null) {
      return {
        amountInTripCurrency: manual,
        conversionSource: 'MANUAL' as const,
        rate: Number(manual) / Number(amount) || null,
        rateDate: null,
      };
    }
    if (currency === tripCurrency) {
      return {
        amountInTripCurrency: amount,
        conversionSource: 'SAME_CURRENCY' as const,
        rate: 1,
        rateDate: null,
      };
    }
    const converter = await this.rates.converterTo(tripCurrency);
    const rate = converter.rate(currency);
    if (rate === null || !converter.info) {
      return { amountInTripCurrency: null, conversionSource: null, rate: null, rateDate: null };
    }
    return {
      amountInTripCurrency: (Number(amount) * rate).toFixed(2),
      conversionSource: 'API_QUOTE' as const,
      rate,
      rateDate: converter.info.date,
    };
  }

  private async get(tripId: string, id: string): Promise<ExpenseRow> {
    const [row] = await this.db
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, id), eq(expenses.tripId, tripId)))
      .limit(1);
    if (!row) throw notFound('Despesa');
    return row;
  }
}
