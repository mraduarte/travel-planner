import { and, eq } from 'drizzle-orm';
import { badRequest } from '../common/errors.js';
import { activities, tripCities, tripCountries } from '../db/schema.js';
import type { Database } from '../db/types.js';

/** Garante que cidade e atividade informadas pertencem à viagem. */
export async function assertTripRefs(
  db: Database,
  tripId: string,
  refs: { cityId?: string | null; activityId?: string | null },
) {
  if (refs.cityId) {
    const [city] = await db
      .select({ id: tripCities.id })
      .from(tripCities)
      .innerJoin(tripCountries, eq(tripCountries.id, tripCities.tripCountryId))
      .where(and(eq(tripCities.id, refs.cityId), eq(tripCountries.tripId, tripId)))
      .limit(1);
    if (!city) throw badRequest('Cidade não pertence a esta viagem', 'cityId');
  }
  if (refs.activityId) {
    const [activity] = await db
      .select({ id: activities.id })
      .from(activities)
      .where(and(eq(activities.id, refs.activityId), eq(activities.tripId, tripId)))
      .limit(1);
    if (!activity) throw badRequest('Atividade não pertence a esta viagem', 'activityId');
  }
}

export function defined<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}
