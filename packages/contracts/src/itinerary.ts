import type { Activity } from './activities.js';
import { estimateTravel, type TravelEstimate } from './geo.js';
import type { TripDetail } from './trips.js';

const DAY_MS = 86_400_000;
const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const addDays = (date: string, days: number) =>
  new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) =>
  Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

export interface ItineraryDay {
  index: number;
  /** Data real quando a viagem tem data de início. */
  date: string | null;
  /** Cidades em que se está nesse dia (duas no dia de troca de cidade). */
  cityIds: string[];
  /** Dia além da duração da viagem, criado porque há atividades nele. */
  outsideTrip: boolean;
}

type TripShape = Pick<TripDetail, 'startDate' | 'days' | 'destinations'>;

/**
 * Faixa de dias (índices inclusivos) de cada cidade.
 * Usa as datas da cidade quando a viagem tem início; senão, encadeia as noites na ordem do roteiro.
 */
export function cityDayRanges(trip: TripShape): Map<string, { from: number; to: number }> {
  const ranges = new Map<string, { from: number; to: number }>();
  let cursor = 0;
  for (const city of trip.destinations.flatMap((c) => c.cities)) {
    if (trip.startDate && city.arrivalDate && city.departureDate) {
      const from = daysBetween(trip.startDate, city.arrivalDate);
      const to = daysBetween(trip.startDate, city.departureDate);
      ranges.set(city.id, { from, to });
      cursor = to;
    } else if (city.nights !== null) {
      ranges.set(city.id, { from: cursor, to: cursor + city.nights });
      cursor += city.nights;
    }
  }
  return ranges;
}

/** Monta os dias do roteiro. Datas mudaram? As atividades ficam no mesmo índice de dia. */
export function buildItineraryDays(
  trip: TripShape,
  activities: Pick<Activity, 'dayIndex'>[] = [],
): ItineraryDay[] {
  const base = trip.days ?? 0;
  const maxUsed = activities.reduce(
    (max, a) => (a.dayIndex !== null && a.dayIndex > max ? a.dayIndex : max),
    -1,
  );
  const count = Math.max(base, maxUsed + 1);
  const ranges = cityDayRanges(trip);
  return Array.from({ length: count }, (_, index) => ({
    index,
    date: trip.startDate ? addDays(trip.startDate, index) : null,
    cityIds: [...ranges.entries()]
      .filter(([, r]) => index >= r.from && index <= r.to)
      .map(([id]) => id),
    outsideTrip: index >= base,
  }));
}

export function parseTime(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h! * 60 + m!;
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Janela de tempo de uma atividade, quando há horário de início. */
export function activityWindow(a: Pick<Activity, 'startTime' | 'endTime' | 'durationMinutes'>) {
  if (!a.startTime) return null;
  const start = parseTime(a.startTime);
  const end = a.endTime
    ? parseTime(a.endTime)
    : a.durationMinutes
      ? start + a.durationMinutes
      : null;
  return { start, end };
}

export type DayIssue =
  | { kind: 'overlap'; activityIds: [string, string]; message: string }
  | {
      kind: 'tight';
      activityIds: [string, string];
      message: string;
      travelMinutes: number;
      gapMinutes: number;
    };

/**
 * Conflitos de um dia, na ordem do roteiro:
 * horários sobrepostos e tempo livre menor que o deslocamento estimado entre duas atividades.
 */
export function findDayIssues(
  activities: Pick<
    Activity,
    'id' | 'name' | 'startTime' | 'endTime' | 'durationMinutes' | 'lat' | 'lng' | 'status'
  >[],
  travel: (a: number, b: number) => number | null = (i, j) => {
    const a = activities[i]!;
    const b = activities[j]!;
    return a.lat !== null && a.lng !== null && b.lat !== null && b.lng !== null
      ? estimateTravel({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }).minutes
      : null;
  },
): DayIssue[] {
  const issues: DayIssue[] = [];
  const active = activities.map((a, i) => ({ a, i })).filter(({ a }) => a.status !== 'CANCELLED');

  const timed = active
    .map(({ a, i }) => ({ a, i, w: activityWindow(a) }))
    .filter((x): x is typeof x & { w: { start: number; end: number | null } } => x.w !== null)
    .sort((x, y) => x.w.start - y.w.start);
  for (let k = 1; k < timed.length; k++) {
    const prev = timed[k - 1]!;
    const next = timed[k]!;
    if (prev.w.end !== null && next.w.start < prev.w.end) {
      issues.push({
        kind: 'overlap',
        activityIds: [prev.a.id, next.a.id],
        message: `"${prev.a.name}" termina depois do início de "${next.a.name}".`,
      });
    }
  }

  for (let k = 1; k < active.length; k++) {
    const prev = active[k - 1]!;
    const next = active[k]!;
    const pw = activityWindow(prev.a);
    const nw = activityWindow(next.a);
    if (!pw || pw.end === null || !nw || nw.start < pw.end) continue;
    const minutes = travel(prev.i, next.i);
    const gap = nw.start - pw.end;
    if (minutes !== null && gap < minutes) {
      issues.push({
        kind: 'tight',
        activityIds: [prev.a.id, next.a.id],
        travelMinutes: minutes,
        gapMinutes: gap,
        message: `Entre "${prev.a.name}" e "${next.a.name}" há ${formatMinutes(gap)}, mas o deslocamento leva cerca de ${formatMinutes(minutes)}.`,
      });
    }
  }
  return issues;
}

/** Deslocamento estimado entre atividades consecutivas que têm localização. */
export function consecutiveTravel(
  activities: Pick<Activity, 'lat' | 'lng'>[],
): (TravelEstimate | null)[] {
  return activities.slice(1).map((b, k) => {
    const a = activities[k]!;
    return a.lat !== null && a.lng !== null && b.lat !== null && b.lng !== null
      ? estimateTravel({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng })
      : null;
  });
}
