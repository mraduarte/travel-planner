import type { PlaceSearchQueryData, PlaceSearchResult } from '@travel/contracts';

/** Porta de pontos de interesse próximos de uma coordenada. */
export interface PlacesProvider {
  readonly name: string;
  searchNearby(query: PlaceSearchQueryData): Promise<PlaceSearchResult[]>;
}

export const PLACES_PROVIDER = Symbol('PLACES_PROVIDER');
