import type {
  AddTripCityInput,
  AddTripCountryInput,
  CountryReference,
  CreateTripInput,
  GeoResult,
  ProviderMeta,
  TripCity,
  TripCountry,
  TripDetail,
  TripSummary,
  UpdateTripCityInput,
  UpdateTripCountryInput,
  UpdateTripInput,
} from '@travel/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { toastError } from '@/lib/toast-error';

export const tripKeys = {
  all: ['trips'] as const,
  detail: (id: string) => ['trips', id] as const,
};

export function useTrips() {
  return useQuery({ queryKey: tripKeys.all, queryFn: () => apiRequest<TripSummary[]>('/trips') });
}

export function useTrip(tripId: string) {
  return useQuery({
    queryKey: tripKeys.detail(tripId),
    queryFn: () => apiRequest<TripDetail>(`/trips/${tripId}`),
  });
}

export function useCountries() {
  return useQuery({
    queryKey: ['reference', 'countries'],
    queryFn: () => apiRequest<CountryReference[]>('/reference/countries'),
    staleTime: Infinity,
  });
}

export function useGeoSearch(q: string, countryCode?: string) {
  const query = q.trim();
  return useQuery({
    queryKey: ['geo', 'search', query.toLowerCase(), countryCode],
    queryFn: () =>
      apiRequest<{ results: GeoResult[]; meta: ProviderMeta & { stale: boolean } }>(
        `/geo/search?${new URLSearchParams({ q: query, ...(countryCode ? { countryCode } : {}) })}`,
      ),
    enabled: query.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Invalida lista e detalhe: qualquer mudança em destinos muda os resumos do dashboard. */
function useInvalidateTrip() {
  const queryClient = useQueryClient();
  return (tripId?: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: tripKeys.all, exact: true }),
      tripId ? queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) }) : undefined,
    ]);
}

export function useCreateTrip() {
  const invalidate = useInvalidateTrip();
  return useMutation({
    mutationFn: (input: CreateTripInput) =>
      apiRequest<TripDetail>('/trips', { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateTrip(tripId: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateTrip();
  return useMutation({
    mutationFn: (input: UpdateTripInput) =>
      apiRequest<TripDetail>(`/trips/${tripId}`, { method: 'PATCH', body: input }),
    onSuccess: (trip) => {
      queryClient.setQueryData(tripKeys.detail(tripId), trip);
      return invalidate();
    },
  });
}

export function useDeleteTrip() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tripId: string) => apiRequest<void>(`/trips/${tripId}`, { method: 'DELETE' }),
    onSuccess: (_, tripId) => {
      queryClient.removeQueries({ queryKey: tripKeys.detail(tripId) });
      return queryClient.invalidateQueries({ queryKey: tripKeys.all, exact: true });
    },
  });
}

export function useDestinationMutations(tripId: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateTrip();
  const base = `/trips/${tripId}`;
  const onError = (error: unknown) => toastError(error);
  const onSettled = () => invalidate(tripId);

  /** Reordena localmente antes da resposta para o arrastar parecer instantâneo. */
  const optimistic = (update: (trip: TripDetail) => TripDetail) => {
    const key = tripKeys.detail(tripId);
    const previous = queryClient.getQueryData<TripDetail>(key);
    if (previous) queryClient.setQueryData(key, update(previous));
    return { previous };
  };
  const rollback = (_e: unknown, _v: unknown, context?: { previous?: TripDetail }) => {
    if (context?.previous) queryClient.setQueryData(tripKeys.detail(tripId), context.previous);
  };

  return {
    addCountry: useMutation({
      mutationFn: (input: AddTripCountryInput) =>
        apiRequest<TripCountry>(`${base}/countries`, { method: 'POST', body: input }),
      onError,
      onSettled,
    }),
    updateCountry: useMutation({
      mutationFn: ({ id, ...input }: UpdateTripCountryInput & { id: string }) =>
        apiRequest<TripCountry>(`${base}/countries/${id}`, { method: 'PATCH', body: input }),
      onError,
      onSettled,
    }),
    removeCountry: useMutation({
      mutationFn: (id: string) => apiRequest<void>(`${base}/countries/${id}`, { method: 'DELETE' }),
      onError,
      onSettled,
    }),
    reorderCountries: useMutation({
      mutationFn: (ids: string[]) =>
        apiRequest<void>(`${base}/countries/order`, { method: 'PUT', body: { ids } }),
      onMutate: (ids) =>
        optimistic((trip) => ({
          ...trip,
          destinations: ids
            .map((id) => trip.destinations.find((c) => c.id === id)!)
            .filter(Boolean),
        })),
      onError: (error, ids, context) => {
        rollback(error, ids, context);
        onError(error);
      },
      onSettled,
    }),
    addCity: useMutation({
      mutationFn: ({ countryId, ...input }: AddTripCityInput & { countryId: string }) =>
        apiRequest<TripCity>(`${base}/countries/${countryId}/cities`, {
          method: 'POST',
          body: input,
        }),
      onError,
      onSettled,
    }),
    updateCity: useMutation({
      mutationFn: ({ id, ...input }: UpdateTripCityInput & { id: string }) =>
        apiRequest<TripCity>(`${base}/cities/${id}`, { method: 'PATCH', body: input }),
      onError,
      onSettled,
    }),
    removeCity: useMutation({
      mutationFn: (id: string) => apiRequest<void>(`${base}/cities/${id}`, { method: 'DELETE' }),
      onError,
      onSettled,
    }),
    reorderCities: useMutation({
      mutationFn: ({ countryId, ids }: { countryId: string; ids: string[] }) =>
        apiRequest<void>(`${base}/countries/${countryId}/cities/order`, {
          method: 'PUT',
          body: { ids },
        }),
      onMutate: ({ countryId, ids }) =>
        optimistic((trip) => {
          const allCities = trip.destinations.flatMap((c) => c.cities);
          return {
            ...trip,
            destinations: trip.destinations.map((country) =>
              country.id === countryId
                ? {
                    ...country,
                    cities: ids.map((id) => allCities.find((c) => c.id === id)!).filter(Boolean),
                  }
                : { ...country, cities: country.cities.filter((c) => !ids.includes(c.id)) },
            ),
          };
        }),
      onError: (error, vars, context) => {
        rollback(error, vars, context);
        onError(error);
      },
      onSettled,
    }),
  };
}
