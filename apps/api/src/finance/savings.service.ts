import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  buildSavingsSummary,
  type Savings,
  type SavingsEntryData,
  type UpdateSavingsGoalData,
} from '@travel/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { notFound } from '../common/errors.js';
import { savingsEntries, savingsGoals } from '../db/schema.js';
import type { Database } from '../db/types.js';
import { TripAccessService } from '../trips/trip-access.service.js';
import { BudgetService } from './budget.service.js';
import { defined } from './refs.js';

export const currentMonth = (now = new Date()) => now.toISOString().slice(0, 7);

/** Cofrinho da viagem: meta, total guardado mês a mês e quanto falta. */
@Injectable()
export class SavingsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly access: TripAccessService,
    private readonly budget: BudgetService,
  ) {}

  async get(userId: string, tripId: string): Promise<Savings> {
    const trip = await this.access.getOwned(userId, tripId);
    const [goalRow] = await this.db
      .select()
      .from(savingsGoals)
      .where(eq(savingsGoals.tripId, tripId))
      .limit(1);
    const goal = {
      targetAmount: goalRow?.targetAmount ?? null,
      currency: goalRow?.currency ?? 'BRL',
      targetDate: goalRow?.targetDate ?? null,
    };
    const rows = await this.db
      .select()
      .from(savingsEntries)
      .where(eq(savingsEntries.tripId, tripId))
      .orderBy(asc(savingsEntries.month));
    const entries = rows.map((r) => ({
      month: r.month,
      balance: r.balance,
      note: r.note,
      updatedAt: r.updatedAt.toISOString(),
    }));

    // Meta automática só é necessária quando não há meta definida.
    const totals =
      goal.targetAmount === null
        ? await this.budget.totalsIn(userId, tripId, goal.currency)
        : { budget: null, estimated: null, rate: null };
    const summary = buildSavingsSummary({
      goal,
      entries,
      currentMonth: currentMonth(),
      tripStartDate: trip.startDate,
      budgetInGoalCurrency: totals.budget,
      estimateInGoalCurrency: totals.estimated,
    });
    return {
      goal,
      entries,
      summary: { ...summary, targetRate: summary.targetSource === 'MANUAL' ? null : totals.rate },
    };
  }

  async updateGoal(userId: string, tripId: string, input: UpdateSavingsGoalData): Promise<Savings> {
    await this.access.getOwned(userId, tripId);
    const values = defined(input);
    await this.db
      .insert(savingsGoals)
      .values({ tripId, ...values })
      .onConflictDoUpdate({
        target: savingsGoals.tripId,
        set: { ...values, updatedAt: new Date() },
      });
    return this.get(userId, tripId);
  }

  async setEntry(
    userId: string,
    tripId: string,
    month: string,
    input: SavingsEntryData,
  ): Promise<Savings> {
    await this.access.getOwned(userId, tripId);
    await this.db
      .insert(savingsEntries)
      .values({ tripId, month, balance: input.balance, note: input.note ?? null })
      .onConflictDoUpdate({
        target: [savingsEntries.tripId, savingsEntries.month],
        set: { balance: input.balance, note: input.note ?? null, updatedAt: new Date() },
      });
    return this.get(userId, tripId);
  }

  async removeEntry(userId: string, tripId: string, month: string): Promise<Savings> {
    await this.access.getOwned(userId, tripId);
    const deleted = await this.db
      .delete(savingsEntries)
      .where(and(eq(savingsEntries.tripId, tripId), eq(savingsEntries.month, month)))
      .returning();
    if (deleted.length === 0) throw notFound('Registro do mês');
    return this.get(userId, tripId);
  }
}
