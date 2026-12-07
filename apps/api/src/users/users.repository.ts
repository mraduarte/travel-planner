import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { User } from '@travel/contracts';
import { eq } from 'drizzle-orm';
import { type NewUserRow, type UserRow, users } from '../db/schema.js';
import type { Database } from '../db/types.js';

export function toPublicUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    defaultCurrency: row.defaultCurrency,
    locale: row.locale,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class UsersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findByEmail(email: string): Promise<UserRow | undefined> {
    const [row] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    return row;
  }

  async findById(id: string): Promise<UserRow | undefined> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row;
  }

  /** Retorna undefined se o e-mail já existir (violação de unicidade). */
  async create(data: NewUserRow): Promise<UserRow | undefined> {
    const [row] = await this.db
      .insert(users)
      .values(data)
      .onConflictDoNothing({ target: users.email })
      .returning();
    return row;
  }
}
