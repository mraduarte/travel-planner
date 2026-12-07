import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  type CreatePlaceCategoryData,
  defaultPlaceCategories,
  type PlaceCategory,
  type updatePlaceCategorySchema,
} from '@travel/contracts';
import { and, count, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { badRequest, conflict, notFound } from '../common/errors.js';
import { type PlaceCategoryRow, placeCategories, places } from '../db/schema.js';
import type { Database } from '../db/types.js';

const defaultOrder = new Map<string, number>(defaultPlaceCategories.map((c, i) => [c.slug, i]));

function toCategory(row: PlaceCategoryRow): PlaceCategory {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    color: row.color,
    icon: row.icon,
    isDefault: row.slug !== null,
  };
}

@Injectable()
export class CategoriesService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Lista as categorias do usuário, criando as padrão no primeiro acesso. */
  async list(userId: string): Promise<PlaceCategory[]> {
    await this.ensureDefaults(userId);
    const rows = await this.db
      .select()
      .from(placeCategories)
      .where(eq(placeCategories.userId, userId));
    return rows
      .sort((a, b) => {
        const ia = a.slug !== null ? (defaultOrder.get(a.slug) ?? 99) : 100;
        const ib = b.slug !== null ? (defaultOrder.get(b.slug) ?? 99) : 100;
        return ia - ib || a.name.localeCompare(b.name, 'pt-BR');
      })
      .map(toCategory);
  }

  async create(userId: string, input: CreatePlaceCategoryData): Promise<PlaceCategory> {
    const [row] = await this.db
      .insert(placeCategories)
      .values({ userId, name: input.name, color: input.color, icon: input.icon })
      .returning();
    return toCategory(row!);
  }

  async update(
    userId: string,
    id: string,
    input: z.output<typeof updatePlaceCategorySchema>,
  ): Promise<PlaceCategory> {
    await this.getOwned(userId, id);
    const values = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    const [row] = await this.db
      .update(placeCategories)
      .set(values)
      .where(eq(placeCategories.id, id))
      .returning();
    return toCategory(row!);
  }

  async remove(userId: string, id: string): Promise<void> {
    const category = await this.getOwned(userId, id);
    if (category.slug !== null)
      throw badRequest('Categorias padrão podem ser renomeadas, mas não excluídas');
    const [{ total }] = (await this.db
      .select({ total: count() })
      .from(places)
      .where(eq(places.categoryId, id))) as [{ total: number }];
    if (Number(total) > 0) {
      throw conflict(`Há ${total} lugar(es) nesta categoria. Mova-os para outra antes de excluir.`);
    }
    await this.db.delete(placeCategories).where(eq(placeCategories.id, id));
  }

  async getOwned(userId: string, id: string): Promise<PlaceCategoryRow> {
    const [row] = await this.db
      .select()
      .from(placeCategories)
      .where(and(eq(placeCategories.id, id), eq(placeCategories.userId, userId)))
      .limit(1);
    if (!row) throw notFound('Categoria');
    return row;
  }

  async idForSlug(userId: string, slug: string): Promise<string | undefined> {
    await this.ensureDefaults(userId);
    const [row] = await this.db
      .select({ id: placeCategories.id })
      .from(placeCategories)
      .where(and(eq(placeCategories.userId, userId), eq(placeCategories.slug, slug)))
      .limit(1);
    return row?.id;
  }

  private async ensureDefaults(userId: string): Promise<void> {
    await this.db
      .insert(placeCategories)
      .values(
        defaultPlaceCategories.map((c) => ({
          userId,
          slug: c.slug,
          name: c.name,
          color: c.color,
          icon: c.icon,
        })),
      )
      .onConflictDoNothing({ target: [placeCategories.userId, placeCategories.slug] });
  }
}
