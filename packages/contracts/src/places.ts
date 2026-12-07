import { z } from 'zod';
import {
  currencyCodeSchema,
  optionalInt,
  optionalMoney,
  optionalText,
  priceSourceSchema,
} from './common.js';

/** Categorias padrão criadas para todo usuário; ele pode criar outras. */
export const defaultPlaceCategories = [
  { slug: 'attraction', name: 'Pontos turísticos', color: '#1D5A57', icon: 'landmark' },
  { slug: 'museum', name: 'Museus', color: '#6B4E9B', icon: 'library' },
  { slug: 'monument', name: 'Monumentos', color: '#8A5A2B', icon: 'castle' },
  { slug: 'restaurant', name: 'Restaurantes', color: '#B4382A', icon: 'utensils' },
  { slug: 'cafe', name: 'Cafeterias', color: '#9A6A0C', icon: 'coffee' },
  { slug: 'bar', name: 'Bares', color: '#A8326E', icon: 'wine' },
  { slug: 'shop', name: 'Lojas', color: '#2F6FB0', icon: 'shopping-bag' },
  { slug: 'outlet', name: 'Outlets', color: '#3D7EA6', icon: 'tag' },
  { slug: 'mall', name: 'Shoppings', color: '#4A6FA5', icon: 'store' },
  { slug: 'market', name: 'Mercados', color: '#5E8C31', icon: 'shopping-basket' },
  { slug: 'park', name: 'Parques', color: '#2E7D4F', icon: 'trees' },
  { slug: 'beach', name: 'Praias', color: '#C98A1B', icon: 'umbrella' },
  { slug: 'experience', name: 'Experiências', color: '#C0562F', icon: 'sparkles' },
  { slug: 'free-tour', name: 'Passeios gratuitos', color: '#3B8C88', icon: 'footprints' },
  { slug: 'other', name: 'Outros', color: '#5B6B6C', icon: 'map-pin' },
] as const;

export type DefaultPlaceCategorySlug = (typeof defaultPlaceCategories)[number]['slug'];

export interface PlaceCategory {
  id: string;
  slug: string | null;
  name: string;
  color: string;
  icon: string;
  isDefault: boolean;
}

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use uma cor no formato #RRGGBB');

export const createPlaceCategorySchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(60),
  color: hexColor,
  icon: z.string().trim().min(1).max(40).default('map-pin'),
});
export type CreatePlaceCategoryInput = z.input<typeof createPlaceCategorySchema>;
export type CreatePlaceCategoryData = z.output<typeof createPlaceCategorySchema>;
export const updatePlaceCategorySchema = createPlaceCategorySchema.partial();

const placeFields = {
  cityId: z.uuid().nullable().optional(),
  categoryId: z.uuid('Escolha uma categoria'),
  name: z.string().trim().min(1, 'Informe o nome do lugar').max(200),
  description: optionalText(4000),
  address: optionalText(400),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  providerRef: z.string().max(120).nullable().optional(),
  website: z
    .union([z.literal(''), z.url('Link inválido')])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  bookingUrl: z
    .union([z.literal(''), z.url('Link inválido')])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  photoUrl: z
    .union([z.literal(''), z.url('Link inválido')])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  openingHours: optionalText(400),
  rating: z.coerce.number().min(0).max(5).nullable().optional(),
  priceLevel: optionalInt(1, 4),
  entryPrice: optionalMoney,
  entryCurrency: currencyCodeSchema.nullable().optional(),
  entryPriceSource: priceSourceSchema.nullable().optional(),
  visitMinutes: optionalInt(0, 24 * 60),
  isFavorite: z.boolean().optional(),
  notes: optionalText(4000),
};

export const createPlaceSchema = z.object(placeFields);
export type CreatePlaceInput = z.input<typeof createPlaceSchema>;
export type CreatePlaceData = z.output<typeof createPlaceSchema>;
export const updatePlaceSchema = z.object(placeFields).partial();
export type UpdatePlaceInput = z.input<typeof updatePlaceSchema>;
export type UpdatePlaceData = z.output<typeof updatePlaceSchema>;

export interface Place {
  id: string;
  tripId: string;
  cityId: string | null;
  categoryId: string;
  name: string;
  description: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  providerRef: string | null;
  website: string | null;
  bookingUrl: string | null;
  photoUrl: string | null;
  openingHours: string | null;
  rating: number | null;
  priceLevel: number | null;
  entryPrice: string | null;
  entryCurrency: string | null;
  entryPriceSource: z.infer<typeof priceSourceSchema> | null;
  visitMinutes: number | null;
  isFavorite: boolean;
  notes: string | null;
  listIds: string[];
  /** Dias do roteiro em que o lugar já entrou (vazio = ainda só na wishlist). */
  scheduledDays: number[];
  /** Distância em metros até a hospedagem/centro da cidade, quando há coordenadas. */
  distanceFromCityMeters: number | null;
  createdAt: string;
  updatedAt: string;
}

export const listPlacesQuerySchema = z.object({
  cityId: z.uuid().optional(),
  categoryId: z.uuid().optional(),
  listId: z.uuid().optional(),
  favorite: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  /** false = só os que ainda não entraram em nenhum dia do roteiro. */
  scheduled: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  q: z.string().trim().max(100).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxPriceLevel: z.coerce.number().int().min(1).max(4).optional(),
  sort: z.enum(['recent', 'name', 'rating', 'distance']).default('recent'),
});
export type ListPlacesQuery = z.input<typeof listPlacesQuerySchema>;
export type ListPlacesQueryData = z.output<typeof listPlacesQuerySchema>;

export interface PlaceList {
  id: string;
  tripId: string;
  name: string;
  color: string;
  placeCount: number;
}

export const createPlaceListSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da lista').max(80),
  color: hexColor.default('#1D5A57'),
});
export type CreatePlaceListInput = z.input<typeof createPlaceListSchema>;
export type CreatePlaceListData = z.output<typeof createPlaceListSchema>;
export const updatePlaceListSchema = createPlaceListSchema.partial();

/** Resultado de busca externa (OpenStreetMap). Nunca traz preço nem avaliação. */
export interface PlaceSearchResult {
  providerRef: string;
  name: string;
  categorySlug: DefaultPlaceCategorySlug;
  address: string | null;
  lat: number;
  lng: number;
  website: string | null;
  openingHours: string | null;
  distanceMeters: number | null;
  source: 'openstreetmap';
}

export const placeSearchQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  category: z.string().max(40).optional(),
  q: z.string().trim().max(100).optional(),
  radius: z.coerce.number().int().min(100).max(20_000).default(2_000),
});
export type PlaceSearchQuery = z.input<typeof placeSearchQuerySchema>;
export type PlaceSearchQueryData = z.output<typeof placeSearchQuerySchema>;

/** Resultado de geocodificação (cidades e endereços). */
export interface GeoResult {
  providerRef: string;
  name: string;
  displayName: string;
  countryCode: string | null;
  kind: 'city' | 'address' | 'other';
  lat: number;
  lng: number;
}

export const geoSearchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Digite pelo menos 2 letras').max(120),
  countryCode: z.string().length(2).optional(),
  kind: z.enum(['city', 'any']).default('city'),
});
export type GeoSearchQuery = z.input<typeof geoSearchQuerySchema>;
export type GeoSearchQueryData = z.output<typeof geoSearchQuerySchema>;

export interface ProviderMeta {
  source: string;
  fetchedAt: string;
  cached: boolean;
}
