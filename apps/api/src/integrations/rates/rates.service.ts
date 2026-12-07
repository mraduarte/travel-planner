import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ErrorCodes, type ExchangeRates } from '@travel/contracts';
import { AppException } from '../../common/app-exception.js';
import { ProviderCacheService } from '../cache/provider-cache.service.js';
import {
  EXCHANGE_RATE_PROVIDERS,
  type ExchangeRateProvider,
} from '../ports/exchange-rates.port.js';

const RATES_TTL = 12 * 60 * 60 * 1000;

/** Conversor para uma moeda de destino, com o registro das cotações usadas. */
export interface Converter {
  target: string;
  /** null quando não há cotação para a moeda de origem. */
  convert(amount: number, from: string): number | null;
  rate(from: string): number | null;
  /** Cotações efetivamente consultadas (para mostrar origem e data na tela). */
  used(): { currency: string; rate: number; date: string; source: string; stale: boolean }[];
  info: Pick<ExchangeRates, 'date' | 'source' | 'stale'> | null;
}

/** Cotações com cache: tenta cada fornecedor em ordem e, se todos caírem, usa a última conhecida. */
@Injectable()
export class RatesService {
  private readonly logger = new Logger(RatesService.name);

  constructor(
    @Inject(EXCHANGE_RATE_PROVIDERS) private readonly providers: ExchangeRateProvider[],
    private readonly cache: ProviderCacheService,
  ) {}

  async latest(base: string): Promise<ExchangeRates> {
    try {
      const cached = await this.cache.getOrFetch('rates', { base }, RATES_TTL, async () => {
        for (const provider of this.providers) {
          try {
            const result = await provider.latest(base);
            return { ...result, source: provider.name };
          } catch (error) {
            this.logger.warn(`Câmbio ${provider.name} falhou: ${(error as Error).message}`);
          }
        }
        throw new Error('todos os fornecedores de câmbio falharam');
      });
      return {
        base,
        date: cached.value.date,
        rates: cached.value.rates,
        source: cached.value.source,
        fetchedAt: cached.fetchedAt.toISOString(),
        stale: cached.stale,
      };
    } catch {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCodes.PROVIDER_UNAVAILABLE,
        'A cotação está indisponível agora. Você pode informar o valor convertido manualmente.',
      );
    }
  }

  /** Igual a `latest`, mas devolve null em vez de erro: quem chama segue sem converter. */
  async tryLatest(base: string): Promise<ExchangeRates | null> {
    try {
      return await this.latest(base);
    } catch {
      return null;
    }
  }

  /**
   * Conversor para `target`. Usa as cotações com base na moeda de destino:
   * valor_em_destino = valor / taxa[origem].
   */
  async converterTo(target: string): Promise<Converter> {
    const data = await this.tryLatest(target);
    const used = new Map<string, number>();
    const rate = (from: string) => {
      if (from === target) return 1;
      const r = data?.rates[from];
      if (!r) return null;
      used.set(from, 1 / r);
      return 1 / r;
    };
    return {
      target,
      rate,
      convert: (amount, from) => {
        const r = rate(from);
        return r === null ? null : amount * r;
      },
      used: () =>
        [...used.entries()].map(([currency, r]) => ({
          currency,
          rate: r,
          date: data!.date,
          source: data!.source,
          stale: data!.stale,
        })),
      info: data ? { date: data.date, source: data.source, stale: data.stale } : null,
    };
  }
}
