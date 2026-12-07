import type {
  BudgetItem,
  BudgetSummary,
  CreateBudgetItemInput,
  CreateExpenseInput,
  ExchangeRates,
  Expense,
  Savings,
  SavingsEntryInput,
  UpdateBudgetItemInput,
  UpdateExpenseInput,
  UpdateSavingsGoalInput,
} from '@travel/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { toastError } from '@/lib/toast-error';

export const financeKeys = {
  all: (tripId: string) => ['trips', tripId, 'finance'] as const,
  budget: (tripId: string) => ['trips', tripId, 'finance', 'budget'] as const,
  items: (tripId: string) => ['trips', tripId, 'finance', 'items'] as const,
  expenses: (tripId: string) => ['trips', tripId, 'finance', 'expenses'] as const,
  savings: (tripId: string) => ['trips', tripId, 'finance', 'savings'] as const,
};

export function useBudget(tripId: string) {
  return useQuery({
    queryKey: financeKeys.budget(tripId),
    queryFn: () => apiRequest<BudgetSummary>(`/trips/${tripId}/budget`),
  });
}

export function useBudgetItems(tripId: string) {
  return useQuery({
    queryKey: financeKeys.items(tripId),
    queryFn: () => apiRequest<BudgetItem[]>(`/trips/${tripId}/budget-items`),
  });
}

export function useExpenses(tripId: string) {
  return useQuery({
    queryKey: financeKeys.expenses(tripId),
    queryFn: () => apiRequest<Expense[]>(`/trips/${tripId}/expenses`),
  });
}

export function useSavings(tripId: string) {
  return useQuery({
    queryKey: financeKeys.savings(tripId),
    queryFn: () => apiRequest<Savings>(`/trips/${tripId}/savings`),
  });
}

export function useRates(base: string) {
  return useQuery({
    queryKey: ['rates', base],
    queryFn: () => apiRequest<ExchangeRates>(`/rates?base=${base}`),
    enabled: /^[A-Z]{3}$/.test(base),
    staleTime: 30 * 60_000,
    retry: false,
  });
}

export function useFinanceMutations(tripId: string) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: financeKeys.all(tripId) });
  const base = `/trips/${tripId}`;
  return {
    createItem: useMutation({
      mutationFn: (input: CreateBudgetItemInput) =>
        apiRequest<BudgetItem>(`${base}/budget-items`, { method: 'POST', body: input }),
      onSuccess: invalidate,
    }),
    updateItem: useMutation({
      mutationFn: ({ id, ...input }: UpdateBudgetItemInput & { id: string }) =>
        apiRequest<BudgetItem>(`${base}/budget-items/${id}`, { method: 'PATCH', body: input }),
      onSuccess: invalidate,
    }),
    removeItem: useMutation({
      mutationFn: (id: string) =>
        apiRequest<void>(`${base}/budget-items/${id}`, { method: 'DELETE' }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
    createExpense: useMutation({
      mutationFn: (input: CreateExpenseInput) =>
        apiRequest<Expense>(`${base}/expenses`, { method: 'POST', body: input }),
      onSuccess: invalidate,
    }),
    updateExpense: useMutation({
      mutationFn: ({ id, ...input }: UpdateExpenseInput & { id: string }) =>
        apiRequest<Expense>(`${base}/expenses/${id}`, { method: 'PATCH', body: input }),
      onSuccess: invalidate,
    }),
    removeExpense: useMutation({
      mutationFn: (id: string) => apiRequest<void>(`${base}/expenses/${id}`, { method: 'DELETE' }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
  };
}

export function useSavingsMutations(tripId: string) {
  const queryClient = useQueryClient();
  const key = financeKeys.savings(tripId);
  const base = `/trips/${tripId}/savings`;
  const set = (data: Savings) => queryClient.setQueryData(key, data);
  return {
    updateGoal: useMutation({
      mutationFn: (input: UpdateSavingsGoalInput) =>
        apiRequest<Savings>(base, { method: 'PUT', body: input }),
      onSuccess: set,
    }),
    setEntry: useMutation({
      mutationFn: ({ month, ...input }: SavingsEntryInput & { month: string }) =>
        apiRequest<Savings>(`${base}/entries/${month}`, { method: 'PUT', body: input }),
      onSuccess: set,
    }),
    removeEntry: useMutation({
      mutationFn: (month: string) =>
        apiRequest<Savings>(`${base}/entries/${month}`, { method: 'DELETE' }),
      onSuccess: set,
      onError: (e) => toastError(e),
    }),
  };
}

/** Valor com 2 casas na moeda (o formatMoney geral arredonda para inteiros). */
export function money(amount: number | string | null, currency: string, digits = 2): string {
  if (amount === null || amount === '') return '';
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(Number(amount));
  } catch {
    return `${currency} ${Number(amount).toFixed(digits)}`;
  }
}
