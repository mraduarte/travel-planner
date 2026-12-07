import { describe, expect, it } from 'vitest';
import { consecutivePairs, optionTotal } from './transport.js';

describe('transporte', () => {
  it('liga cidades consecutivas', () => {
    expect(
      consecutivePairs([{ id: 'a' }, { id: 'b' }, { id: 'c' }]).map(([x, y]) => `${x.id}${y.id}`),
    ).toEqual(['ab', 'bc']);
    expect(consecutivePairs([{ id: 'a' }])).toEqual([]);
  });

  it('total da opção multiplica só o preço por pessoa', () => {
    expect(optionTotal({ price: '35', priceUnit: 'PER_PERSON' }, 2)).toBe(70);
    expect(optionTotal({ price: '120', priceUnit: 'TOTAL' }, 2)).toBe(120);
    expect(optionTotal({ price: null, priceUnit: 'TOTAL' }, 2)).toBeNull();
  });
});
