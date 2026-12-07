import { describe, expect, it } from 'vitest';
import { buildItineraryDays, findDayIssues } from './itinerary.js';
import { type PlanActivity, planItinerary } from './planner.js';

const roma = { id: 'roma', name: 'Roma', lat: 41.9028, lng: 12.4964 };
const flo = { id: 'flo', name: 'Florença', lat: 43.7696, lng: 11.2558 };
const city = (id: string, arrival: string, departure: string) =>
  ({ id, arrivalDate: arrival, departureDate: departure, nights: 0 }) as never;
const trip = {
  startDate: '2027-05-08',
  days: 5,
  destinations: [
    { cities: [city('roma', '2027-05-08', '2027-05-10'), city('flo', '2027-05-10', '2027-05-12')] },
  ] as never,
};
const days = buildItineraryDays(trip);

let n = 0;
const act = (extra: Partial<PlanActivity>): PlanActivity => ({
  id: `a${++n}`,
  name: `Atividade ${n}`,
  cityId: null,
  dayIndex: null,
  position: 'a0',
  lat: null,
  lng: null,
  startTime: null,
  endTime: null,
  durationMinutes: null,
  status: 'PLANNED',
  paid: false,
  requiresBooking: false,
  meal: false,
  ...extra,
});

describe('planItinerary', () => {
  it('coloca cada atividade num dia da sua cidade, inclusive pela localização', () => {
    const coliseu = act({ name: 'Coliseu', cityId: 'roma', lat: 41.8902, lng: 12.4922 });
    const uffizi = act({ name: 'Uffizi', lat: 43.7678, lng: 11.2553 }); // sem cidade, só coordenada
    const r = planItinerary({ days, cities: [roma, flo], activities: [coliseu, uffizi] });
    const dayOf = (id: string) => r.assignments.find((a) => a.id === id)!.dayIndex;
    expect(days[dayOf(coliseu.id)]!.cityIds).toContain('roma');
    expect(days[dayOf(uffizi.id)]!.cityIds).toContain('flo');
    expect(r.unplaced).toEqual([]);
  });

  it('agrupa vizinhas no mesmo dia e sugere horários em sequência com almoço', () => {
    // Vaticano e Castel Sant'Angelo (oeste); Coliseu e Fórum (leste).
    const list = [
      act({ name: 'Vaticano', cityId: 'roma', lat: 41.9065, lng: 12.4536, durationMinutes: 180 }),
      act({ name: 'Coliseu', cityId: 'roma', lat: 41.8902, lng: 12.4922, durationMinutes: 150 }),
      act({
        name: "Castel Sant'Angelo",
        cityId: 'roma',
        lat: 41.9031,
        lng: 12.4663,
        durationMinutes: 90,
      }),
      act({
        name: 'Fórum Romano',
        cityId: 'roma',
        lat: 41.8925,
        lng: 12.4853,
        durationMinutes: 120,
      }),
    ];
    const r = planItinerary({ days, cities: [roma, flo], activities: list });
    const byName = (name: string) =>
      r.assignments.find((a) => a.id === list.find((x) => x.name === name)!.id)!;
    expect(byName('Vaticano').dayIndex).toBe(byName("Castel Sant'Angelo").dayIndex);
    expect(byName('Coliseu').dayIndex).toBe(byName('Fórum Romano').dayIndex);
    expect(byName('Vaticano').dayIndex).not.toBe(byName('Coliseu').dayIndex);

    const day = r.days.find((d) => d.dayIndex === byName('Coliseu').dayIndex)!;
    const [first, second] = day.activityIds.map((id) => r.assignments.find((a) => a.id === id)!);
    expect(first!.startTime).toBe('09:00');
    // O segundo começa depois do primeiro terminar, com o almoço no meio se precisar.
    expect(second!.startTime! >= first!.endTime!).toBe(true);
  });

  it('não mexe no que já tem dia, e restaurante vai para o almoço', () => {
    const fixed = act({
      name: 'Pantheon',
      cityId: 'roma',
      dayIndex: 0,
      startTime: '10:00',
      endTime: '11:00',
    });
    const restaurante = act({
      name: 'Roscioli',
      cityId: 'roma',
      meal: true,
      lat: 41.8937,
      lng: 12.4734,
    });
    const r = planItinerary({ days, cities: [roma, flo], activities: [fixed, restaurante] });
    expect(r.assignments.map((a) => a.id)).toEqual([restaurante.id]);
    expect(r.assignments[0]!.startTime).toBe('12:30');
  });

  it('no modo reorganizar, preserva reservados e pagos', () => {
    const booked = act({
      name: 'Galleria Borghese',
      cityId: 'roma',
      dayIndex: 1,
      status: 'BOOKED',
      startTime: '09:00',
    });
    const loose = act({ name: 'Trastevere', cityId: 'roma', dayIndex: 1 });
    const r = planItinerary(
      { days, cities: [roma, flo], activities: [booked, loose] },
      { mode: 'ALL', dayStart: '09:00', dayEnd: '19:00', suggestTimes: true, lunch: true },
    );
    expect(r.assignments.map((a) => a.id)).toEqual([loose.id]);
  });

  it('o dia montado não tem conflito de horário nem de deslocamento, com almoço no restaurante', () => {
    const list = [
      act({
        name: 'Fontana di Trevi',
        cityId: 'roma',
        lat: 41.9009,
        lng: 12.4833,
        durationMinutes: 30,
      }),
      act({ name: 'Pantheon', cityId: 'roma', lat: 41.8986, lng: 12.4769, durationMinutes: 45 }),
      act({
        name: 'Fórum Romano',
        cityId: 'roma',
        lat: 41.8925,
        lng: 12.4853,
        durationMinutes: 120,
      }),
      act({ name: 'Coliseu', cityId: 'roma', lat: 41.8902, lng: 12.4922, durationMinutes: 150 }),
      act({ name: 'Roscioli', cityId: 'roma', lat: 41.8937, lng: 12.4734, meal: true }),
    ];
    const oneDay = buildItineraryDays({ ...trip, days: 1 }).slice(0, 1);
    const r = planItinerary({ days: oneDay, cities: [roma, flo], activities: list });
    const timed = r.days[0]!.activityIds.map((id) => {
      const a = list.find((x) => x.id === id)!;
      const plan = r.assignments.find((x) => x.id === id)!;
      return { ...a, startTime: plan.startTime, endTime: plan.endTime };
    });
    expect(timed.every((a) => a.startTime)).toBe(true);
    expect(findDayIssues(timed)).toEqual([]);
    const lunch = timed.find((a) => a.name === 'Roscioli')!;
    expect(lunch.startTime! >= '12:00' && lunch.startTime! <= '15:00').toBe(true);
  });

  it('avisa o que não coube e quando a viagem não tem dias', () => {
    const many = Array.from({ length: 12 }, () => act({ cityId: 'flo', durationMinutes: 240 }));
    const r = planItinerary({ days, cities: [roma, flo], activities: many });
    expect(r.unplaced.length).toBeGreaterThan(0);
    expect(r.unplaced[0]!.reason).toContain('Florença');

    const none = planItinerary({ days: [], cities: [], activities: [act({})] });
    expect(none.unplaced[0]!.reason).toContain('não tem dias');
  });
});
