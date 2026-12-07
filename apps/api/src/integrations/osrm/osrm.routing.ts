import type { RouteLeg, RouteQueryData } from '@travel/contracts';
import { fetchJson, ProviderError } from '../http.js';
import type { RoutingProvider } from '../ports/routing.port.js';
import { RateLimiter } from '../rate-limiter.js';

interface OsrmResponse {
  code: string;
  routes?: { legs: { distance: number; duration: number }[] }[];
}

/**
 * Servidores OSRM públicos da FOSSGIS (routing.openstreetmap.de), com perfis a pé e de carro.
 * Uso leve e com cache, conforme a política de uso deles.
 */
export class OsrmRoutingProvider implements RoutingProvider {
  readonly name = 'osrm';
  private readonly limiter = new RateLimiter(1000);

  constructor(private readonly baseUrl = 'https://routing.openstreetmap.de') {}

  /** Exportada para teste. */
  buildUrl(query: RouteQueryData): string {
    const profile = query.mode === 'foot' ? 'routed-foot' : 'routed-car';
    const coords = query.points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
    return `${this.baseUrl}/${profile}/route/v1/driving/${coords}?overview=false&steps=false`;
  }

  async route(query: RouteQueryData): Promise<RouteLeg[]> {
    const data = await this.limiter.schedule(() =>
      fetchJson<OsrmResponse>(this.name, this.buildUrl(query)),
    );
    const legs = data.routes?.[0]?.legs;
    if (data.code !== 'Ok' || !legs || legs.length !== query.points.length - 1) {
      throw new ProviderError(this.name, `rota indisponível (${data.code})`);
    }
    return legs.map((leg) => ({
      meters: Math.round(leg.distance),
      minutes: Math.max(1, Math.round(leg.duration / 60)),
    }));
  }
}
