import type { ItineraryDay, TripDetail } from '@travel/contracts';

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const clean = (s: string) => s.replace(/\./g, '').replace(/ de /g, ' ');

/** "sáb 10 mai" */
export function shortDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${clean(weekday.format(d))} ${clean(dayMonth.format(d))}`;
}

/** "Dia 3, sáb 10 mai" ou "Dia 3" quando a viagem não tem datas. */
export function dayLabel(day: Pick<ItineraryDay, 'index' | 'date'>): string {
  return day.date ? `Dia ${day.index + 1}, ${shortDate(day.date)}` : `Dia ${day.index + 1}`;
}

export function cityNames(trip: TripDetail, ids: string[]): string {
  const byId = new Map(trip.destinations.flatMap((c) => c.cities).map((c) => [c.id, c.name]));
  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .join(' para ');
}
