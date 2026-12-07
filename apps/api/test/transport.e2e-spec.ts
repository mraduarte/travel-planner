import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { EXCHANGE_RATE_PROVIDERS } from '../src/integrations/ports/exchange-rates.port.js';
import { createTestApp, resetDatabase, signUp } from './app-factory.js';

const rates = {
  name: 'fake-rates',
  latest: vi.fn(async (base: string) => ({
    date: '2026-12-04',
    rates: base === 'BRL' ? { BRL: 1, EUR: 0.16 } : { EUR: 1, BRL: 6.25 },
  })),
};

interface Leg {
  id: string;
  kind: string;
  fromName: string;
  toName: string;
  date: string | null;
  orphaned: string | null;
  selectedOptionId: string | null;
  distanceKm: number | null;
  options: { id: string; paid: boolean; priceSource: string }[];
}

describe('Transportes (integração)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: string;
  let tripId: string;
  let countryId: string;
  const city: Record<string, string> = {};
  const T = () => `/api/trips/${tripId}/transport`;
  const legs = async (): Promise<Leg[]> =>
    (await http.get(T()).set('Authorization', auth).expect(200)).body;
  const names = (list: Leg[]) => list.map((l) => `${l.fromName}>${l.toName}`);

  beforeAll(async () => {
    app = await createTestApp((b) => b.overrideProvider(EXCHANGE_RATE_PROVIDERS).useValue([rates]));
    http = request(app.getHttpServer());
  });

  beforeEach(async () => {
    await resetDatabase();
    auth = await signUp(app, 'carlos@exemplo.com');
    tripId = (
      await http.post('/api/trips').set('Authorization', auth).send({
        name: 'Itália',
        startDate: '2027-05-08',
        endDate: '2027-05-15',
        currency: 'BRL',
        travelers: 2,
      })
    ).body.id;
    countryId = (
      await http
        .post(`/api/trips/${tripId}/countries`)
        .set('Authorization', auth)
        .send({ countryCode: 'IT' })
    ).body.id;
    for (const [name, lat, lng, arrival, departure] of [
      ['Roma', 41.9, 12.5, '2027-05-08', '2027-05-11'],
      ['Florença', 43.77, 11.25, '2027-05-11', '2027-05-13'],
      ['Veneza', 45.44, 12.33, '2027-05-13', '2027-05-15'],
    ] as const) {
      city[name] = (
        await http
          .post(`/api/trips/${tripId}/countries/${countryId}/cities`)
          .set('Authorization', auth)
          .send({ name, lat, lng, arrivalDate: arrival, departureDate: departure })
      ).body.id;
    }
  });

  afterAll(() => app.close());

  it('cria um trecho por par de cidades, com data e distância', async () => {
    const list = await legs();
    expect(names(list)).toEqual(['Roma>Florença', 'Florença>Veneza']);
    expect(list[0]).toMatchObject({ kind: 'AUTO', date: '2027-05-11', orphaned: null });
    expect(list[0]!.distanceKm).toBeGreaterThan(200);
    // Ler de novo não duplica.
    expect(await legs()).toHaveLength(2);
  });

  it('reordenar as cidades refaz os trechos e preserva o que tem reserva, com alerta', async () => {
    const [romaFlorenca, florencaVeneza] = await legs();
    // Opção paga em Roma>Florença; Florença>Veneza fica vazio.
    let list: Leg[] = (
      await http
        .post(`${T()}/legs/${romaFlorenca!.id}/options`)
        .set('Authorization', auth)
        .send({
          mode: 'TRAIN',
          company: 'Trenitalia',
          price: '35',
          currency: 'EUR',
          departureTime: '10:15',
          durationMinutes: 95,
        })
        .expect(201)
    ).body;
    const option = list[0]!.options[0]!;
    expect(list[0]!.selectedOptionId).toBe(option.id);
    await http
      .put(`${T()}/legs/${romaFlorenca!.id}/options/${option.id}/payment`)
      .set('Authorization', auth)
      .send({})
      .expect(200);

    // Nova ordem: Roma, Veneza, Florença.
    await http
      .put(`/api/trips/${tripId}/countries/${countryId}/cities/order`)
      .set('Authorization', auth)
      .send({ ids: [city.Roma, city.Veneza, city.Florença] })
      .expect(204);

    list = await legs();
    expect(names(list)).toEqual(['Roma>Veneza', 'Veneza>Florença', 'Roma>Florença']);
    expect(list.find((l) => l.id === romaFlorenca!.id)).toMatchObject({ orphaned: 'PAID' });
    expect(list.some((l) => l.id === florencaVeneza!.id)).toBe(false);

    // Trecho ativo não pode ser apagado; o órfão pode.
    await http.delete(`${T()}/legs/${list[0]!.id}`).set('Authorization', auth).expect(400);
    list = (
      await http.delete(`${T()}/legs/${romaFlorenca!.id}`).set('Authorization', auth).expect(200)
    ).body;
    expect(names(list)).toEqual(['Roma>Veneza', 'Veneza>Florença']);
  });

  it('opção paga lança despesa e a escolhida entra no orçamento', async () => {
    const [leg] = await legs();
    let list: Leg[] = (
      await http
        .post(`${T()}/legs/${leg!.id}/options`)
        .set('Authorization', auth)
        .send({ mode: 'BUS', company: 'FlixBus', price: '15', currency: 'EUR' })
        .expect(201)
    ).body;
    const bus = list[0]!.options[0]!;
    list = (
      await http
        .post(`${T()}/legs/${leg!.id}/options`)
        .set('Authorization', auth)
        .send({ mode: 'TRAIN', price: '200', priceUnit: 'TOTAL' })
        .expect(201)
    ).body;
    const train = list[0]!.options[1]!;
    expect(list[0]!.selectedOptionId).toBe(bus.id);

    // Ônibus escolhido: 15 EUR × 2 × 6,25.
    let budget = (await http.get(`/api/trips/${tripId}/budget`).set('Authorization', auth)).body;
    expect(budget.estimated).toBe(187.5);

    // Trocar para o trem (R$ 200 no total, moeda da viagem).
    await http
      .patch(`${T()}/legs/${leg!.id}`)
      .set('Authorization', auth)
      .send({ selectedOptionId: train.id })
      .expect(200);
    budget = (await http.get(`/api/trips/${tripId}/budget`).set('Authorization', auth)).body;
    expect(budget.estimated).toBe(200);
    expect(
      budget.byCategory.find((c: { category: string }) => c.category === 'TRANSPORT').estimated,
    ).toBe(200);

    list = (
      await http
        .put(`${T()}/legs/${leg!.id}/options/${train.id}/payment`)
        .set('Authorization', auth)
        .send({})
        .expect(200)
    ).body;
    expect(list[0]!.options[1]).toMatchObject({ paid: true, priceSource: 'CONFIRMED' });
    const expenses = (await http.get(`/api/trips/${tripId}/expenses`).set('Authorization', auth))
      .body;
    expect(expenses[0]).toMatchObject({
      description: 'Trem Roma para Florença',
      category: 'TRANSPORT',
      amount: '200.00',
      transportOptionId: train.id,
    });

    list = (
      await http
        .delete(`${T()}/legs/${leg!.id}/options/${train.id}/payment`)
        .set('Authorization', auth)
        .expect(200)
    ).body;
    expect(list[0]!.options[1]!.paid).toBe(false);
  });

  it('ida e volta livres ficam no começo e no fim', async () => {
    await http
      .post(`${T()}/legs`)
      .set('Authorization', auth)
      .send({ kind: 'END', fromName: 'Veneza', toName: 'São Paulo' })
      .expect(201);
    const list: Leg[] = (
      await http
        .post(`${T()}/legs`)
        .set('Authorization', auth)
        .send({ kind: 'START', fromName: 'São Paulo', toName: 'Roma', date: '2027-05-07' })
        .expect(201)
    ).body;
    expect(names(list)).toEqual([
      'São Paulo>Roma',
      'Roma>Florença',
      'Florença>Veneza',
      'Veneza>São Paulo',
    ]);
    expect(list[0]).toMatchObject({ date: '2027-05-07' });
    expect(list[3]).toMatchObject({ date: '2027-05-15' });
  });

  it('não deixa outra pessoa ver os trechos', async () => {
    const other = await signUp(app, 'outra@exemplo.com');
    await http.get(T()).set('Authorization', other).expect(404);
  });
});
