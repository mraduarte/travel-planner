import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { CreatePlaceListData, PlaceList, updatePlaceListSchema } from '@travel/contracts';
import { and, asc, count, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { notFound } from '../common/errors.js';
import { placeListItems, placeLists } from '../db/schema.js';
import type { Database } from '../db/types.js';
import { TripAccessService } from '../trips/trip-access.service.js';
import { PlacesService } from './places.service.js';

@Injectable()
export class ListsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly access: TripAccessService,
    private readonly placesService: PlacesService,
  ) {}

  async list(userId: string, tripId: string): Promise<PlaceList[]> {
    await this.access.getOwned(userId, tripId);
    const rows = await this.db
      .select({
        id: placeLists.id,
        tripId: placeLists.tripId,
        name: placeLists.name,
        color: placeLists.color,
        placeCount: count(placeListItems.placeId),
      })
      .from(placeLists)
      .leftJoin(placeListItems, eq(placeListItems.listId, placeLists.id))
      .where(eq(placeLists.tripId, tripId))
      .groupBy(placeLists.id)
      .orderBy(asc(placeLists.createdAt));
    return rows.map((r) => ({ ...r, placeCount: Number(r.placeCount) }));
  }

  async create(userId: string, tripId: string, input: CreatePlaceListData): Promise<PlaceList> {
    await this.access.getOwned(userId, tripId);
    const [row] = await this.db
      .insert(placeLists)
      .values({ tripId, name: input.name, color: input.color })
      .returning();
    return { id: row!.id, tripId, name: row!.name, color: row!.color, placeCount: 0 };
  }

  async update(
    userId: string,
    tripId: string,
    listId: string,
    input: z.output<typeof updatePlaceListSchema>,
  ): Promise<PlaceList> {
    await this.access.getOwned(userId, tripId);
    await this.getList(tripId, listId);
    const values = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    if (Object.keys(values).length > 0) {
      await this.db.update(placeLists).set(values).where(eq(placeLists.id, listId));
    }
    return (await this.list(userId, tripId)).find((l) => l.id === listId)!;
  }

  async remove(userId: string, tripId: string, listId: string): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.getList(tripId, listId);
    await this.db.delete(placeLists).where(eq(placeLists.id, listId));
  }

  async addPlace(userId: string, tripId: string, listId: string, placeId: string): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.getList(tripId, listId);
    await this.placesService.getPlace(tripId, placeId);
    await this.db.insert(placeListItems).values({ listId, placeId }).onConflictDoNothing();
  }

  async removePlace(
    userId: string,
    tripId: string,
    listId: string,
    placeId: string,
  ): Promise<void> {
    await this.access.getOwned(userId, tripId);
    await this.getList(tripId, listId);
    await this.db
      .delete(placeListItems)
      .where(and(eq(placeListItems.listId, listId), eq(placeListItems.placeId, placeId)));
  }

  private async getList(tripId: string, listId: string) {
    const [row] = await this.db
      .select()
      .from(placeLists)
      .where(and(eq(placeLists.id, listId), eq(placeLists.tripId, tripId)))
      .limit(1);
    if (!row) throw notFound('Lista');
    return row;
  }
}
