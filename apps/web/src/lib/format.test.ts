import { describe, expect, it } from 'vitest';
import { formatDateRange, formatDistance, formatMoney, plural } from './format';

describe('formatadores', () => {
  it('formata intervalos de datas em português', () => {
    expect(formatDateRange('2027-05-10', '2027-05-18')).toBe('10 mai a 18 mai 2027');
    expect(formatDateRange('2027-12-28', '2028-01-04')).toBe('28 dez 2027 a 4 jan 2028');
    expect(formatDateRange(null, null)).toBeNull();
    expect(formatDateRange('2027-05-10', null)).toBe('A partir de 10 mai 2027');
  });

  it('formata dinheiro na moeda da viagem', () => {
    expect(formatMoney('15000', 'BRL')).toMatch(/^R\$\s15\.000$/);
    expect(formatMoney('2500.50', 'EUR')).toMatch(/€\s?2\.501/);
    expect(formatMoney(null, 'BRL')).toBeNull();
  });

  it('formata distâncias', () => {
    expect(formatDistance(347)).toBe('350 m');
    expect(formatDistance(1530)).toBe('1,5 km');
  });

  it('pluraliza', () => {
    expect(plural(1, 'cidade', 'cidades')).toBe('1 cidade');
    expect(plural(3, 'cidade', 'cidades')).toBe('3 cidades');
  });
});
