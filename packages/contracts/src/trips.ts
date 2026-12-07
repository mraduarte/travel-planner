import { z } from 'zod';
import {
  countryCodeSchema,
  currencyCodeSchema,
  optionalDate,
  optionalInt,
  optionalMoney,
  optionalText,
} from './common.js';

export const tripStatusSchema = z.enum(['PLANNING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED']);
export type TripStatus = z.infer<typeof tripStatusSchema>;

export const tripStatusLabels: Record<TripStatus, string> = {
  PLANNING: 'Planejando',
  CONFIRMED: 'Confirmada',
  IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Concluída',
};

export const travelStyleSchema = z.enum(['ECONOMIC', 'INTERMEDIATE', 'COMFORT']);
export type TravelStyle = z.infer<typeof travelStyleSchema>;

export const travelStyleLabels: Record<TravelStyle, string> = {
  ECONOMIC: 'Econômico',
  INTERMEDIATE: 'Intermediário',
  COMFORT: 'Confortável',
};

const dateRange = <T extends { startDate?: string | null; endDate?: string | null }>(value: T) =>
  !value.startDate || !value.endDate || value.startDate <= value.endDate;

const tripFields = {
  name: z.string().trim().min(1, 'Dê um nome para a viagem').max(120, 'Nome muito longo'),
  description: optionalText(2000),
  coverImageUrl: z
    .union([z.literal(''), z.url('Informe um link de imagem válido')])
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional(),
  startDate: optionalDate,
  endDate: optionalDate,
  plannedDays: optionalInt(1, 365),
  travelers: z.coerce.number().int().min(1, 'Pelo menos 1 viajante').max(50).optional(),
  budgetAmount: optionalMoney,
  currency: currencyCodeSchema.optional(),
  travelStyle: travelStyleSchema.nullable().optional(),
  status: tripStatusSchema.optional(),
  notes: optionalText(5000),
};

export const createTripSchema = z
  .object(tripFields)
  .refine(dateRange, { message: 'A data final precisa ser depois da inicial', path: ['endDate'] });
export type CreateTripInput = z.input<typeof createTripSchema>;
export type CreateTripData = z.output<typeof createTripSchema>;

export const updateTripSchema = z
  .object(tripFields)
  .partial()
  .refine(dateRange, { message: 'A data final precisa ser depois da inicial', path: ['endDate'] });
export type UpdateTripInput = z.input<typeof updateTripSchema>;
export type UpdateTripData = z.output<typeof updateTripSchema>;

export interface TripCity {
  id: string;
  tripCountryId: string;
  name: string;
  lat: number | null;
  lng: number | null;
  providerRef: string | null;
  arrivalDate: string | null;
  departureDate: string | null;
  plannedNights: number | null;
  /** Noites efetivas: datas quando existem, senão o informado. */
  nights: number | null;
  budgetAmount: string | null;
  notes: string | null;
  position: string;
}

export interface TripCountry {
  id: string;
  tripId: string;
  countryCode: string;
  name: string;
  flag: string;
  currencies: string[];
  languages: string[];
  arrivalDate: string | null;
  departureDate: string | null;
  plannedDays: number | null;
  budgetAmount: string | null;
  notes: string | null;
  position: string;
  cities: TripCity[];
}

export interface TripSummary {
  id: string;
  name: string;
  description: string | null;
  coverImageUrl: string | null;
  startDate: string | null;
  endDate: string | null;
  plannedDays: number | null;
  /** Dias efetivos: datas da viagem, senão o informado, senão a soma das cidades. */
  days: number | null;
  travelers: number;
  budgetAmount: string | null;
  currency: string;
  travelStyle: TravelStyle | null;
  status: TripStatus;
  notes: string | null;
  countries: { code: string; name: string; flag: string }[];
  cityCount: number;
  placeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TripDetail extends TripSummary {
  destinations: TripCountry[];
}

export const addTripCountrySchema = z.object({
  countryCode: countryCodeSchema,
  arrivalDate: optionalDate,
  departureDate: optionalDate,
  plannedDays: optionalInt(1, 365),
  budgetAmount: optionalMoney,
  notes: optionalText(2000),
});
export type AddTripCountryInput = z.input<typeof addTripCountrySchema>;
export type AddTripCountryData = z.output<typeof addTripCountrySchema>;

export const updateTripCountrySchema = addTripCountrySchema.omit({ countryCode: true }).partial();
export type UpdateTripCountryInput = z.input<typeof updateTripCountrySchema>;
export type UpdateTripCountryData = z.output<typeof updateTripCountrySchema>;

const cityFields = {
  name: z.string().trim().min(1, 'Informe a cidade').max(120),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  providerRef: z.string().max(120).nullable().optional(),
  arrivalDate: optionalDate,
  departureDate: optionalDate,
  plannedNights: optionalInt(0, 365),
  budgetAmount: optionalMoney,
  notes: optionalText(2000),
};

export const addTripCitySchema = z
  .object(cityFields)
  .refine((v) => !v.arrivalDate || !v.departureDate || v.arrivalDate <= v.departureDate, {
    message: 'A saída precisa ser depois da chegada',
    path: ['departureDate'],
  });
export type AddTripCityInput = z.input<typeof addTripCitySchema>;
export type AddTripCityData = z.output<typeof addTripCitySchema>;

export const updateTripCitySchema = z
  .object(cityFields)
  .partial()
  .refine((v) => !v.arrivalDate || !v.departureDate || v.arrivalDate <= v.departureDate, {
    message: 'A saída precisa ser depois da chegada',
    path: ['departureDate'],
  });
export type UpdateTripCityInput = z.input<typeof updateTripCitySchema>;
export type UpdateTripCityData = z.output<typeof updateTripCitySchema>;
