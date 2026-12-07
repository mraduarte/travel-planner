import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { type BudgetSummary, buildBudgetSummary, type CostCategory } from '@travel/contracts';
import { eq } from 'drizzle-orm';
import { activities, budgetItems, expenses, placeCategories } from '../db/schema.js';
import type { Database } from '../db/types.js';
import { RatesService } from '../integrations/rates/rates.service.js';
import { TripsService } from '../trips/trips.service.js';

/** Categoria de custo de uma atividade a partir da categoria do lugar. */
const FOOD = new Set(['restaurant', 'cafe', 'bar', 'market']);
const SHOPPING = new Set(['shop', 'outlet', 'mall']);
export function costCategoryForSlug(slug: string | null): CostCategory {
  if (slug && FOOD.has(slug)) return 'FOOD';
  if (slug && SHOPPING.has(slug)) return 'SHOPPING';
  return 'ACTIVITIES';
}

@Injectable()
export class BudgetService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly trips: TripsService,
    private readonly rates: RatesService,
  ) {}

  async summary(userId: string, tripId: string): Promise<BudgetSummary> {
    const trip = await this.trips.get(userId, tripId);
    const [activityRows, itemRows, expenseRows] = await Promise.all([
      this.db
        .select({
          id: activities.id,
          name: activities.name,
          cityId: activities.cityId,
          price: activities.price,
          currency: activities.currency,
          priceSource: activities.priceSource,
          status: activities.status,
          slug: placeCategories.slug,
        })
        .from(activities)
        .leftJoin(placeCategories, eq(placeCategories.id, activities.categoryId))
        .where(eq(activities.tripId, tripId)),
      this.db.select().from(budgetItems).where(eq(budgetItems.tripId, tripId)),
      this.db.select().from(expenses).where(eq(expenses.tripId, tripId)),
    ]);

    const converter = await this.rates.converterTo(trip.currency);
    const cities = trip.destinations.flatMap((c) => c.cities);
    const summary = buildBudgetSummary(
      {
        currency: trip.currency,
        budgetAmount: trip.budgetAmount,
        travelers: trip.travelers,
        nights: trip.days !== null ? Math.max(0, trip.days - 1) : null,
        cities: cities.map((c) => ({
          id: c.id,
          name: c.name,
          nights: c.nights,
          budgetAmount: c.budgetAmount,
        })),
        activities: activityRows.map((a) => ({
          ...a,
          category: costCategoryForSlug(a.slug),
          cancelled: a.status === 'CANCELLED',
        })),
        items: itemRows,
        expenses: expenseRows,
      },
      (amount, from) => converter.convert(amount, from),
    );
    return { ...summary, rates: converter.used() };
  }

  /** Orçamento e estimativa convertidos para outra moeda (usado pelo cofrinho). */
  async totalsIn(userId: string, tripId: string, currency: string) {
    const summary = await this.summary(userId, tripId);
    if (summary.currency === currency) {
      return { budget: summary.budget, estimated: summary.estimated, rate: null };
    }
    const converter = await this.rates.converterTo(currency);
    const rate = converter.rate(summary.currency);
    if (rate === null || !converter.info) return { budget: null, estimated: null, rate: null };
    return {
      budget: summary.budget !== null ? summary.budget * rate : null,
      estimated: summary.estimated * rate,
      rate: { rate, date: converter.info.date, source: converter.info.source },
    };
  }
}
