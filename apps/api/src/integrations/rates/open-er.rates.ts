import { fetchJson, ProviderError } from '../http.js';
import type { ExchangeRateProvider } from '../ports/exchange-rates.port.js';

interface OpenErResponse {
  result: string;
  base_code: string;
  time_last_update_unix: number;
  rates: Record<string, number>;
}

/** ExchangeRate-API, endpoint aberto (sem chave), ~160 moedas, atualizado uma vez por dia. */
export class OpenErRates implements ExchangeRateProvider {
  readonly name = 'exchangerate-api';

  constructor(private readonly baseUrl = 'https://open.er-api.com/v6') {}

  async latest(base: string) {
    const data = await fetchJson<OpenErResponse>(
      this.name,
      `${this.baseUrl}/latest/${encodeURIComponent(base)}`,
    );
    if (data.result !== 'success' || !data.rates) {
      throw new ProviderError(this.name, `cotação indisponível (${data.result})`);
    }
    const date = new Date(data.time_last_update_unix * 1000).toISOString().slice(0, 10);
    return { date, rates: data.rates };
  }
}
