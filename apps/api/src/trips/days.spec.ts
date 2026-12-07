import { cityNights, inclusiveDays, nightsBetween, tripDays } from './days.js';

describe('cálculo de dias', () => {
  it('conta os dias da viagem incluindo ida e volta', () => {
    expect(inclusiveDays('2027-05-10', '2027-05-12')).toBe(3);
    expect(inclusiveDays('2027-02-27', '2027-03-02')).toBe(4);
  });

  it('não é afetado por horário de verão', () => {
    expect(nightsBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(nightsBetween('2027-10-30', '2027-11-01')).toBe(2);
  });

  it('usa as datas da cidade antes das noites informadas', () => {
    expect(
      cityNights({ arrivalDate: '2027-05-10', departureDate: '2027-05-14', plannedNights: 1 }),
    ).toBe(4);
    expect(cityNights({ arrivalDate: null, departureDate: null, plannedNights: 3 })).toBe(3);
  });

  it('prioriza datas, depois dias informados, depois soma das cidades', () => {
    const base = { startDate: null, endDate: null, plannedDays: null };
    expect(
      tripDays({ ...base, startDate: '2027-05-10', endDate: '2027-05-19', plannedDays: 4 }, []),
    ).toBe(10);
    expect(tripDays({ ...base, plannedDays: 7 }, [3, 3])).toBe(7);
    expect(tripDays(base, [3, null, 4])).toBe(8);
    expect(tripDays(base, [null])).toBeNull();
  });
});
