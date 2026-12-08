import { z } from 'zod';
import {
  currencyCodeSchema,
  optionalDate,
  optionalInt,
  optionalMoney,
  optionalText,
  priceSourceSchema,
} from './common.js';

export const activityStatusSchema = z.enum([
  'WANT_TO_VISIT',
  'NEEDS_PLANNING',
  'PLANNED',
  'BOOKED',
  'VISITED',
  'CANCELLED',
]);
export type ActivityStatus = z.infer<typeof activityStatusSchema>;

export const activityStatusLabels: Record<ActivityStatus, string> = {
  WANT_TO_VISIT: 'Quero visitar',
  NEEDS_PLANNING: 'Pendente de planejamento',
  PLANNED: 'Planejado',
  BOOKED: 'Reservado',
  VISITED: 'Visitado',
  CANCELLED: 'Cancelado',
};

/** Horário local da cidade, HH:mm. Vazio vira null. */
export const optionalTime = z
  .union([
    z.literal('').transform(() => null),
    z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use o formato HH:mm'),
  ])
  .nullable()
  .optional();

const optionalUrl = z
  .union([z.literal(''), z.url('Link inválido')])
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

const activityFields = {
  name: z.string().trim().min(1, 'Informe o nome da atividade').max(200),
  placeId: z.uuid().nullable().optional(),
  cityId: z.uuid().nullable().optional(),
  categoryId: z.uuid().nullable().optional(),
  /** Índice do dia na viagem (0 = primeiro dia). null = sem data definida. */
  dayIndex: z.number().int().min(0).max(365).nullable().optional(),
  address: optionalText(400),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  startTime: optionalTime,
  endTime: optionalTime,
  durationMinutes: optionalInt(0, 24 * 60),
  price: optionalMoney,
  currency: currencyCodeSchema.nullable().optional(),
  priceSource: priceSourceSchema.nullable().optional(),
  officialUrl: optionalUrl,
  photoUrl: optionalUrl,
  requiresBooking: z.boolean().optional(),
  status: activityStatusSchema.optional(),
  notes: optionalText(4000),
};

const timeOrder = (v: { startTime?: string | null; endTime?: string | null }) =>
  !v.startTime || !v.endTime || v.startTime < v.endTime;
const timeOrderError = { message: 'O término precisa ser depois do início', path: ['endTime'] };

/** Com placeId, campos vazios são preenchidos a partir do lugar salvo; o nome também. */
export const createActivitySchema = z
  .object({ ...activityFields, name: activityFields.name.optional() })
  .refine((v) => Boolean(v.name) || Boolean(v.placeId), {
    message: 'Informe o nome da atividade',
    path: ['name'],
  })
  .refine(timeOrder, timeOrderError);
export type CreateActivityInput = z.input<typeof createActivitySchema>;
export type CreateActivityData = z.output<typeof createActivitySchema>;

export const updateActivitySchema = z
  .object(activityFields)
  .partial()
  .refine(timeOrder, timeOrderError);
export type UpdateActivityInput = z.input<typeof updateActivitySchema>;
export type UpdateActivityData = z.output<typeof updateActivitySchema>;

/** Define a ordem completa de um dia (ou do grupo "sem data"). Atividades vindas de outro dia mudam de dia. */
export const moveActivitiesSchema = z.object({
  dayIndex: z.number().int().min(0).max(365).nullable(),
  ids: z.array(z.uuid()),
});
export type MoveActivitiesInput = z.infer<typeof moveActivitiesSchema>;

export interface Activity {
  id: string;
  tripId: string;
  placeId: string | null;
  cityId: string | null;
  categoryId: string | null;
  dayIndex: number | null;
  position: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  price: string | null;
  currency: string | null;
  priceSource: z.infer<typeof priceSourceSchema> | null;
  officialUrl: string | null;
  photoUrl: string | null;
  requiresBooking: boolean;
  status: ActivityStatus;
  notes: string | null;
  /** Já pago: existe uma despesa lançada para esta atividade. */
  paid: boolean;
  paidExpenseId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Aplica um plano do montador: ordem final de cada dia e horários sugeridos. */
export const applyPlanSchema = z.object({
  days: z
    .array(z.object({ dayIndex: z.number().int().min(0).max(365), ids: z.array(z.uuid()) }))
    .max(366),
  times: z
    .array(z.object({ id: z.uuid(), startTime: optionalTime, endTime: optionalTime }))
    .max(2000)
    .default([]),
});
export type ApplyPlanInput = z.input<typeof applyPlanSchema>;
export type ApplyPlanData = z.output<typeof applyPlanSchema>;

/** Marca a atividade como paga, lançando a despesa (preço por pessoa × viajantes). */
export const payActivitySchema = z.object({
  date: optionalDate,
  /** Quanto foi cobrado na moeda da viagem, se for diferente da cotação. */
  amountInTripCurrency: optionalMoney,
});
export type PayActivityInput = z.input<typeof payActivitySchema>;
export type PayActivityData = z.output<typeof payActivitySchema>;

/** Rota a pé ou de carro entre os pontos de um dia, numa chamada só. */
export const routeQuerySchema = z.object({
  mode: z.enum(['foot', 'car']).default('foot'),
  points: z
    .array(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }))
    .min(2, 'Informe pelo menos 2 pontos')
    .max(25, 'No máximo 25 pontos por rota'),
});
export type RouteQuery = z.input<typeof routeQuerySchema>;
export type RouteQueryData = z.output<typeof routeQuerySchema>;

export interface RouteLeg {
  meters: number;
  minutes: number;
}

export interface RouteResult {
  legs: RouteLeg[];
  /** 'osrm' = percurso calculado por roteador; 'estimate' = linha reta com fator de correção. */
  source: 'osrm' | 'estimate';
  mode: 'foot' | 'car';
  fetchedAt: string;
}
