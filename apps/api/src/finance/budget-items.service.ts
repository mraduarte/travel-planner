import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { BudgetItem, CreateBudgetItemData, UpdateBudgetItemData } from '@travel/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { notFound } from '../common/errors.js';
import { type BudgetItemRow, budgetItems } from '../db/schema.js';
import type { Database } from '../db/types.js';
import { TripAccessService } from '../trips/trip-access.service.js';
import { assertTripRefs, defined } from './refs.js';

export function toBudgetItem(row: BudgetItemRow): BudgetItem {
  return {
    id: row.id,
    tripId: row.tripId,
    cityId: row.cityId,
    description: row.description,
    category: row.category,
    amount: row.amount,
    currency: row.currency,
    unit: row.unit,
    priceSource: row.priceSource,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class BudgetItemsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly access: TripAccessService,
  ) {}

  async list(userId: string, tripId: string): Promise<BudgetItem[]> {
    await this.access.getOwned(userId, tripId);
    const rows = await this.db
      .select()
      .from(budgetItems)
      .where(eq(budgetItems.tripId, tripId))
      .orderBy(asc(budgetItems.category), asc(budgetItems.createdAt));
    return rows.map(toBudgetItem);
  }

  async create(userId: string, tripId: string, input: CreateBudgetItemData): Promise<BudgetItem> {
    await this.access.getOwned(userId, tripId);
    await assertTripRefs(this.db, tripId, input);
    const [row] = await this.db
      .insert(budgetItems)
      .values({ ...input, cityId: input.cityId ?? null, tripId })
      .returning();
    return toBudgetItem(row!);
  }

  async update(
    userId: string,
    tripId: string,
    id: string,
    input: UpdateBudgetItemData,
  ): Promise<BudgetItem> {
    await this.access.getOwned(userId, tripId);
    await this.get(tripId, id);
    await assertTripRefs(this.db, tripId, input);
    const values = defined(input);
    const [row] =
      Object.keys(values).length > 0
        ? await this.db.update(budgetItems).set(values).where(eq(budgetItems.id, id)).returning()
        : [await this.get(tripId, id)];
    return toBudgetItem(row!);
  }

  async remove(userId: string, tripId: string, id: string): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.get(tripId, id);
    await this.db.delete(budgetItems).where(eq(budgetItems.id, id));
  }

  private async get(tripId: string, id: string): Promise<BudgetItemRow> {
    const [row] = await this.db
      .select()
      .from(budgetItems)
      .where(and(eq(budgetItems.id, id), eq(budgetItems.tripId, tripId)))
      .limit(1);
    if (!row) throw notFound('Custo previsto');
    return row;
  }
}
