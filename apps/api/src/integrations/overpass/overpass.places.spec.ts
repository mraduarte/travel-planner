import { RateLimiter } from '../rate-limiter.js';
import { classifyOsmTags, escapeOverpassRegex } from './osm-categories.js';
import { buildOverpassQuery, OverpassPlacesProvider } from './overpass.places.js';

describe('consulta Overpass', () => {
  it('usa só os filtros da categoria pedida', () => {
    const ql = buildOverpassQuery({ lat: 41.9, lng: 12.49, radius: 1500, category: 'museum' })!;
    expect(ql).toContain('nwr["tourism"="museum"]["name"](around:1500,41.9,12.49);');
    expect(ql).not.toContain('amenity');
  });

  it('escapa o texto digitado antes de usar como regex', () => {
    expect(escapeOverpassRegex('Café "do" (Centro)')).toBe('Café \\"do\\" \\(Centro\\)');
    const ql = buildOverpassQuery({ lat: 0, lng: 0, radius: 500, q: 'a"];out;' })!;
    expect(ql).toContain('["name"~"a\\"\\];out;",i]');
  });

  it('não consulta categoria sem marcação no OSM', () => {
    expect(buildOverpassQuery({ lat: 0, lng: 0, radius: 500, category: 'free-tour' })).toBeNull();
  });
});

describe('classifyOsmTags', () => {
  it.each([
    [{ tourism: 'museum' }, 'museum'],
    [{ amenity: 'cafe' }, 'cafe'],
    [{ historic: 'castle' }, 'monument'],
    [{ shop: 'clothes', name: 'Fashion Outlet' }, 'outlet'],
    [{ leisure: 'park' }, 'park'],
    [{ craft: 'brewery' }, 'other'],
  ])('%o → %s', (tags, expected) => {
    expect(classifyOsmTags(tags)).toBe(expected);
  });
});

describe('OverpassPlacesProvider', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('normaliza elementos, prefere nome em português e ordena por distância', async () => {
    const elements = [
      {
        type: 'way',
        id: 2,
        center: { lat: 41.9009, lon: 12.4833 },
        tags: { name: 'Fontana di Trevi', 'name:pt': 'Fontana de Trevi', tourism: 'attraction' },
      },
      {
        type: 'node',
        id: 1,
        lat: 41.9029,
        lon: 12.4964,
        tags: {
          name: 'Caffè Centrale',
          amenity: 'cafe',
          opening_hours: 'Mo-Su 07:00-20:00',
          website: 'https://cafe.test',
        },
      },
      { type: 'node', id: 3, lat: 41.9, lon: 12.4 },
      {
        type: 'node',
        id: 1,
        lat: 41.9029,
        lon: 12.4964,
        tags: { name: 'Caffè Centrale', amenity: 'cafe' },
      },
    ];
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ elements }))));
    const results = await new OverpassPlacesProvider(
      'https://overpass.test',
      new RateLimiter(0),
    ).searchNearby({
      lat: 41.9028,
      lng: 12.4964,
      radius: 2000,
    });
    expect(results.map((r) => r.name)).toEqual(['Caffè Centrale', 'Fontana de Trevi']);
    expect(results[0]).toMatchObject({
      providerRef: 'osm:node/1',
      categorySlug: 'cafe',
      openingHours: 'Mo-Su 07:00-20:00',
      website: 'https://cafe.test',
      source: 'openstreetmap',
    });
    expect(results[1]!.distanceMeters).toBeGreaterThan(1000);
  });
});
