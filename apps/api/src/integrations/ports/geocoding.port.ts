import type { GeoResult, GeoSearchQueryData } from '@travel/contracts';

/** Porta de geocodificação: busca cidades e endereços. Trocar de fornecedor = trocar o adaptador. */
export interface GeocodingProvider {
  readonly name: string;
  search(query: GeoSearchQueryData): Promise<GeoResult[]>;
}

export const GEOCODING_PROVIDERS = Symbol('GEOCODING_PROVIDERS');
