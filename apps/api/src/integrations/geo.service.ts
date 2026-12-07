import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  ErrorCodes,
  type GeoResult,
  type GeoSearchQueryData,
  type PlaceSearchQueryData,
  type PlaceSearchResult,
  type ProviderMeta,
} from '@travel/contracts';
import { AppException } from '../common/app-exception.js';
import { ProviderCacheService } from './cache/provider-cache.service.js';
import { GEOCODING_PROVIDERS, type GeocodingProvider } from './ports/geocoding.port.js';
import { PLACES_PROVIDER, type PlacesProvider } from './ports/places.port.js';

const GEOCODE_TTL = 90 * 24 * 60 * 60 * 1000;
const PLACES_TTL = 7 * 24 * 60 * 60 * 1000;

export interface WithMeta<T> {
  results: T;
  meta: ProviderMeta & { stale: boolean };
}

function unavailable(what: string) {
  return new AppException(
    HttpStatus.SERVICE_UNAVAILABLE,
    ErrorCodes.PROVIDER_UNAVAILABLE,
    `A busca de ${what} está indisponível agora. Você pode cadastrar manualmente e tentar a busca mais tarde.`,
  );
}

/** Orquestra os fornecedores de mapa: cache primeiro, depois cada adaptador em ordem. */
@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);

  constructor(
    @Inject(GEOCODING_PROVIDERS) private readonly geocoders: GeocodingProvider[],
    @Inject(PLACES_PROVIDER) private readonly places: PlacesProvider,
    private readonly cache: ProviderCacheService,
  ) {}

  async geocode(query: GeoSearchQueryData): Promise<WithMeta<GeoResult[]>> {
    const normalized = { ...query, q: query.q.toLowerCase() };
    let lastSource = 'openstreetmap';
    try {
      const cached = await this.cache.getOrFetch('geocode', normalized, GEOCODE_TTL, async () => {
        for (const provider of this.geocoders) {
          try {
            const results = await provider.search(query);
            lastSource = provider.name;
            return results;
          } catch (error) {
            this.logger.warn(`Geocodificador ${provider.name} falhou: ${(error as Error).message}`);
          }
        }
        throw unavailable('cidades e endereços');
      });
      return {
        results: cached.value,
        meta: {
          source: lastSource,
          fetchedAt: cached.fetchedAt.toISOString(),
          cached: cached.cached,
          stale: cached.stale,
        },
      };
    } catch (error) {
      if (error instanceof AppException) throw error;
      throw unavailable('cidades e endereços');
    }
  }

  async searchPlaces(query: PlaceSearchQueryData): Promise<WithMeta<PlaceSearchResult[]>> {
    const key = {
      ...query,
      q: query.q?.toLowerCase(),
      // Arredonda a coordenada (~100 m) para que buscas vizinhas reaproveitem o cache.
      lat: Number(query.lat.toFixed(3)),
      lng: Number(query.lng.toFixed(3)),
    };
    try {
      const cached = await this.cache.getOrFetch(this.places.name, key, PLACES_TTL, () =>
        this.places.searchNearby({ ...query, lat: key.lat, lng: key.lng }),
      );
      return {
        results: cached.value,
        meta: {
          source: this.places.name,
          fetchedAt: cached.fetchedAt.toISOString(),
          cached: cached.cached,
          stale: cached.stale,
        },
      };
    } catch (error) {
      this.logger.warn(`Busca de lugares falhou: ${(error as Error).message}`);
      throw unavailable('lugares');
    }
  }
}
