import { describe, expect, it } from 'vitest';
import { searchLinks } from './api';

describe('searchLinks', () => {
  it('monta buscas externas com origem, destino e data', () => {
    const links = searchLinks({ fromName: 'Roma', toName: 'Florença', date: '2027-05-11' });
    expect(links.map((l) => l.label)).toEqual(['Rome2Rio', 'Google Maps', 'Google Flights']);
    expect(links[0]!.url).toBe('https://www.rome2rio.com/map/Roma/Floren%C3%A7a');
    expect(links[1]!.url).toContain('origin=Roma&destination=Floren%C3%A7a&travelmode=transit');
    expect(decodeURIComponent(links[2]!.url)).toContain(
      'Flights from Roma to Florença on 2027-05-11',
    );
  });
});
