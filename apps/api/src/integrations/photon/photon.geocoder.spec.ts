import { RateLimiter } from '../rate-limiter.js';
import { PhotonGeocoder } from './photon.geocoder.js';

const fixture = {
  features: [
    {
      geometry: { coordinates: [12.4964, 41.9028] },
      properties: {
        osm_type: 'R',
        osm_id: 41485,
        name: 'Roma',
        countrycode: 'IT',
        state: 'Lazio',
        country: 'Itália',
        type: 'city',
      },
    },
    {
      geometry: { coordinates: [-73.9, 40.7] },
      properties: {
        osm_type: 'N',
        osm_id: 1,
        name: 'Rome',
        countrycode: 'US',
        state: 'New York',
        country: 'EUA',
        type: 'city',
      },
    },
    { geometry: { coordinates: [0, 0] }, properties: { name: 'Sem id' } },
  ],
};

const noWait = new RateLimiter(0);

describe('PhotonGeocoder', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('converte features em resultados e filtra pelo país pedido', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(fixture)));
    vi.stubGlobal('fetch', fetchMock);
    const results = await new PhotonGeocoder('https://photon.test', noWait).search({
      q: 'roma',
      countryCode: 'IT',
      kind: 'city',
    });
    expect(results).toEqual([
      {
        providerRef: 'osm:relation/41485',
        name: 'Roma',
        displayName: 'Roma, Lazio, Itália',
        countryCode: 'IT',
        kind: 'city',
        lat: 41.9028,
        lng: 12.4964,
      },
    ]);
    const url = new URL(fetchMock.mock.calls[0]![0] as string);
    expect(url.searchParams.getAll('layer')).toContain('city');
    expect((fetchMock.mock.calls[0]![1] as RequestInit).headers).toMatchObject({
      'User-Agent': expect.stringContaining('TravelPlanner'),
    });
  });

  it('propaga erro HTTP como ProviderError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x', { status: 503 })));
    await expect(
      new PhotonGeocoder('https://photon.test', noWait).search({ q: 'roma', kind: 'city' }),
    ).rejects.toThrow('photon: HTTP 503');
  });
});
