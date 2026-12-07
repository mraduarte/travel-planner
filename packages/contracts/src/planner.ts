import { estimateTravel, haversineMeters, type LatLng } from './geo.js';
import { type ItineraryDay, parseTime } from './itinerary.js';

/**
 * Montador automático do roteiro. Não usa IA generativa: são regras transparentes
 * (cidade do dia, proximidade, caminho mais curto, tempo disponível), então o resultado
 * é previsível e sempre mostrado como prévia antes de aplicar.
 */

export interface PlanActivity {
  id: string;
  name: string;
  cityId: string | null;
  dayIndex: number | null;
  position: string;
  lat: number | null;
  lng: number | null;
  startTime: string | null;
  endTime: string | null;
  durationMinutes: number | null;
  status: string;
  paid: boolean;
  requiresBooking: boolean;
  /** Restaurante, café ou bar: vai para o horário de almoço ou jantar. */
  meal: boolean;
}

export interface PlanCity {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
}

export interface PlanOptions {
  /** UNSCHEDULED: só encaixa as sem dia. ALL: reorganiza tudo que não está reservado, pago ou visitado. */
  mode: 'UNSCHEDULED' | 'ALL';
  dayStart: string;
  dayEnd: string;
  suggestTimes: boolean;
  lunch: boolean;
}

export const defaultPlanOptions: PlanOptions = {
  mode: 'UNSCHEDULED',
  dayStart: '09:00',
  dayEnd: '19:00',
  suggestTimes: true,
  lunch: true,
};

export interface PlanAssignment {
  id: string;
  dayIndex: number;
  startTime: string | null;
  endTime: string | null;
  /** Mudou de dia ou ganhou horário. */
  changed: boolean;
}

export interface PlanDay {
  dayIndex: number;
  /** Ordem final do dia, incluindo as atividades que já estavam lá. */
  activityIds: string[];
  busyMinutes: number;
  travelMinutes: number;
}

export interface PlanResult {
  days: PlanDay[];
  assignments: PlanAssignment[];
  unplaced: { id: string; name: string; reason: string }[];
  notes: string[];
}

const DEFAULT_DURATION = 90;
/** Folga média de deslocamento entre atividades, usada para medir o espaço do dia. */
const TRAVEL_BUFFER = 20;
/** Tempo reservado para trocar de cidade no meio do dia. */
const TRANSFER_MINUTES = 120;
const LUNCH = { start: parseTime('12:30'), minutes: 60 };
const DINNER = parseTime('20:00');
const LUNCH_EARLIEST = parseTime('12:00');
const LUNCH_LATEST = parseTime('15:00');
const FIXED_STATUS = new Set(['BOOKED', 'VISITED']);

