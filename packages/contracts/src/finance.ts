import { z } from 'zod';
import {
  currencyCodeSchema,
  isoDateSchema,
  moneyAmountSchema,
  optionalDate,
  optionalMoney,
  optionalText,
  priceSourceSchema,
  type PriceSource,
} from './common.js';

/* ───────────── Câmbio ───────────── */

export const ratesQuerySchema = z.object({ base: currencyCodeSchema });
export type RatesQuery = z.input<typeof ratesQuerySchema>;

export interface ExchangeRates {
  base: string;
  /** Data de referência da cotação informada pelo fornecedor. */
  date: string;
  /** Quanto 1 unidade de `base` vale em cada moeda. */
  rates: Record<string, number>;
  source: string;
  fetchedAt: string;
  /** true quando o fornecedor falhou e veio uma cotação antiga do cache. */
  stale: boolean;
}

/* ───────────── Categorias de custo ───────────── */

export const costCategorySchema = z.enum([
  'ACCOMMODATION',
  'TRANSPORT',
  'FOOD',
  'ACTIVITIES',
  'SHOPPING',
  'DOCUMENTS',
  'OTHER',
]);
export type CostCategory = z.infer<typeof costCategorySchema>;

export const costCategoryLabels: Record<CostCategory, string> = {
  ACCOMMODATION: 'Hospedagem',
  TRANSPORT: 'Transporte',
  FOOD: 'Alimentação',
  ACTIVITIES: 'Passeios e ingressos',
  SHOPPING: 'Compras',
  DOCUMENTS: 'Documentos e seguros',
  OTHER: 'Outros',
};

/* ───────────── Custos previstos ───────────── */

export const budgetUnitSchema = z.enum(['TOTAL', 'PER_NIGHT', 'PER_PERSON']);
export type BudgetUnit = z.infer<typeof budgetUnitSchema>;

export const budgetUnitLabels: Record<BudgetUnit, string> = {
  TOTAL: 'Valor total',
  PER_NIGHT: 'Por noite',
  PER_PERSON: 'Por pessoa',
};

const budgetItemFields = {
  description: z.string().trim().min(1, 'Descreva o custo').max(200),
  category: costCategorySchema,
  cityId: z.uuid().nullable().optional(),
  amount: moneyAmountSchema,
  currency: currencyCodeSchema,
  unit: budgetUnitSchema.default('TOTAL'),
  priceSource: priceSourceSchema.default('ESTIMATE'),
  notes: optionalText(1000),
};
export const createBudgetItemSchema = z.object(budgetItemFields);
export type CreateBudgetItemInput = z.input<typeof createBudgetItemSchema>;
export type CreateBudgetItemData = z.output<typeof createBudgetItemSchema>;
export const updateBudgetItemSchema = z.object(budgetItemFields).partial();
export type UpdateBudgetItemInput = z.input<typeof updateBudgetItemSchema>;
export type UpdateBudgetItemData = z.output<typeof updateBudgetItemSchema>;

export interface BudgetItem {
  id: string;
  tripId: string;
  cityId: string | null;
  description: string;
  category: CostCategory;
  amount: string;
  currency: string;
  unit: BudgetUnit;
  priceSource: PriceSource;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/* ───────────── Despesas ───────────── */

const expenseFields = {
  description: z.string().trim().min(1, 'Descreva a despesa').max(200),
  category: costCategorySchema,
  cityId: z.uuid().nullable().optional(),
  activityId: z.uuid().nullable().optional(),
  transportOptionId: z.uuid().nullable().optional(),
  amount: moneyAmountSchema,
  currency: currencyCodeSchema,
  date: isoDateSchema,
  /** Quanto foi cobrado na moeda da viagem (fatura do cartão, por exemplo). Vazio = converter pela cotação. */
  amountInTripCurrency: optionalMoney,
  notes: optionalText(1000),
};
export const createExpenseSchema = z.object(expenseFields);
export type CreateExpenseInput = z.input<typeof createExpenseSchema>;
export type CreateExpenseData = z.output<typeof createExpenseSchema>;
export const updateExpenseSchema = z.object(expenseFields).partial();
export type UpdateExpenseInput = z.input<typeof updateExpenseSchema>;
export type UpdateExpenseData = z.output<typeof updateExpenseSchema>;

export interface Expense {
  id: string;
  tripId: string;
  cityId: string | null;
  activityId: string | null;
  transportOptionId: string | null;
  description: string;
  category: CostCategory;
  amount: string;
  currency: string;
  date: string;
  /** Valor na moeda da viagem. null quando ainda não deu para converter. */
  amountInTripCurrency: string | null;
  /** De onde veio a conversão: informada por você, cotação do dia ou mesma moeda. */
  conversionSource: 'MANUAL' | 'API_QUOTE' | 'SAME_CURRENCY' | null;
  rate: number | null;
  rateDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/* ───────────── Resumo do orçamento ───────────── */

export interface BudgetLine {
  estimated: number;
  spent: number;
}

export interface BudgetSummary {
  currency: string;
  /** Orçamento que você definiu para a viagem. */
  budget: number | null;
  estimated: number;
  spent: number;
  /** Quanto do estimado vem de cada origem de preço. */
  estimatedBySource: Record<PriceSource, number>;
  byCategory: (BudgetLine & { category: CostCategory })[];
  cities: (BudgetLine & { cityId: string; name: string; budget: number | null })[];
  /** Custos sem cidade (seguro, passagem internacional...). */
  noCity: BudgetLine;
  /** Valores que não puderam ser convertidos (câmbio indisponível). Ficam fora dos totais. */
  unconverted: {
    kind: 'activity' | 'item' | 'expense';
    id: string;
    name: string;
    amount: string;
    currency: string;
  }[];
  warnings: string[];
  rates: { currency: string; rate: number; date: string; source: string; stale: boolean }[];
}

/* ───────────── Cofrinho ───────────── */

export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM');

export const updateSavingsGoalSchema = z.object({
  targetAmount: optionalMoney,
  currency: currencyCodeSchema.optional(),
  targetDate: optionalDate,
});
export type UpdateSavingsGoalInput = z.input<typeof updateSavingsGoalSchema>;
export type UpdateSavingsGoalData = z.output<typeof updateSavingsGoalSchema>;

export const savingsEntrySchema = z.object({
  /** Total guardado até este mês (não o depósito do mês). */
  balance: moneyAmountSchema,
  note: optionalText(300),
});
export type SavingsEntryInput = z.input<typeof savingsEntrySchema>;
export type SavingsEntryData = z.output<typeof savingsEntrySchema>;

export interface SavingsEntry {
  month: string;
  balance: string;
  note: string | null;
  updatedAt: string;
}

export interface SavingsGoal {
  targetAmount: string | null;
  currency: string;
  targetDate: string | null;
}

export interface SavingsSummary {
  target: number | null;
  /** De onde veio a meta: definida por você, orçamento da viagem ou estimativa do roteiro. */
  targetSource: 'MANUAL' | 'BUDGET' | 'ESTIMATE' | null;
  /** Cotação usada para levar a meta da moeda da viagem para a moeda do cofrinho. */
  targetRate: { rate: number; date: string; source: string } | null;
  saved: number;
  remaining: number | null;
  progress: number | null;
  targetMonth: string | null;
  monthsLeft: number | null;
  monthlyNeeded: number | null;
  lastMonth: string | null;
  updatedThisMonth: boolean;
}

export interface Savings {
  goal: SavingsGoal;
  entries: SavingsEntry[];
  summary: SavingsSummary;
}
