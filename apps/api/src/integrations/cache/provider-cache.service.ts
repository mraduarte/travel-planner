import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import { providerCache } from '../../db/schema.js';
import type { Database } from '../../db/types.js';

export interface CachedValue<T> {
  value: T;
  fetchedAt: Date;
  cached: boolean;
  /** true quando o fornecedor falhou e a resposta veio de um cache já vencido. */
  stale: boolean;
}

/**
 * Cache de respostas de fornecedores no Postgres. Se o fornecedor cair, devolve a última
 * resposta conhecida (mesmo vencida) marcada como `stale`, em vez de quebrar a tela.
 */
@Injectable()
export class ProviderCacheService {
  private readonly logger = new Logger(ProviderCacheService.name);

  constructor(@InjectDrizzle() private readonly db: Database) {}

  static key(provider: string, input: unknown): string {
    const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 40);
    return `${provider}:${hash}`;
  }

  async getOrFetch<T>(
    provider: string,
    input: unknown,
    ttlMs: number,
    fetcher: () => Promise<T>,
  ): Promise<CachedValue<T>> {
    const key = ProviderCacheService.key(provider, input);
    const [hit] = await this.db
      .select()
      .from(providerCache)
      .where(eq(providerCache.key, key))
      .limit(1);
    if (hit && hit.expiresAt.getTime() > Date.now()) {
      return { value: hit.payload as T, fetchedAt: hit.fetchedAt, cached: true, stale: false };
    }
    try {
      const value = await fetcher();
      const fetchedAt = new Date();
      const expiresAt = new Date(fetchedAt.getTime() + ttlMs);
      await this.db
        .insert(providerCache)
        .values({ key, provider, payload: value as object, fetchedAt, expiresAt })
        .onConflictDoUpdate({
          target: providerCache.key,
          set: { payload: value as object, fetchedAt, expiresAt },
        });
      return { value, fetchedAt, cached: false, stale: false };
    } catch (error) {
      if (hit) {
        this.logger.warn(
          `${provider} indisponível; usando cache de ${hit.fetchedAt.toISOString()}`,
        );
        return { value: hit.payload as T, fetchedAt: hit.fetchedAt, cached: true, stale: true };
      }
      throw error;
    }
  }
}
