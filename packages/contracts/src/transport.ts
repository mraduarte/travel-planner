import { z } from 'zod';
import {
  currencyCodeSchema,
  optionalDate,
  optionalInt,
  optionalMoney,
  optionalText,
  priceSourceSchema,
  type PriceSource,
} from './common.js';
import { optionalTime } from './activities.js';

export const transportModeSchema = z.enum(['TRAIN', 'BUS', 'FLIGHT', 'CAR', 'FERRY', 'OTHER']);
export type TransportMode = z.infer<typeof transportModeSchema>;

export const transportModeLabels: Record<TransportMode, string> = {
  TRAIN: 'Trem',
  BUS: 'Ônibus',
  FLIGHT: 'Avião',
  CAR: 'Carro',
  FERRY: 'Balsa',
  OTHER: 'Outro',
};

export const priceUnitSchema = z.enum(['PER_PERSON', 'TOTAL']);
export type PriceUnit = z.infer<typeof priceUnitSchema>;

/**
 * Trechos automáticos ligam cidades consecutivas do roteiro.
 * Ida (START) e volta (END) são trechos livres, como "São Paulo para Roma".
 */
export const legKindSchema = z.enum(['AUTO', 'START', 'END']);
export type LegKind = z.infer<typeof legKindSchema>;

const optionalUrl = z
  .union([z.literal(''), z.url('Link inválido')])
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

const optionFields = {
  mode: transportModeSchema,
  company: optionalText(120),
  departureTime: optionalTime,
  arrivalTime: optionalTime,
  durationMinutes: optionalInt(0, 7 * 24 * 60),
  price: optionalMoney,
  currency: currencyCodeSchema.nullable().optional(),
  priceSource: priceSourceSchema.optional(),
  priceUnit: priceUnitSchema.optional(),
  bookingUrl: optionalUrl,
  notes: optionalText(1000),
};
export const createTransportOptionSchema = z.object(optionFields);
export type CreateTransportOptionInput = z.input<typeof createTransportOptionSchema>;
export type CreateTransportOptionData = z.output<typeof createTransportOptionSchema>;
export const updateTransportOptionSchema = z.object(optionFields).partial();
export type UpdateTransportOptionInput = z.input<typeof updateTransportOptionSchema>;
export type UpdateTransportOptionData = z.output<typeof updateTransportOptionSchema>;

export const createCustomLegSchema = z.object({
  kind: z.enum(['START', 'END']),
  fromName: z.string().trim().min(1, 'Informe a origem').max(120),
  toName: z.string().trim().min(1, 'Informe o destino').max(120),
  date: optionalDate,
  notes: optionalText(1000),
});
export type CreateCustomLegInput = z.input<typeof createCustomLegSchema>;
export type CreateCustomLegData = z.output<typeof createCustomLegSchema>;

export const updateLegSchema = z.object({
  /** Só para ida e volta; trechos automáticos usam os nomes das cidades. */
  fromName: z.string().trim().min(1).max(120).optional(),
  toName: z.string().trim().min(1).max(120).optional(),
  /** Vazio volta para a data calculada pelas cidades. */
  date: optionalDate,
  selectedOptionId: z.uuid().nullable().optional(),
  notes: optionalText(1000),
});
export type UpdateLegInput = z.input<typeof updateLegSchema>;
export type UpdateLegData = z.output<typeof updateLegSchema>;

export interface TransportOption {
  id: string;
  legId: string;
  mode: TransportMode;
  company: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  durationMinutes: number | null;
  price: string | null;
  currency: string | null;
  priceSource: PriceSource;
  priceUnit: PriceUnit;
  bookingUrl: string | null;
  notes: string | null;
  paid: boolean;
  paidExpenseId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransportLeg {
  id: string;
  kind: LegKind;
  fromCityId: string | null;
  toCityId: string | null;
  fromName: string;
  toName: string;
  /** Data efetiva: a informada no trecho ou a calculada pelas cidades. */
  date: string | null;
  dateSource: 'MANUAL' | 'CITIES' | null;
  /** Distância em linha reta entre as cidades, quando há coordenadas. */
  distanceKm: number | null;
  selectedOptionId: string | null;
  /**
   * Trecho automático que deixou de existir na ordem atual das cidades, mas foi mantido
   * porque tem reserva paga ou opções salvas.
   */
  orphaned: 'PAID' | 'OPTIONS' | null;
  notes: string | null;
  options: TransportOption[];
}

/** Total de uma opção para a viagem toda (por pessoa × viajantes ou valor total). */
export function optionTotal(
  option: Pick<TransportOption, 'price' | 'priceUnit'>,
  travelers: number,
): number | null {
  if (!option.price) return null;
  return Number(option.price) * (option.priceUnit === 'PER_PERSON' ? travelers : 1);
}

/** Pares de cidades consecutivas na ordem do roteiro. */
export function consecutivePairs<T extends { id: string }>(cities: T[]): [T, T][] {
  return cities.slice(1).map((city, i) => [cities[i]!, city]);
}
