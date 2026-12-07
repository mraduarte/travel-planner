import type { PriceSource } from './common.js';
import type {
  BudgetLine,
  BudgetSummary,
  BudgetUnit,
  CostCategory,
  SavingsEntry,
  SavingsGoal,
  SavingsSummary,
} from './finance.js';
import { costCategorySchema } from './finance.js';

export type Convert = (amount: number, from: string) => number | null;

interface CityInput {
  id: string;
  name: string;
  nights: number | null;
  budgetAmount: string | null;
}

export interface BudgetInput {
  currency: string;
  budgetAmount: string | null;
  travelers: number;
  /** Noites da viagem toda, para custos por noite sem cidade. */
  nights: number | null;
  cities: CityInput[];
  activities: {
    id: string;
    name: string;
    cityId: string | null;
    category: CostCategory;
    price: string | null;
    currency: string | null;
    priceSource: PriceSource | null;
    cancelled: boolean;
  }[];
  items: {
    id: string;
    description: string;
    cityId: string | null;
    category: CostCategory;
    amount: string;
    currency: string;
    unit: BudgetUnit;
    priceSource: PriceSource;
  }[];
  expenses: {
    id: string;
    description: string;
    cityId: string | null;
    category: CostCategory;
    amount: string;
    currency: string;
    amountInTripCurrency: string | null;
  }[];
}

const round = (n: number) => Math.round(n * 100) / 100;
const emptyLine = (): BudgetLine => ({ estimated: 0, spent: 0 });

/**
 * Junta orçamento definido, estimativa (roteiro + custos previstos) e gastos, na moeda da viagem.
 * Preço de atividade é por pessoa. Valores sem cotação ficam de fora e são listados em `unconverted`.
 */
export function buildBudgetSummary(
  input: BudgetInput,
  convert: Convert,
): Omit<BudgetSummary, 'rates'> {
  const unconverted: BudgetSummary['unconverted'] = [];
  const warnings: string[] = [];
  const bySource: Record<PriceSource, number> = {
    API_QUOTE: 0,
    ESTIMATE: 0,
    MANUAL: 0,
    CONFIRMED: 0,
  };
  const byCategory = new Map<CostCategory, BudgetLine>(
    costCategorySchema.options.map((c) => [c, emptyLine()]),
  );
  const byCity = new Map<string, BudgetLine>(input.cities.map((c) => [c.id, emptyLine()]));
  const noCity = emptyLine();
  const cityNights = new Map(input.cities.map((c) => [c.id, c.nights]));

  const toTrip = (amount: number, currency: string) =>
    currency === input.currency ? amount : convert(amount, currency);
  const lineFor = (cityId: string | null) => (cityId && byCity.get(cityId)) || noCity;

  const addEstimate = (
    value: number,
    cityId: string | null,
    category: CostCategory,
    source: PriceSource,
  ) => {
    lineFor(cityId).estimated += value;
    byCategory.get(category)!.estimated += value;
    bySource[source] += value;
  };

  for (const a of input.activities) {
    if (a.cancelled || !a.price) continue;
    // Preço sem moeda é tratado como na moeda da viagem.
    const currency = a.currency ?? input.currency;
    const value = toTrip(Number(a.price) * input.travelers, currency);
    if (value === null) {
      unconverted.push({ kind: 'activity', id: a.id, name: a.name, amount: a.price, currency });
      continue;
    }
    addEstimate(value, a.cityId, a.category, a.priceSource ?? 'MANUAL');
  }

  for (const item of input.items) {
    let quantity = 1;
    if (item.unit === 'PER_PERSON') quantity = input.travelers;
    if (item.unit === 'PER_NIGHT') {
      const nights = item.cityId ? cityNights.get(item.cityId) : input.nights;
      if (nights === null || nights === undefined) {
        warnings.push(
          `"${item.description}" é por noite, mas faltam as noites ${item.cityId ? 'da cidade' : 'da viagem'}. Contei uma noite.`,
        );
      } else {
        quantity = nights;
      }
    }
    const value = toTrip(Number(item.amount) * quantity, item.currency);
    if (value === null) {
      unconverted.push({
        kind: 'item',
        id: item.id,
        name: item.description,
        amount: item.amount,
        currency: item.currency,
      });
      continue;
    }
    addEstimate(value, item.cityId, item.category, item.priceSource);
  }

  for (const e of input.expenses) {
    const value =
      e.amountInTripCurrency !== null
        ? Number(e.amountInTripCurrency)
        : toTrip(Number(e.amount), e.currency);
    if (value === null) {
      unconverted.push({
        kind: 'expense',
        id: e.id,
        name: e.description,
        amount: e.amount,
        currency: e.currency,
      });
      continue;
    }
    lineFor(e.cityId).spent += value;
    byCategory.get(e.category)!.spent += value;
  }

  const r = (line: BudgetLine): BudgetLine => ({
    estimated: round(line.estimated),
    spent: round(line.spent),
  });
  const totals = [...byCity.values(), noCity];
  return {
    currency: input.currency,
    budget: input.budgetAmount !== null ? Number(input.budgetAmount) : null,
    estimated: round(totals.reduce((s, l) => s + l.estimated, 0)),
    spent: round(totals.reduce((s, l) => s + l.spent, 0)),
    estimatedBySource: Object.fromEntries(
      Object.entries(bySource).map(([k, v]) => [k, round(v)]),
    ) as Record<PriceSource, number>,
    byCategory: [...byCategory.entries()].map(([category, line]) => ({ category, ...r(line) })),
    cities: input.cities.map((c) => ({
      cityId: c.id,
      name: c.name,
      budget: c.budgetAmount !== null ? Number(c.budgetAmount) : null,
      ...r(byCity.get(c.id)!),
    })),
    noCity: r(noCity),
    unconverted,
    warnings,
  };
}

