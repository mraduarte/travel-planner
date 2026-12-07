import type {
  CreateCustomLegInput,
  CreateTransportOptionInput,
  TransportLeg,
  UpdateLegInput,
  UpdateTransportOptionInput,
} from '@travel/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { financeKeys } from '@/features/finance/api';
import { apiRequest } from '@/lib/api';
import { toastError } from '@/lib/toast-error';

export const transportKeys = {
  legs: (tripId: string) => ['trips', tripId, 'transport'] as const,
};

export function useTransport(tripId: string) {
  return useQuery({
    queryKey: transportKeys.legs(tripId),
    queryFn: () => apiRequest<TransportLeg[]>(`/trips/${tripId}/transport`),
  });
}

/** Toda rota devolve a lista completa: grava no cache e atualiza o orçamento. */
export function useTransportMutations(tripId: string) {
  const queryClient = useQueryClient();
  const base = `/trips/${tripId}/transport`;
  const done = (legs: TransportLeg[]) => {
    queryClient.setQueryData(transportKeys.legs(tripId), legs);
    return queryClient.invalidateQueries({ queryKey: financeKeys.all(tripId) });
  };
  const call = (path: string, method: string, body?: unknown) =>
    apiRequest<TransportLeg[]>(`${base}${path}`, { method, body });

  return {
    createLeg: useMutation({
      mutationFn: (input: CreateCustomLegInput) => call('/legs', 'POST', input),
      onSuccess: done,
    }),
    updateLeg: useMutation({
      mutationFn: ({ legId, ...input }: UpdateLegInput & { legId: string }) =>
        call(`/legs/${legId}`, 'PATCH', input),
      // Trocar a opção escolhida reflete na hora; desfaz se a API recusar.
      onMutate: async ({ legId, selectedOptionId }) => {
        const key = transportKeys.legs(tripId);
        await queryClient.cancelQueries({ queryKey: key });
        const previous = queryClient.getQueryData<TransportLeg[]>(key);
        if (previous && selectedOptionId !== undefined) {
          queryClient.setQueryData(
            key,
            previous.map((l) => (l.id === legId ? { ...l, selectedOptionId } : l)),
          );
        }
        return { previous };
      },
      onSuccess: done,
      onError: (e, _v, context) => {
        if (context?.previous)
          queryClient.setQueryData(transportKeys.legs(tripId), context.previous);
        toastError(e);
      },
    }),
    removeLeg: useMutation({
      mutationFn: (legId: string) => call(`/legs/${legId}`, 'DELETE'),
      onSuccess: done,
      onError: (e) => toastError(e),
    }),
    createOption: useMutation({
      mutationFn: ({ legId, ...input }: CreateTransportOptionInput & { legId: string }) =>
        call(`/legs/${legId}/options`, 'POST', input),
      onSuccess: done,
    }),
    updateOption: useMutation({
      mutationFn: ({
        legId,
        optionId,
        ...input
      }: UpdateTransportOptionInput & { legId: string; optionId: string }) =>
        call(`/legs/${legId}/options/${optionId}`, 'PATCH', input),
      onSuccess: done,
    }),
    removeOption: useMutation({
      mutationFn: ({ legId, optionId }: { legId: string; optionId: string }) =>
        call(`/legs/${legId}/options/${optionId}`, 'DELETE'),
      onSuccess: done,
      onError: (e) => toastError(e),
    }),
    pay: useMutation({
      mutationFn: ({ legId, optionId }: { legId: string; optionId: string }) =>
        call(`/legs/${legId}/options/${optionId}/payment`, 'PUT', {}),
      onSuccess: done,
      onError: (e) => toastError(e),
    }),
    unpay: useMutation({
      mutationFn: ({ legId, optionId }: { legId: string; optionId: string }) =>
        call(`/legs/${legId}/options/${optionId}/payment`, 'DELETE'),
      onSuccess: done,
      onError: (e) => toastError(e),
    }),
  };
}

/**
 * Atalhos para pesquisar o trecho em sites externos. Não trazemos preços deles:
 * você confere lá e salva a opção aqui com a origem do preço.
 */
export function searchLinks(leg: Pick<TransportLeg, 'fromName' | 'toName' | 'date'>) {
  const from = encodeURIComponent(leg.fromName);
  const to = encodeURIComponent(leg.toName);
  const flights = `Flights from ${leg.fromName} to ${leg.toName}${leg.date ? ` on ${leg.date}` : ''}`;
  return [
    {
      label: 'Rome2Rio',
      hint: 'todas as formas de ir',
      url: `https://www.rome2rio.com/map/${from}/${to}`,
    },
    {
      label: 'Google Maps',
      hint: 'trem e ônibus',
      url: `https://www.google.com/maps/dir/?api=1&origin=${from}&destination=${to}&travelmode=transit`,
    },
    {
      label: 'Google Flights',
      hint: 'voos',
      url: `https://www.google.com/travel/flights?hl=pt-BR&q=${encodeURIComponent(flights)}`,
    },
  ];
}
