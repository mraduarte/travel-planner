import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  ErrorCodes,
  type GeoResult,
  type GeoSearchQueryData,
  type PlaceSearchQueryData,
  type PlaceSearchResult,
  type ProviderMeta,
  type RouteQueryData,
  type RouteResult,
  estimateLeg,
} from '@travel/contracts';
import { AppException } from '../common/app-exception.js';
import { ProviderCacheService } from './cache/provider-cache.service.js';
import { GEOCODING_PROVIDERS, type GeocodingProvider } from './ports/geocoding.port.js';
import { PLACES_PROVIDER, type PlacesProvider } from './ports/places.port.js';
import { ROUTING_PROVIDER, type RoutingProvider } from './ports/routing.port.js';

const GEOCODE_TTL = 90 * 24 * 60 * 60 * 1000;
const PLACES_TTL = 7 * 24 * 60 * 60 * 1000;
const ROUTE_TTL = 30 * 24 * 60 * 60 * 1000;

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
    @Inject(ROUTING_PROVIDER) private readonly routing: RoutingProvider,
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

  /**
   * Tempo e distância entre pontos consecutivos. Se o roteador estiver fora do ar,
   * devolve a estimativa por linha reta (marcada como `estimate`) em vez de falhar.
   */
  async route(query: RouteQueryData): Promise<RouteResult> {
    const key = {
      mode: query.mode,
      points: query.points.map((p) => [Number(p.lat.toFixed(5)), Number(p.lng.toFixed(5))]),
    };
    try {
      const cached = await this.cache.getOrFetch(this.routing.name, key, ROUTE_TTL, () =>
        this.routing.route(query),
      );
      return {
        legs: cached.value,
        source: 'osrm',
        mode: query.mode,
        fetchedAt: cached.fetchedAt.toISOString(),
      };
    } catch (error) {
      this.logger.warn(`Roteamento falhou, usando estimativa: ${(error as Error).message}`);
      return {
        legs: query.points.slice(1).map((b, i) => estimateLeg(query.points[i]!, b, query.mode)),
        source: 'estimate',
        mode: query.mode,
        fetchedAt: new Date().toISOString(),
      };
    }
  }
}