/** Diferença em meses entre dois AAAA-MM (b - a). */
export function monthsBetween(a: string, b: string): number {
  const [ya, ma] = a.split('-').map(Number);
  const [yb, mb] = b.split('-').map(Number);
  return (yb! - ya!) * 12 + (mb! - ma!);
}

/**
 * Situação do cofrinho. `entries` traz o total guardado em cada mês; vale o mês mais recente.
 * A meta, quando não definida, vem do orçamento da viagem e, na falta dele, da estimativa.
 */
export function buildSavingsSummary(params: {
  goal: SavingsGoal;
  entries: Pick<SavingsEntry, 'month' | 'balance'>[];
  currentMonth: string;
  tripStartDate: string | null;
  /** Orçamento e estimativa já convertidos para a moeda do cofrinho (null = sem valor ou sem cotação). */
  budgetInGoalCurrency: number | null;
  estimateInGoalCurrency: number | null;
}): Omit<SavingsSummary, 'targetRate'> {
  const { goal, entries, currentMonth } = params;
  const sorted = [...entries].sort((a, b) => a.month.localeCompare(b.month));
  const last = sorted.at(-1) ?? null;
  const saved = last ? Number(last.balance) : 0;

  let target: number | null = null;
  let targetSource: SavingsSummary['targetSource'] = null;
  if (goal.targetAmount !== null) {
    target = Number(goal.targetAmount);
    targetSource = 'MANUAL';
  } else if (params.budgetInGoalCurrency !== null && params.budgetInGoalCurrency > 0) {
    target = params.budgetInGoalCurrency;
    targetSource = 'BUDGET';
  } else if (params.estimateInGoalCurrency !== null && params.estimateInGoalCurrency > 0) {
    target = params.estimateInGoalCurrency;
    targetSource = 'ESTIMATE';
  }

  const targetDate = goal.targetDate ?? params.tripStartDate;
  const targetMonth = targetDate ? targetDate.slice(0, 7) : null;
  const monthsLeft = targetMonth ? Math.max(0, monthsBetween(currentMonth, targetMonth)) : null;
  const remaining = target !== null ? Math.max(0, round(target - saved)) : null;
  const monthlyNeeded =
    remaining !== null && monthsLeft !== null ? round(remaining / Math.max(1, monthsLeft)) : null;

  return {
    target: target !== null ? round(target) : null,
    targetSource,
    saved,
    remaining,
    progress: target ? Math.min(1, saved / target) : null,
    targetMonth,
    monthsLeft,
    monthlyNeeded,
    lastMonth: last?.month ?? null,
    updatedThisMonth: last?.month === currentMonth,
  };
}
