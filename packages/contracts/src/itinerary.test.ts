import { describe, expect, it } from 'vitest';
import { estimateTravel, haversineMeters } from './geo.js';
import { buildItineraryDays, findDayIssues } from './itinerary.js';

const city = (id: string, extra: object) => ({
  id,
  tripCountryId: 'c',
  name: id,
  lat: null,
  lng: null,
  providerRef: null,
  arrivalDate: null,
  departureDate: null,
  plannedNights: null,
  nights: null,
  budgetAmount: null,
  notes: null,
  position: 'a',
  ...extra,
});

const trip = (
  startDate: string | null,
  days: number | null,
  cities: ReturnType<typeof city>[],
) => ({
  startDate,
  days,
  destinations: [{ cities } as never],
});

describe('buildItineraryDays', () => {
  it('gera datas a partir do início e liga cada dia às cidades pelas datas', () => {
    const days = buildItineraryDays(
      trip('2027-05-08', 5, [
        city('roma', { arrivalDate: '2027-05-08', departureDate: '2027-05-10', nights: 2 }),
        city('florenca', { arrivalDate: '2027-05-10', departureDate: '2027-05-12', nights: 2 }),
      ]),
    );
    expect(days.map((d) => d.date)).toEqual([
      '2027-05-08',
      '2027-05-09',
      '2027-05-10',
      '2027-05-11',
      '2027-05-12',
    ]);
    expect(days.map((d) => d.cityIds)).toEqual([
      ['roma'],
      ['roma'],
      ['roma', 'florenca'],
      ['florenca'],
      ['florenca'],
    ]);
  });

  it('sem datas, encadeia as noites das cidades na ordem', () => {
    const days = buildItineraryDays(
      trip(null, 4, [city('a', { nights: 1 }), city('b', { nights: 2 })]),
    );
    expect(days.map((d) => d.date)).toEqual([null, null, null, null]);
    expect(days.map((d) => d.cityIds)).toEqual([['a'], ['a', 'b'], ['b'], ['b']]);
  });

  it('mantém dias com atividades além da duração, marcados como fora da viagem', () => {
    const days = buildItineraryDays(trip(null, 2, []), [{ dayIndex: 3 }, { dayIndex: null }]);
    expect(days).toHaveLength(4);
    expect(days.map((d) => d.outsideTrip)).toEqual([false, false, true, true]);
  });
});

const base = {
  status: 'PLANNED' as const,
  lat: null,
  lng: null,
  endTime: null,
  durationMinutes: null,
};

describe('findDayIssues', () => {
  it('aponta horários sobrepostos', () => {
    const issues = findDayIssues([
      { ...base, id: '1', name: 'Museu', startTime: '09:00', endTime: '11:30' },
      { ...base, id: '2', name: 'Almoço', startTime: '11:00' },
    ]);
    expect(issues).toEqual([expect.objectContaining({ kind: 'overlap', activityIds: ['1', '2'] })]);
  });

  it('usa a duração quando não há horário de término', () => {
    const issues = findDayIssues([
      { ...base, id: '1', name: 'A', startTime: '09:00', durationMinutes: 90 },
      { ...base, id: '2', name: 'B', startTime: '10:00' },
    ]);
    expect(issues[0]?.kind).toBe('overlap');
  });

  it('avisa quando o intervalo é menor que o deslocamento', () => {
    const issues = findDayIssues([
      {
        ...base,
        id: '1',
        name: 'Vaticano',
        startTime: '09:00',
        endTime: '12:00',
        lat: 41.9065,
        lng: 12.4536,
      },
      { ...base, id: '2', name: 'Coliseu', startTime: '12:10', lat: 41.8902, lng: 12.4922 },
    ]);
    expect(issues).toEqual([expect.objectContaining({ kind: 'tight', gapMinutes: 10 })]);
    expect(issues[0]!.message).toContain('Vaticano');
  });

  it('ignora atividades canceladas', () => {
    const issues = findDayIssues([
      { ...base, id: '1', name: 'A', startTime: '09:00', endTime: '12:00', status: 'CANCELLED' },
      { ...base, id: '2', name: 'B', startTime: '10:00' },
    ]);
    expect(issues).toEqual([]);
  });
});

describe('geo', () => {
  it('calcula distância e escolhe caminhada ou transporte', () => {
    const coliseu = { lat: 41.8902, lng: 12.4922 };
    const trevi = { lat: 41.9009, lng: 12.4833 };
    expect(haversineMeters(coliseu, trevi)).toBeGreaterThan(1300);
    expect(estimateTravel(coliseu, trevi).mode).toBe('walk');
    expect(estimateTravel(coliseu, { lat: 41.9065, lng: 12.4536 }).mode).toBe('transit');
  });
});
