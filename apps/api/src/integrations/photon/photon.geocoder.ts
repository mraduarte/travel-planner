import type { GeoResult, GeoSearchQueryData } from '@travel/contracts';
import { fetchJson } from '../http.js';
import type { GeocodingProvider } from '../ports/geocoding.port.js';
import { RateLimiter } from '../rate-limiter.js';

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_type?: 'N' | 'W' | 'R';
    osm_id?: number;
    name?: string;
    countrycode?: string;
    state?: string;
    country?: string;
    city?: string;
    street?: string;
    housenumber?: string;
    type?: string;
  };
}

const OSM_TYPES = { N: 'node', W: 'way', R: 'relation' } as const;
const CITY_TYPES = new Set(['city', 'town', 'village', 'locality', 'municipality', 'district']);

/** Geocodificador público do Photon (komoot), baseado no OpenStreetMap. Sem chave; uso razoável. */
export class PhotonGeocoder implements GeocodingProvider {
  readonly name = 'photon';

  constructor(
    private readonly baseUrl = 'https://photon.komoot.io',
    private readonly limiter = new RateLimiter(1000),
  ) {}

  async search(query: GeoSearchQueryData): Promise<GeoResult[]> {
    const params = new URLSearchParams({ q: query.q, limit: '10' });
    if (query.kind === 'city') {
      for (const layer of ['city', 'locality', 'district']) params.append('layer', layer);
    }
    const data = await this.limiter.schedule(() =>
      fetchJson<{ features?: PhotonFeature[] }>(this.name, `${this.baseUrl}/api?${params}`),
    );
    return (data.features ?? [])
      .map((feature) => toGeoResult(feature))
      .filter((result): result is GeoResult => result !== null)
      .filter((r) => !query.countryCode || r.countryCode === query.countryCode.toUpperCase())
      .slice(0, 8);
  }
}

function toGeoResult(feature: PhotonFeature): GeoResult | null {
  const p = feature.properties;
  if (!p.name || !p.osm_type || p.osm_id === undefined) return null;
  const [lng, lat] = feature.geometry.coordinates;
  const street = [p.street, p.housenumber].filter(Boolean).join(', ');
  const context = [
    street || undefined,
    p.city && p.city !== p.name ? p.city : undefined,
    p.state,
    p.country,
  ]
    .filter(Boolean)
    .join(', ');
  return {
    providerRef: `osm:${OSM_TYPES[p.osm_type]}/${p.osm_id}`,
    name: p.name,
    displayName: context ? `${p.name}, ${context}` : p.name,
    countryCode: p.countrycode?.toUpperCase() ?? null,
    kind: p.type && CITY_TYPES.has(p.type) ? 'city' : street ? 'address' : 'other',
    lat,
    lng,
  };
}
