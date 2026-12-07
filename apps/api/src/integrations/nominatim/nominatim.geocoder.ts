import type { GeoResult, GeoSearchQueryData } from '@travel/contracts';
import { fetchJson } from '../http.js';
import type { GeocodingProvider } from '../ports/geocoding.port.js';
import { RateLimiter } from '../rate-limiter.js';

interface NominatimItem {
  osm_type?: 'node' | 'way' | 'relation';
  osm_id?: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  addresstype?: string;
  address?: { country_code?: string };
}

const CITY_TYPES = new Set(['city', 'town', 'village', 'municipality', 'hamlet', 'suburb']);

/**
 * Nominatim público da OSMF: no máximo 1 requisição por segundo somando todos os usuários,
 * User-Agent próprio e atribuição. Usado como reserva do Photon.
 */
export class NominatimGeocoder implements GeocodingProvider {
  readonly name = 'nominatim';

  constructor(
    private readonly baseUrl = 'https://nominatim.openstreetmap.org',
    private readonly limiter = new RateLimiter(1100),
  ) {}

  async search(query: GeoSearchQueryData): Promise<GeoResult[]> {
    const params = new URLSearchParams({
      q: query.q,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '8',
      'accept-language': 'pt-BR',
    });
    if (query.countryCode) params.set('countrycodes', query.countryCode.toLowerCase());
    if (query.kind === 'city') params.set('featureType', 'settlement');
    const items = await this.limiter.schedule(() =>
      fetchJson<NominatimItem[]>(this.name, `${this.baseUrl}/search?${params}`),
    );
    return items
      .filter((item) => item.osm_type && item.osm_id !== undefined)
      .map((item) => ({
        providerRef: `osm:${item.osm_type}/${item.osm_id}`,
        name: item.name || item.display_name.split(',')[0]!.trim(),
        displayName: item.display_name,
        countryCode: item.address?.country_code?.toUpperCase() ?? null,
        kind:
          item.addresstype && CITY_TYPES.has(item.addresstype)
            ? ('city' as const)
            : ('other' as const),
        lat: Number(item.lat),
        lng: Number(item.lon),
      }));
  }
}
