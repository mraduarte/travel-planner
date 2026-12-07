/** Porta de cotações: quanto 1 unidade de `base` vale em cada moeda. */
export interface ExchangeRateProvider {
  readonly name: string;
  latest(base: string): Promise<{ date: string; rates: Record<string, number> }>;
}

export const EXCHANGE_RATE_PROVIDERS = Symbol('EXCHANGE_RATE_PROVIDERS');
