import { fetchJson, ProviderError } from '../http.js';
import type { ExchangeRateProvider } from '../ports/exchange-rates.port.js';

interface FrankfurterResponse {
  base: string;
  date: string;
  rates: Record<string, number>;
}

/** Frankfurter: cotações de referência do Banco Central Europeu, ~30 moedas, sem chave. */
export class FrankfurterRates implements ExchangeRateProvider {
  readonly name = 'frankfurter';

  constructor(private readonly baseUrl = 'https://api.frankfurter.dev/v1') {}

  async latest(base: string) {
    const data = await fetchJson<FrankfurterResponse>(
      this.name,
      `${this.baseUrl}/latest?base=${encodeURIComponent(base)}`,
    );
    if (!data.rates || !data.date) throw new ProviderError(this.name, 'resposta sem cotações');
    return { date: data.date, rates: { ...data.rates, [data.base]: 1 } };
  }
}
