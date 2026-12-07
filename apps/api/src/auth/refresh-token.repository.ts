import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, isNull } from 'drizzle-orm';
import { type RefreshTokenRow, refreshTokens } from '../db/schema.js';
import type { Database } from '../db/types.js';

export interface NewRefreshToken {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
}

@Injectable()
export class RefreshTokenRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async insert(data: NewRefreshToken): Promise<RefreshTokenRow> {
    const [row] = await this.db.insert(refreshTokens).values(data).returning();
    return row!;
  }

  async findByHash(tokenHash: string): Promise<RefreshTokenRow | undefined> {
    const [row] = await this.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);
    return row;
  }

  /**
   * Gira o token: revoga o atual e cria o sucessor na mesma família.
   * O UPDATE condicional (revoked_at IS NULL) garante que duas requisições
   * concorrentes com o mesmo token não gerem dois sucessores.
   */
  async rotate(current: RefreshTokenRow, next: NewRefreshToken): Promise<RefreshTokenRow | null> {
    return this.db.transaction(async (tx) => {
      const [revoked] = await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.id, current.id), isNull(refreshTokens.revokedAt)))
        .returning({ id: refreshTokens.id });
      if (!revoked) return null;
      const [created] = await tx.insert(refreshTokens).values(next).returning();
      await tx
        .update(refreshTokens)
        .set({ replacedById: created!.id })
        .where(eq(refreshTokens.id, current.id));
      return created!;
    });
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  }
}
