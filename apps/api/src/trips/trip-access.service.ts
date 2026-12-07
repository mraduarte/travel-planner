import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import { notFound } from '../common/errors.js';
import { type TripRow, trips } from '../db/schema.js';
import type { Database } from '../db/types.js';

/**
 * Garante que a viagem pertence ao usuário. Toda rota aninhada em /trips/:tripId passa por aqui;
 * uma viagem de outra pessoa responde 404, sem revelar que existe.
 */
@Injectable()
export class TripAccessService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async getOwned(userId: string, tripId: string): Promise<TripRow> {
    const [trip] = await this.db
      .select()
      .from(trips)
      .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
      .limit(1);
    if (!trip) throw notFound('Viagem');
    return trip;
  }
}