export const toHHMM = (minutes: number) => {
  const m = Math.max(0, Math.min(minutes, 23 * 60 + 55));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const roundUp5 = (m: number) => Math.ceil(m / 5) * 5;
const point = (a: { lat: number | null; lng: number | null }): LatLng | null =>
  a.lat !== null && a.lng !== null ? { lat: a.lat, lng: a.lng } : null;

function duration(a: PlanActivity): number {
  if (a.durationMinutes) return a.durationMinutes;
  if (a.startTime && a.endTime) return Math.max(15, parseTime(a.endTime) - parseTime(a.startTime));
  return a.meal ? 75 : DEFAULT_DURATION;
}

function travel(a: LatLng | null, b: LatLng | null): number {
  return a && b ? estimateTravel(a, b).minutes : 15;
}

/** Ordem pelo vizinho mais próximo, partindo de `start`. Sem coordenadas, mantém a ordem recebida no fim. */
function nearestNeighbor<T extends { lat: number | null; lng: number | null }>(
  items: T[],
  start: LatLng | null,
): T[] {
  const located = items.filter((i) => point(i));
  const rest = items.filter((i) => !point(i));
  const out: T[] = [];
  let current = start ?? (located[0] ? point(located[0]) : null);
  const pool = [...located];
  while (pool.length > 0) {
    let best = 0;
    if (current) {
      let bestDist = Infinity;
      pool.forEach((item, i) => {
        const d = haversineMeters(current!, point(item)!);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
    }
    const [next] = pool.splice(best, 1);
    out.push(next!);
    current = point(next!);
  }
  return [...out, ...rest];
}

export function planItinerary(
  input: { days: ItineraryDay[]; cities: PlanCity[]; activities: PlanActivity[] },
  options: PlanOptions = defaultPlanOptions,
): PlanResult {
  const notes: string[] = [];
  const unplaced: PlanResult['unplaced'] = [];
  const days = input.days.filter((d) => !d.outsideTrip);
  const cityById = new Map(input.cities.map((c) => [c.id, c]));
  const dayStart = parseTime(options.dayStart);
  const dayEnd = parseTime(options.dayEnd);
  const windowMinutes = Math.max(60, dayEnd - dayStart);

  const active = input.activities.filter((a) => a.status !== 'CANCELLED');
  const isFixed = (a: PlanActivity) =>
    options.mode === 'UNSCHEDULED'
      ? a.dayIndex !== null
      : a.dayIndex !== null && (a.paid || FIXED_STATUS.has(a.status));
  const fixed = active.filter(isFixed);
  const movable = active.filter((a) => !isFixed(a));

  if (days.length === 0) {
    return {
      days: [],
      assignments: [],
      unplaced: movable.map((a) => ({
        id: a.id,
        name: a.name,
        reason: 'A viagem ainda não tem dias: defina datas ou a quantidade de dias.',
      })),
      notes,
    };
  }

  // Cidade de cada atividade: a informada ou a mais próxima pelas coordenadas.
  const cityOf = (a: PlanActivity): string | null => {
    if (a.cityId && cityById.has(a.cityId)) return a.cityId;
    const p = point(a);
    if (!p) return null;
    let best: string | null = null;
    let bestDist = Infinity;
    for (const c of input.cities) {
      const cp = point(c);
      if (!cp) continue;
      const d = haversineMeters(p, cp);
      if (d < bestDist) {
        bestDist = d;
        best = c.id;
      }
    }
    return best !== null && bestDist < 80_000 ? best : null;
  };

  // Ocupação de cada dia por cidade. No dia de troca, cada cidade tem metade do dia
  // (manhã na cidade de saída, tarde na de chegada).
  const loadKey = (day: number, cityId: string | null) => `${day}|${cityId ?? ''}`;
  const load = new Map<string, number>();
  const meals = new Map<number, number>(days.map((d) => [d.index, 0]));
  const dayByIndex = new Map(days.map((d) => [d.index, d]));
  const slotOf = (d: ItineraryDay, cityId: string | null) =>
    d.cityIds.length > 1 && cityId && d.cityIds.includes(cityId) ? cityId : null;
  const addLoad = (d: ItineraryDay, cityId: string | null, minutes: number) => {
    const key = loadKey(d.index, slotOf(d, cityId));
    load.set(key, (load.get(key) ?? 0) + minutes);
  };
  for (const a of fixed) {
    const d = dayByIndex.get(a.dayIndex!);
    if (!d) continue;
    if (a.meal) meals.set(d.index, meals.get(d.index)! + 1);
    else addLoad(d, cityOf(a), duration(a) + TRAVEL_BUFFER);
  }
  const free = (d: ItineraryDay, cityId: string | null) => {
    const slot = slotOf(d, cityId);
    const lunch = options.lunch ? LUNCH.minutes : 0;
    const cap =
      d.cityIds.length > 1
        ? slot
          ? windowMinutes / 2 - (slot === d.cityIds[0] ? 0 : TRANSFER_MINUTES)
          : windowMinutes / 2
        : windowMinutes - lunch;
    return cap - (load.get(loadKey(d.index, slot)) ?? 0);
  };

  const chosen = new Map<string, number>();
  const daysFor = (cityId: string | null) => {
    const match = cityId ? days.filter((d) => d.cityIds.includes(cityId)) : [];
    return match.length > 0 ? match : days;
  };

  // Agrupa por cidade e distribui por proximidade. Começa varrendo as atividades em volta do
  // centro da cidade (vizinhas caem juntas) e depois refina: cada atividade vai para o dia cujo
  // centro de atividades está mais perto, se couber (um k-means com limite de tempo por dia).
  const groups = new Map<string, PlanActivity[]>();
  for (const a of movable.filter((x) => !x.meal)) {
    const key = cityOf(a) ?? '';
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  const centroid = (items: PlanActivity[]): LatLng | null => {
    const pts = items.map(point).filter((p): p is LatLng => p !== null);
    return pts.length
      ? {
          lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length,
          lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length,
        }
      : null;
  };
  for (const [cityKey, list] of groups) {
    const cityId = cityKey || null;
    // Dias inteiros na cidade primeiro; os de troca só recebem o que sobrar.
    const candidates = [...daysFor(cityId)].sort(
      (x, y) => x.cityIds.length - y.cityIds.length || x.index - y.index,
    );
    const city = cityId ? cityById.get(cityId) : undefined;
    const center = (city && point(city)) ?? centroid(list);
    const angle = (a: PlanActivity) => {
      const p = point(a);
      return p && center ? Math.atan2(p.lat - center.lat, p.lng - center.lng) : 10;
    };
    const need = (a: PlanActivity) => duration(a) + TRAVEL_BUFFER;
    const sweep = [...list].sort((x, y) => angle(x) - angle(y));
    const fullDays = candidates.filter((d) => d.cityIds.length === 1);
    const target =
      sweep.reduce((s, a) => s + need(a), 0) / Math.max(1, fullDays.length || candidates.length);

    let dayCursor = 0;
    let filledHere = 0;
    for (const a of sweep) {
      // Sem cidade nem localização: vai para o dia com mais espaço livre.
      if (!cityId && !point(a)) {
        const roomiest = [...candidates].sort((x, y) => free(y, null) - free(x, null))[0]!;
        if (free(roomiest, null) < need(a)) {
          unplaced.push({ id: a.id, name: a.name, reason: 'Não coube em nenhum dia.' });
          continue;
        }
        chosen.set(a.id, roomiest.index);
        addLoad(roomiest, null, need(a));
        continue;
      }
      while (
        dayCursor < candidates.length - 1 &&
        (filledHere >= target || free(candidates[dayCursor]!, cityId) < need(a))
      ) {
        dayCursor++;
        filledHere = 0;
      }
      let day = candidates[dayCursor]!;
      if (free(day, cityId) < need(a)) {
        const other = candidates.find((d) => free(d, cityId) >= need(a));
        if (!other) {
          unplaced.push({
            id: a.id,
            name: a.name,
            reason: city ? `Não coube nos dias em ${city.name}.` : 'Não coube em nenhum dia.',
          });
          continue;
        }
        day = other;
      }
      chosen.set(a.id, day.index);
      addLoad(day, cityId, need(a));
      filledHere += need(a);
    }

    // Refino: troca de dia quando outro grupo está mais perto e há espaço.
    for (let round = 0; round < 6; round++) {
      let moved = false;
      const centers = new Map(
        candidates.map((d) => [
          d.index,
          centroid(list.filter((a) => chosen.get(a.id) === d.index)),
        ]),
      );
      for (const a of list) {
        const p = point(a);
        const current = chosen.get(a.id);
        if (!p || current === undefined) continue;
        const here = centers.get(current);
        const hereDist = here ? haversineMeters(p, here) : Infinity;
        let best: ItineraryDay | null = null;
        let bestDist = hereDist * 0.8; // só troca se ficar bem mais perto
        for (const d of candidates) {
          const c = centers.get(d.index);
          if (d.index === current || !c || free(d, cityId) < need(a)) continue;
          const dist = haversineMeters(p, c);
          if (dist < bestDist) {
            bestDist = dist;
            best = d;
          }
        }
        if (best) {
          addLoad(dayByIndex.get(current)!, cityId, -need(a));
          addLoad(best, cityId, need(a));
          chosen.set(a.id, best.index);
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  // Refeições: até duas por dia (almoço e jantar), na cidade certa, no dia com menos refeições.
  for (const a of movable.filter((x) => x.meal)) {
    const candidates = daysFor(cityOf(a)).filter((d) => meals.get(d.index)! < 2);
    if (candidates.length === 0) {
      unplaced.push({
        id: a.id,
        name: a.name,
        reason: 'Todos os dias da cidade já têm almoço e jantar.',
      });
      continue;
    }
    const day = [...candidates].sort((x, y) => meals.get(x.index)! - meals.get(y.index)!)[0]!;
    chosen.set(a.id, day.index);
    meals.set(day.index, meals.get(day.index)! + 1);
  }

  const busy = (index: number) =>
    [...load.entries()].filter(([k]) => k.startsWith(`${index}|`)).reduce((s, [, v]) => s + v, 0);

  // Monta cada dia: ordem pelo caminho mais curto e horários sugeridos.
  const assignments: PlanAssignment[] = [];
  const planDays: PlanDay[] = [];
  for (const day of days) {
    const fixedHere = fixed
      .filter((a) => a.dayIndex === day.index)
      .sort((x, y) => (x.position < y.position ? -1 : 1));
    const newHere = movable.filter((a) => chosen.get(a.id) === day.index);
    if (newHere.length === 0) {
      planDays.push({
        dayIndex: day.index,
        activityIds: fixedHere.map((a) => a.id),
        busyMinutes: busy(day.index),
        travelMinutes: 0,
      });
      continue;
    }
    const anchors = fixedHere.filter((a) => a.startTime);
    const blocked = anchors.map((a) => ({
      start: parseTime(a.startTime!),
      end: parseTime(a.startTime!) + duration(a),
    }));
    const dayMeals = newHere.filter((a) => a.meal);
    // Dia de troca: primeiro o que é da cidade de saída (manhã), depois a de chegada (tarde).
    const transition = day.cityIds.length > 1;
    const departing = transition ? day.cityIds[0]! : null;
    const segments = transition
      ? [
          newHere.filter((a) => !a.meal && cityOf(a) === departing),
          newHere.filter((a) => !a.meal && cityOf(a) !== departing),
        ]
      : [newHere.filter((a) => !a.meal)];
    const cityPoints = day.cityIds.map((id) => cityById.get(id)).map((c) => (c ? point(c) : null));

    const times = new Map<string, { start: number; end: number } | null>();
    let cursor = dayStart;
    let lunchTaken = !options.lunch || fixedHere.some((a) => a.meal);
    const mealQueue = [...dayMeals];
    let travelTotal = 0;
    const overlaps = (s: number, e: number) => blocked.find((b) => s < b.end && e > b.start);
    const sights: PlanActivity[] = [];

    segments.forEach((segment, segmentIndex) => {
      if (segmentIndex === 1) {
        // Chegada na nova cidade: começa depois do deslocamento entre cidades.
        cursor = Math.max(cursor + TRANSFER_MINUTES, parseTime('14:00'));
        lunchTaken = true;
      }
      const startPoint =
        (segmentIndex === 0 ? point(anchors[0] ?? { lat: null, lng: null }) : null) ??
        cityPoints[segmentIndex] ??
        cityPoints[0] ??
        null;
      const ordered = nearestNeighbor(segment, startPoint);
      sights.push(...ordered);
      let last: LatLng | null = startPoint;
      let first = true;
      // Almoço a partir do meio-dia: num restaurante da lista, se houver, ou uma pausa de 1 h.
      const takeLunch = () => {
        const meal = mealQueue.shift();
        const lunchStart = roundUp5(
          Math.max(cursor + (meal ? travel(last, point(meal)) : 0), LUNCH_EARLIEST),
        );
        if (meal) {
          times.set(meal.id, { start: lunchStart, end: lunchStart + duration(meal) });
          cursor = lunchStart + duration(meal);
          last = point(meal) ?? last;
        } else {
          cursor = lunchStart + LUNCH.minutes;
        }
        lunchTaken = true;
      };
      for (const a of ordered) {
        const d = duration(a);
        if (!lunchTaken && cursor >= LUNCH_EARLIEST) takeLunch();
        const t = first ? 0 : travel(last, point(a));
        let start = roundUp5(cursor + t);
        let clash = overlaps(start, start + d);
        while (clash) {
          start = roundUp5(clash.end + (t || 10));
          clash = overlaps(start, start + d);
        }
        const fits = start + d <= dayEnd + 30;
        times.set(a.id, fits ? { start, end: start + d } : null);
        if (!fits)
          notes.push(`"${a.name}" ficou sem horário no dia ${day.index + 1}: o dia já está cheio.`);
        travelTotal += t;
        cursor = start + d;
        last = point(a) ?? last;
        first = false;
        if (!lunchTaken && cursor >= LUNCH_EARLIEST && cursor <= LUNCH_LATEST) takeLunch();
      }
    });
    // Refeições que sobraram: almoço (se ainda não houve) e jantar.
    for (const meal of mealQueue) {
      const start = !lunchTaken ? LUNCH.start : DINNER;
      times.set(meal.id, { start, end: start + duration(meal) });
      if (start === LUNCH.start) lunchTaken = true;
    }

    // Ordem final do dia: tudo com horário por horário; sem horário no fim, na ordem atual.
    const startOf = (a: PlanActivity) => {
      const planned = times.get(a.id);
      if (planned) return planned.start;
      return a.startTime ? parseTime(a.startTime) : Infinity;
    };
    const ordered = [...fixedHere, ...sights, ...dayMeals].sort((x, y) => startOf(x) - startOf(y));
    planDays.push({
      dayIndex: day.index,
      activityIds: ordered.map((a) => a.id),
      busyMinutes: busy(day.index),
      travelMinutes: travelTotal,
    });

    for (const a of newHere) {
      const keepTime = !options.suggestTimes || (options.mode === 'UNSCHEDULED' && a.startTime);
      const planned = times.get(a.id) ?? null;
      const startTime = keepTime ? a.startTime : planned ? toHHMM(planned.start) : null;
      const endTime = keepTime ? a.endTime : planned ? toHHMM(planned.end) : null;
      assignments.push({
        id: a.id,
        dayIndex: day.index,
        startTime,
        endTime,
        changed: a.dayIndex !== day.index || startTime !== a.startTime || endTime !== a.endTime,
      });
    }
  }

  const pendingBooking = movable.filter((a) => a.requiresBooking && chosen.has(a.id) && !a.paid);
  if (pendingBooking.length > 0) {
    notes.push(
      `Precisam de reserva: ${pendingBooking.map((a) => a.name).join(', ')}. Confira a disponibilidade nos horários sugeridos.`,
    );
  }
  if (movable.some((a) => !point(a) && !a.cityId)) {
    notes.push(
      'Atividades sem cidade e sem localização foram distribuídas pelos dias com mais espaço livre.',
    );
  }

  return { days: planDays, assignments, unplaced, notes };
}
