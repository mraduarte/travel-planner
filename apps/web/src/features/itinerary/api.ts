import type {
  Activity,
  ApplyPlanInput,
  CreateActivityInput,
  RouteQuery,
  RouteResult,
  UpdateActivityInput,
} from '@travel/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { financeKeys } from '@/features/finance/api';
import { placeKeys } from '@/features/places/api';
import { apiRequest } from '@/lib/api';
import { toastError } from '@/lib/toast-error';

export const activityKeys = {
  all: (tripId: string) => ['trips', tripId, 'activities'] as const,
};

export function useActivities(tripId: string) {
  return useQuery({
    queryKey: activityKeys.all(tripId),
    queryFn: () => apiRequest<Activity[]>(`/trips/${tripId}/activities`),
  });
}

/** Ordena como a API: por dia (sem data por último) e posição. */
export function sortActivities(list: Activity[]): Activity[] {
  return [...list].sort((a, b) => {
    const da = a.dayIndex ?? Number.MAX_SAFE_INTEGER;
    const db = b.dayIndex ?? Number.MAX_SAFE_INTEGER;
    return da - db || (a.position < b.position ? -1 : a.position > b.position ? 1 : 0);
  });
}

export function useActivityMutations(tripId: string) {
  const queryClient = useQueryClient();
  const key = activityKeys.all(tripId);
  const base = `/trips/${tripId}/activities`;
  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({ queryKey: placeKeys.places(tripId) }),
      queryClient.invalidateQueries({ queryKey: financeKeys.all(tripId) }),
    ]);

  return {
    create: useMutation({
      mutationFn: (input: CreateActivityInput) =>
        apiRequest<Activity>(base, { method: 'POST', body: input }),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ id, ...input }: UpdateActivityInput & { id: string }) =>
        apiRequest<Activity>(`${base}/${id}`, { method: 'PATCH', body: input }),
      onSuccess: invalidate,
    }),
    duplicate: useMutation({
      mutationFn: (id: string) =>
        apiRequest<Activity>(`${base}/${id}/duplicate`, { method: 'POST' }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
    remove: useMutation({
      mutationFn: (id: string) => apiRequest<void>(`${base}/${id}`, { method: 'DELETE' }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
    applyPlan: useMutation({
      mutationFn: (plan: ApplyPlanInput) =>
        apiRequest<Activity[]>(`${base}/plan`, { method: 'PUT', body: plan }),
      onSuccess: (list) => {
        queryClient.setQueryData(key, list);
        return invalidate();
      },
    }),
    pay: useMutation({
      mutationFn: (id: string) =>
        apiRequest<Activity>(`${base}/${id}/payment`, { method: 'PUT', body: {} }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
    unpay: useMutation({
      mutationFn: (id: string) =>
        apiRequest<Activity>(`${base}/${id}/payment`, { method: 'DELETE' }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
    /** Atualiza a tela na hora e desfaz se a API recusar. */
    move: useMutation({
      mutationFn: ({ dayIndex, ids }: { dayIndex: number | null; ids: string[] }) =>
        apiRequest<Activity[]>(`${base}/order`, { method: 'PUT', body: { dayIndex, ids } }),
      onMutate: async ({ dayIndex, ids }) => {
        await queryClient.cancelQueries({ queryKey: key });
        const previous = queryClient.getQueryData<Activity[]>(key);
        if (previous) {
          const order = new Map(ids.map((id, i) => [id, i]));
          const next = previous.map((a) =>
            order.has(a.id)
              ? { ...a, dayIndex, position: String(order.get(a.id)).padStart(6, '0') }
              : a,
          );
          // Posições provisórias só valem dentro do dia movido; a resposta da API substitui tudo.
          queryClient.setQueryData(key, sortActivities(next));
        }
        return { previous };
      },
      onError: (e, _v, context) => {
        if (context?.previous) queryClient.setQueryData(key, context.previous);
        toastError(e);
      },
      onSuccess: (list) => queryClient.setQueryData(key, list),
      onSettled: () => queryClient.invalidateQueries({ queryKey: placeKeys.places(tripId) }),
    }),
  };
}

/** Rota real (OSRM) entre os pontos de um dia; cai para estimativa na própria API. */
export function useDayRoute(points: { lat: number; lng: number }[], mode: 'foot' | 'car' = 'foot') {
  return useQuery({
    queryKey: ['geo', 'route', mode, points],
    queryFn: () =>
      apiRequest<RouteResult>('/geo/route', {
        method: 'POST',
        body: { mode, points } satisfies RouteQuery,
      }),
    enabled: points.length >= 2,
    staleTime: 60 * 60_000,
    retry: false,
  });
}
