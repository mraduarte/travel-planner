import type { RouteLeg, RouteQueryData } from '@travel/contracts';

/** Porta de roteamento: tempo e distância entre pontos consecutivos, numa chamada só. */
export interface RoutingProvider {
  readonly name: string;
  route(query: RouteQueryData): Promise<RouteLeg[]>;
}

export const ROUTING_PROVIDER = Symbol('ROUTING_PROVIDER');
