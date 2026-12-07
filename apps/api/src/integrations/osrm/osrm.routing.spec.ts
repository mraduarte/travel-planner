import { afterEach, describe, expect, it, vi } from 'vitest';
import { OsrmRoutingProvider } from './osrm.routing.js';

const query = {
  mode: 'foot' as const,
  points: [
    { lat: 41.8902, lng: 12.4922 },
    { lat: 41.9009, lng: 12.4833 },
  ],
};

describe('OsrmRoutingProvider', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('monta a URL com lng,lat e o perfil a pé', () => {
    const url = new OsrmRoutingProvider('https://x').buildUrl(query);
    expect(url).toBe(
      'https://x/routed-foot/route/v1/driving/12.492200,41.890200;12.483300,41.900900?overview=false&steps=false',
    );
  });

  it('converte as pernas em metros e minutos', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: 'Ok',
            routes: [{ legs: [{ distance: 1712.4, duration: 1290 }] }],
          }),
        ),
      ),
    );
    await expect(new OsrmRoutingProvider().route(query)).resolves.toEqual([
      { meters: 1712, minutes: 22 },
    ]);
  });

  it('falha quando o roteador não acha caminho', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 'NoRoute' }))),
    );
    await expect(new OsrmRoutingProvider().route(query)).rejects.toThrow('rota indisponível');
  });
});
