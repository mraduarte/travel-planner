import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';

/** Posição para acrescentar um item depois do último. */
export function positionAfter(last: string | null | undefined): string {
  return generateKeyBetween(last ?? null, null);
}

/** Posições novas para uma lista inteira na ordem dada. */
export function positionsFor(count: number): string[] {
  return generateNKeysBetween(null, null, count);
}

/** Confere se `ids` contém exatamente os mesmos itens de `current`, sem repetição. */
export function isSamePermutation(current: string[], ids: string[]): boolean {
  if (current.length !== ids.length) return false;
  const set = new Set(ids);
  return set.size === ids.length && current.every((id) => set.has(id));
}
