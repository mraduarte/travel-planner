import { z } from 'zod';

/** Data de calendário sem fuso (AAAA-MM-DD). */
export const isoDateSchema = z.iso.date('Use o formato AAAA-MM-DD');

/** Data opcional vinda de formulário: vazio vira null. */
export const optionalDate = z
  .union([z.literal('').transform(() => null), isoDateSchema])
  .nullable()
  .optional();

export const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Moeda deve ter 3 letras (ISO 4217)');

export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'País deve ter 2 letras (ISO 3166)');

/** Valores monetários trafegam como string decimal para não perder precisão. */
export const moneyAmountSchema = z
  .union([z.string(), z.number()])
  .transform((value) => String(value).trim().replace(',', '.'))
  .refine((value) => /^\d{1,10}(\.\d{1,2})?$/.test(value), 'Informe um valor válido, ex.: 1500.00');

/** Valor opcional vindo de formulário: vazio vira null. */
export const optionalMoney = z
  .union([z.literal('').transform(() => null), moneyAmountSchema])
  .nullable()
  .optional();

/** Inteiro opcional vindo de formulário: vazio ou NaN (input numérico vazio) vira null. */
export const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (value) => (value === '' || (typeof value === 'number' && Number.isNaN(value)) ? null : value),
    z.coerce.number().int().min(min).max(max).nullable().optional(),
  );

/** Origem de qualquer preço exibido no app. */
export const priceSourceSchema = z.enum(['API_QUOTE', 'ESTIMATE', 'MANUAL', 'CONFIRMED']);
export type PriceSource = z.infer<typeof priceSourceSchema>;

/** Como a origem de um preço aparece na tela. */
export const priceSourceLabels: Record<PriceSource, string> = {
  API_QUOTE: 'Cotação de API',
  ESTIMATE: 'Estimativa',
  MANUAL: 'Informado por você',
  CONFIRMED: 'Confirmado (reservado/pago)',
};

export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const idParamSchema = z.uuid('Identificador inválido');

/** Texto opcional: string vazia vira null para facilitar formulários. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

export const reorderSchema = z.object({
  /** Ids na nova ordem completa. */
  ids: z.array(z.uuid()).min(1),
});
export type ReorderInput = z.infer<typeof reorderSchema>;
