import type {
  DefaultPlaceCategorySlug,
  PlaceSearchQueryData,
  PlaceSearchResult,
} from '@travel/contracts';
import { defaultPlaceCategories } from '@travel/contracts';
import { haversineMeters } from '../../common/geo.js';
import { fetchJson } from '../http.js';
import type { PlacesProvider } from '../ports/places.port.js';
import { RateLimiter } from '../rate-limiter.js';
import { classifyOsmTags, escapeOverpassRegex, OSM_FILTERS } from './osm-categories.js';

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const SLUGS = new Set<string>(defaultPlaceCategories.map((c) => c.slug));

/** Monta a consulta Overpass QL. Exportada para teste. */
export function buildOverpassQuery(query: PlaceSearchQueryData): string | null {
  const slug =
    query.category && SLUGS.has(query.category)
      ? (query.category as DefaultPlaceCategorySlug)
      : null;
  const filters = slug ? OSM_FILTERS[slug] : [...new Set(Object.values(OSM_FILTERS).flat())];
  if (filters.length === 0) return null;
  const nameFilter = query.q ? `["name"~"${escapeOverpassRegex(query.q)}",i]` : '["name"]';
  const around = `(around:${query.radius},${query.lat},${query.lng})`;
  const lines = filters.map((filter) => `  nwr${filter}${nameFilter}${around};`).join('\n');
  return `[out:json][timeout:20];\n(\n${lines}\n);\nout center tags 60;`;
}

/** Pontos de interesse do OpenStreetMap via Overpass API pública. */
export class OverpassPlacesProvider implements PlacesProvider {
  readonly name = 'overpass';

  constructor(
    private readonly endpoint = 'https://overpass-api.de/api/interpreter',
    private readonly limiter = new RateLimiter(1000),
  ) {}

  async searchNearby(query: PlaceSearchQueryData): Promise<PlaceSearchResult[]> {
    const ql = buildOverpassQuery(query);
    if (!ql) return [];
    const data = await this.limiter.schedule(() =>
      fetchJson<{ elements?: OverpassElement[] }>(
        this.name,
        this.endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: ql }).toString(),
        },
        25_000,
      ),
    );
    const origin = { lat: query.lat, lng: query.lng };
    const seen = new Set<string>();
    const results: PlaceSearchResult[] = [];
    for (const element of data.elements ?? []) {
      const result = toResult(element, origin);
      if (!result || seen.has(result.providerRef)) continue;
      seen.add(result.providerRef);
      results.push(result);
    }
    return results.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0)).slice(0, 40);
  }
}

function toResult(
  element: OverpassElement,
  origin: { lat: number; lng: number },
): PlaceSearchResult | null {
  const tags = element.tags ?? {};
  const name = tags['name:pt'] ?? tags.name;
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (!name || lat === undefined || lng === undefined) return null;
  const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(', ');
  const address = [street, tags['addr:city']].filter(Boolean).join(' - ') || null;
  return {
    providerRef: `osm:${element.type}/${element.id}`,
    name,
    categorySlug: classifyOsmTags(tags),
    address,
    lat,
    lng,
    website: tags.website ?? tags['contact:website'] ?? null,
    openingHours: tags.opening_hours ?? null,
    distanceMeters: haversineMeters(origin, { lat, lng }),
    source: 'openstreetmap',
  };
}
