import { isSamePermutation, positionAfter, positionsFor } from './ordering.js';

describe('ordenação fracionária', () => {
  it('gera posições crescentes ao acrescentar', () => {
    const a = positionAfter(null);
    const b = positionAfter(a);
    expect(a < b).toBe(true);
  });

  it('gera posições ordenadas para uma lista inteira', () => {
    const keys = positionsFor(5);
    expect([...keys].sort()).toEqual(keys);
  });

  it('valida que a nova ordem tem os mesmos itens', () => {
    expect(isSamePermutation(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(isSamePermutation(['a', 'b'], ['a', 'a'])).toBe(false);
    expect(isSamePermutation(['a', 'b'], ['a', 'c'])).toBe(false);
  });
});
