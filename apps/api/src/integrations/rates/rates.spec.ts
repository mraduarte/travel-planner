import { afterEach, describe, expect, it, vi } from 'vitest';
import { FrankfurterRates } from './frankfurter.rates.js';
import { OpenErRates } from './open-er.rates.js';

const respond = (body: unknown, status = 200) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));

describe('adaptadores de câmbio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Frankfurter inclui a própria moeda base com taxa 1', async () => {
    respond({ amount: 1, base: 'EUR', date: '2026-12-04', rates: { BRL: 6.1, USD: 1.08 } });
    await expect(new FrankfurterRates().latest('EUR')).resolves.toEqual({
      date: '2026-12-04',
      rates: { BRL: 6.1, USD: 1.08, EUR: 1 },
    });
  });

  it('Frankfurter falha com moeda não suportada', async () => {
    respond({ message: 'not found' }, 404);
    await expect(new FrankfurterRates().latest('XYZ')).rejects.toThrow('HTTP 404');
  });

  it('ExchangeRate-API converte a data de atualização', async () => {
    respond({
      result: 'success',
      base_code: 'BRL',
      time_last_update_unix: 1796342400,
      rates: { BRL: 1, EUR: 0.16 },
    });
    const r = await new OpenErRates().latest('BRL');
    expect(r.rates.EUR).toBe(0.16);
    expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('ExchangeRate-API recusa resposta de erro', async () => {
    respond({ result: 'error', 'error-type': 'unsupported-code' });
    await expect(new OpenErRates().latest('XYZ')).rejects.toThrow('cotação indisponível');
  });
});
