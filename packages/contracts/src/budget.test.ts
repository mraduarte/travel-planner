import { describe, expect, it } from 'vitest';
import { buildBudgetSummary, buildSavingsSummary, type BudgetInput } from './budget.js';

const base: BudgetInput = {
  currency: 'BRL',
  budgetAmount: '30000',
  travelers: 2,
  nights: 5,
  cities: [
    { id: 'roma', name: 'Roma', nights: 3, budgetAmount: '12000' },
    { id: 'flo', name: 'Florença', nights: 2, budgetAmount: null },
  ],
  activities: [],
  items: [],
  expenses: [],
};
const eurToBrl = (amount: number, from: string) => (from === 'EUR' ? amount * 6 : null);

describe('buildBudgetSummary', () => {
  it('ingresso no roteiro entra por pessoa, convertido, na cidade e na viagem', () => {
    const s = buildBudgetSummary(
      {
        ...base,
        activities: [
          {
            id: 'a',
            name: 'Coliseu',
            cityId: 'roma',
            category: 'ACTIVITIES',
            price: '18',
            currency: 'EUR',
            priceSource: 'MANUAL',
            cancelled: false,
          },
        ],
      },
      eurToBrl,
    );
    expect(s.estimated).toBe(216);
    expect(s.cities[0]).toMatchObject({ name: 'Roma', estimated: 216, budget: 12000 });
    expect(s.byCategory.find((c) => c.category === 'ACTIVITIES')?.estimated).toBe(216);
    expect(s.estimatedBySource.MANUAL).toBe(216);
  });

  it('multiplica custo por noite pelas noites da cidade e ignora atividade cancelada', () => {
    const s = buildBudgetSummary(
      {
        ...base,
        activities: [
          {
            id: 'a',
            name: 'X',
            cityId: 'roma',
            category: 'ACTIVITIES',
            price: '50',
            currency: 'BRL',
            priceSource: 'MANUAL',
            cancelled: true,
          },
        ],
        items: [
          {
            id: 'i',
            description: 'Hotel',
            cityId: 'roma',
            category: 'ACCOMMODATION',
            amount: '100',
            currency: 'EUR',
            unit: 'PER_NIGHT',
            priceSource: 'ESTIMATE',
          },
          {
            id: 'j',
            description: 'Seguro',
            cityId: null,
            category: 'DOCUMENTS',
            amount: '150',
            currency: 'BRL',
            unit: 'PER_PERSON',
            priceSource: 'CONFIRMED',
          },
        ],
      },
      eurToBrl,
    );
    expect(s.cities[0]!.estimated).toBe(1800);
    expect(s.noCity.estimated).toBe(300);
    expect(s.estimated).toBe(2100);
    expect(s.estimatedBySource).toMatchObject({ ESTIMATE: 1800, CONFIRMED: 300 });
  });

  it('gasto usa o valor cobrado quando informado e lista o que não deu para converter', () => {
    const s = buildBudgetSummary(
      {
        ...base,
        expenses: [
          {
            id: 'e1',
            description: 'Jantar',
            cityId: 'flo',
            category: 'FOOD',
            amount: '80',
            currency: 'EUR',
            amountInTripCurrency: '512.30',
          },
          {
            id: 'e2',
            description: 'Táxi',
            cityId: 'flo',
            category: 'TRANSPORT',
            amount: '30',
            currency: 'CHF',
            amountInTripCurrency: null,
          },
        ],
      },
      eurToBrl,
    );
    expect(s.spent).toBe(512.3);
    expect(s.cities[1]!.spent).toBe(512.3);
    expect(s.unconverted).toEqual([expect.objectContaining({ kind: 'expense', currency: 'CHF' })]);
  });

  it('avisa quando custo por noite não tem noites', () => {
    const s = buildBudgetSummary(
      {
        ...base,
        cities: [{ id: 'x', name: 'X', nights: null, budgetAmount: null }],
        items: [
          {
            id: 'i',
            description: 'Hostel',
            cityId: 'x',
            category: 'ACCOMMODATION',
            amount: '80',
            currency: 'BRL',
            unit: 'PER_NIGHT',
            priceSource: 'ESTIMATE',
          },
        ],
      },
      eurToBrl,
    );
    expect(s.estimated).toBe(80);
    expect(s.warnings[0]).toContain('Hostel');
  });
});

describe('buildSavingsSummary', () => {
  const goal = { targetAmount: null, currency: 'BRL', targetDate: null };

  it('usa o orçamento como meta e calcula quanto guardar por mês até a viagem', () => {
    const s = buildSavingsSummary({
      goal,
      entries: [
        { month: '2026-11', balance: '4000' },
        { month: '2026-12', balance: '6000' },
      ],
      currentMonth: '2026-12',
      tripStartDate: '2027-05-08',
      budgetInGoalCurrency: 30000,
      estimateInGoalCurrency: 25000,
    });
    expect(s).toMatchObject({
      target: 30000,
      targetSource: 'BUDGET',
      saved: 6000,
      remaining: 24000,
      monthsLeft: 5,
      monthlyNeeded: 4800,
      progress: 0.2,
      updatedThisMonth: true,
    });
  });

  it('meta definida tem prioridade; sem datas não calcula mensalidade', () => {
    const s = buildSavingsSummary({
      goal: { ...goal, targetAmount: '10000' },
      entries: [],
      currentMonth: '2026-12',
      tripStartDate: null,
      budgetInGoalCurrency: 30000,
      estimateInGoalCurrency: null,
    });
    expect(s).toMatchObject({
      target: 10000,
      targetSource: 'MANUAL',
      saved: 0,
      monthsLeft: null,
      monthlyNeeded: null,
      updatedThisMonth: false,
    });
  });
});
