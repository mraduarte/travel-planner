import type {
  CreatePlaceCategoryInput,
  CreatePlaceInput,
  CreatePlaceListInput,
  ListPlacesQuery,
  Place,
  PlaceCategory,
  PlaceList,
  PlaceSearchResult,
  ProviderMeta,
  UpdatePlaceInput,
} from '@travel/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tripKeys } from '@/features/trips/api/hooks';
import { apiRequest } from '@/lib/api';
import { toastError } from '@/lib/toast-error';

export const placeKeys = {
  categories: ['place-categories'] as const,
  places: (tripId: string) => ['trips', tripId, 'places'] as const,
  list: (tripId: string, filters: ListPlacesQuery) => ['trips', tripId, 'places', filters] as const,
  lists: (tripId: string) => ['trips', tripId, 'lists'] as const,
};

export function useCategories() {
  return useQuery({
    queryKey: placeKeys.categories,
    queryFn: () => apiRequest<PlaceCategory[]>('/place-categories'),
    staleTime: 10 * 60_000,
  });
}

export function usePlaces(tripId: string, filters: ListPlacesQuery) {
  const params = new URLSearchParams(
    Object.entries(filters)
      .filter(([, v]) => v !== undefined && v !== '' && v !== null)
      .map(([k, v]) => [k, String(v)]),
  );
  return useQuery({
    queryKey: placeKeys.list(tripId, filters),
    queryFn: () => apiRequest<Place[]>(`/trips/${tripId}/places?${params}`),
    placeholderData: keepPreviousData,
  });
}

export function useLists(tripId: string) {
  return useQuery({
    queryKey: placeKeys.lists(tripId),
    queryFn: () => apiRequest<PlaceList[]>(`/trips/${tripId}/lists`),
  });
}

export function useNearbySearch(params: {
  lat?: number | null;
  lng?: number | null;
  category?: string;
  q?: string;
  radius: number;
}) {
  const enabled = params.lat != null && params.lng != null;
  return useQuery({
    queryKey: ['geo', 'places', params],
    queryFn: () =>
      apiRequest<{ results: PlaceSearchResult[]; meta: ProviderMeta & { stale: boolean } }>(
        `/geo/places?${new URLSearchParams({
          lat: String(params.lat),
          lng: String(params.lng),
          radius: String(params.radius),
          ...(params.category ? { category: params.category } : {}),
          ...(params.q ? { q: params.q } : {}),
        })}`,
      ),
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

export function usePlaceMutations(tripId: string) {
  const queryClient = useQueryClient();
  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: placeKeys.places(tripId) }),
      queryClient.invalidateQueries({ queryKey: placeKeys.lists(tripId) }),
      queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId), exact: true }),
      queryClient.invalidateQueries({ queryKey: tripKeys.all, exact: true }),
    ]);
  const base = `/trips/${tripId}`;
  return {
    create: useMutation({
      mutationFn: (input: CreatePlaceInput) =>
        apiRequest<Place>(`${base}/places`, { method: 'POST', body: input }),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ id, ...input }: UpdatePlaceInput & { id: string }) =>
        apiRequest<Place>(`${base}/places/${id}`, { method: 'PATCH', body: input }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
    remove: useMutation({
      mutationFn: (id: string) => apiRequest<void>(`${base}/places/${id}`, { method: 'DELETE' }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
    createList: useMutation({
      mutationFn: (input: CreatePlaceListInput) =>
        apiRequest<PlaceList>(`${base}/lists`, { method: 'POST', body: input }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
    removeList: useMutation({
      mutationFn: (id: string) => apiRequest<void>(`${base}/lists/${id}`, { method: 'DELETE' }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
    toggleList: useMutation({
      mutationFn: ({ listId, placeId, add }: { listId: string; placeId: string; add: boolean }) =>
        apiRequest<void>(`${base}/lists/${listId}/places/${placeId}`, {
          method: add ? 'PUT' : 'DELETE',
        }),
      onSuccess: invalidate,
      onError: (e) => toastError(e),
    }),
  };
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePlaceCategoryInput) =>
      apiRequest<PlaceCategory>('/place-categories', { method: 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: placeKeys.categories }),
    onError: (e) => toastError(e),
  });
}
