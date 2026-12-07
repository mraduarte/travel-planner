import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { EXCHANGE_RATE_PROVIDERS } from '../src/integrations/ports/exchange-rates.port.js';
import { createTestApp, resetDatabase, signUp } from './app-factory.js';

// 1 BRL = 0.16 EUR  =>  1 EUR = 6.25 BRL
const rates = {
  name: 'fake-rates',
  latest: vi.fn(async (base: string) => {
    const table: Record<string, Record<string, number>> = {
      BRL: { BRL: 1, EUR: 0.16, USD: 0.2 },
      EUR: { EUR: 1, BRL: 6.25, USD: 1.25 },
    };
    if (!table[base]) throw new Error('moeda não suportada');
    return { date: '2026-12-04', rates: table[base] };
  }),
};

describe('Financeiro (integração)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: string;
  let tripId: string;
  let romaId: string;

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
        endDate: '2027-05-13',
        currency: 'BRL',
        travelers: 2,
        budgetAmount: '30000',
      })
    ).body.id;
    const it = (
      await http
        .post(`/api/trips/${tripId}/countries`)
        .set('Authorization', auth)
        .send({ countryCode: 'IT' })
    ).body;
    romaId = (
      await http
        .post(`/api/trips/${tripId}/countries/${it.id}/cities`)
        .set('Authorization', auth)
        .send({ name: 'Roma', arrivalDate: '2027-05-08', departureDate: '2027-05-11' })
    ).body.id;
  });

  afterAll(() => app.close());

  const budget = () =>
    http
      .get(`/api/trips/${tripId}/budget`)
      .set('Authorization', auth)
      .expect(200)
      .then((r) => r.body);

  it('ingresso no roteiro altera o orçamento da cidade e da viagem', async () => {
    const before = await budget();
    expect(before).toMatchObject({ currency: 'BRL', budget: 30000, estimated: 0 });

    await http
      .post(`/api/trips/${tripId}/activities`)
      .set('Authorization', auth)
      .send({ name: 'Coliseu', cityId: romaId, dayIndex: 0, price: '18', currency: 'EUR' })
      .expect(201);

    const after = await budget();
    // 18 EUR × 2 viajantes × 6,25
    expect(after.estimated).toBe(225);
    expect(after.cities[0]).toMatchObject({ name: 'Roma', estimated: 225 });
    expect(after.estimatedBySource.MANUAL).toBe(225);
    expect(after.rates).toEqual([
      expect.objectContaining({ currency: 'EUR', rate: 6.25, date: '2026-12-04' }),
    ]);
  });

  it('marcar atividade como paga lança a despesa e desfazer apaga', async () => {
    const A = `/api/trips/${tripId}/activities`;
    const free = (
      await http.post(A).set('Authorization', auth).send({ name: 'Trevi', dayIndex: 0 }).expect(201)
    ).body;
    await http.put(`${A}/${free.id}/payment`).set('Authorization', auth).send({}).expect(400);

    const museum = (
      await http
        .post(A)
        .set('Authorization', auth)
        .send({
          name: 'Museus Vaticanos',
          cityId: romaId,
          dayIndex: 1,
          price: '25',
          currency: 'EUR',
        })
        .expect(201)
    ).body;
    expect(museum).toMatchObject({ paid: false, paidExpenseId: null });

    const paid = (
      await http
        .put(`${A}/${museum.id}/payment`)
        .set('Authorization', auth)
        .send({ date: '2026-12-07' })
        .expect(200)
    ).body;
    expect(paid).toMatchObject({ paid: true, status: 'BOOKED', priceSource: 'CONFIRMED' });
    // Repetir não duplica.
    await http.put(`${A}/${museum.id}/payment`).set('Authorization', auth).send({}).expect(200);

    const list = (await http.get(`/api/trips/${tripId}/expenses`).set('Authorization', auth)).body;
    expect(list).toHaveLength(1);
    // 25 EUR × 2 viajantes × 6,25
    expect(list[0]).toMatchObject({
      description: 'Museus Vaticanos',
      amount: '50.00',
      currency: 'EUR',
      amountInTripCurrency: '312.50',
      activityId: museum.id,
      cityId: romaId,
      category: 'ACTIVITIES',
    });
    const s = await budget();
    expect(s).toMatchObject({ estimated: 312.5, spent: 312.5 });

    const activities = (await http.get(A).set('Authorization', auth)).body;
    expect(activities.find((a: { id: string }) => a.id === museum.id).paid).toBe(true);

    const undone = (
      await http.delete(`${A}/${museum.id}/payment`).set('Authorization', auth).expect(200)
    ).body;
    expect(undone.paid).toBe(false);
    expect((await budget()).spent).toBe(0);
  });

  it('custos previstos por noite usam as noites da cidade', async () => {
    await http
      .post(`/api/trips/${tripId}/budget-items`)
      .set('Authorization', auth)
      .send({
        description: 'Hotel',
        category: 'ACCOMMODATION',
        cityId: romaId,
        amount: '100',
        currency: 'EUR',
        unit: 'PER_NIGHT',
      })
      .expect(201);
    const s = await budget();
    expect(s.cities[0].estimated).toBe(1875);
    expect(s.estimatedBySource.ESTIMATE).toBe(1875);
  });

  it('despesa guarda a conversão do dia ou o valor cobrado', async () => {
    const converted = (
      await http
        .post(`/api/trips/${tripId}/expenses`)
        .set('Authorization', auth)
        .send({
          description: 'Jantar',
          category: 'FOOD',
          amount: '80',
          currency: 'EUR',
          date: '2027-05-08',
          cityId: romaId,
        })
        .expect(201)
    ).body;
    expect(converted).toMatchObject({
      amountInTripCurrency: '500.00',
      conversionSource: 'API_QUOTE',
      rateDate: '2026-12-04',
    });

    const manual = (
      await http
        .post(`/api/trips/${tripId}/expenses`)
        .set('Authorization', auth)
        .send({
          description: 'Trem',
          category: 'TRANSPORT',
          amount: '40',
          currency: 'EUR',
          date: '2027-05-11',
          amountInTripCurrency: '262,40',
        })
        .expect(201)
    ).body;
    expect(manual).toMatchObject({ amountInTripCurrency: '262.40', conversionSource: 'MANUAL' });

    const s = await budget();
    expect(s.spent).toBe(762.4);
    expect(s.cities[0].spent).toBe(500);
    expect(s.noCity.spent).toBe(262.4);

    // Mudar o valor refaz a conversão pela cotação.
    const updated = (
      await http
        .patch(`/api/trips/${tripId}/expenses/${converted.id}`)
        .set('Authorization', auth)
        .send({ amount: '100' })
        .expect(200)
    ).body;
    expect(updated.amountInTripCurrency).toBe('625.00');
  });

  it('despesa fica pendente quando não há cotação', async () => {
    const e = (
      await http
        .post(`/api/trips/${tripId}/expenses`)
        .set('Authorization', auth)
        .send({
          description: 'Chocolate',
          category: 'SHOPPING',
          amount: '12',
          currency: 'CHF',
          date: '2027-05-09',
        })
        .expect(201)
    ).body;
    expect(e).toMatchObject({ amountInTripCurrency: null, conversionSource: null });
    const s = await budget();
    expect(s.unconverted).toEqual([expect.objectContaining({ kind: 'expense', currency: 'CHF' })]);
  });

  it('cofrinho: meta pelo orçamento, atualização mensal e meta própria', async () => {
    const base = `/api/trips/${tripId}/savings`;
    const empty = (await http.get(base).set('Authorization', auth).expect(200)).body;
    expect(empty.goal).toMatchObject({ currency: 'BRL', targetAmount: null });
    expect(empty.summary).toMatchObject({
      target: 30000,
      targetSource: 'BUDGET',
      saved: 0,
      targetMonth: '2027-05',
    });

    await http
      .put(`${base}/entries/2026-11`)
      .set('Authorization', auth)
      .send({ balance: '4000' })
      .expect(200);
    const s = (
      await http
        .put(`${base}/entries/2026-12`)
        .set('Authorization', auth)
        .send({ balance: '6000,50' })
        .expect(200)
    ).body;
    expect(s.entries.map((e: { month: string }) => e.month)).toEqual(['2026-11', '2026-12']);
    expect(s.summary).toMatchObject({ saved: 6000.5, remaining: 23999.5, lastMonth: '2026-12' });

    // Reescrever o mesmo mês atualiza em vez de duplicar.
    const again = (
      await http
        .put(`${base}/entries/2026-12`)
        .set('Authorization', auth)
        .send({ balance: '6500' })
        .expect(200)
    ).body;
    expect(again.entries).toHaveLength(2);

    const own = (
      await http.put(base).set('Authorization', auth).send({ targetAmount: '20000' }).expect(200)
    ).body;
    expect(own.summary).toMatchObject({ target: 20000, targetSource: 'MANUAL', remaining: 13500 });

    // Cofrinho em euro: a meta automática é convertida.
    await http
      .put(base)
      .set('Authorization', auth)
      .send({ targetAmount: '', currency: 'EUR' })
      .expect(200);
    const eur = (await http.get(base).set('Authorization', auth).expect(200)).body;
    expect(eur.summary).toMatchObject({ target: 4800, targetSource: 'BUDGET' });
    expect(eur.summary.targetRate).toMatchObject({ rate: 0.16 });

    await http
      .put(`${base}/entries/2026-13`)
      .set('Authorization', auth)
      .send({ balance: '1' })
      .expect(400);
    await http.delete(`${base}/entries/2026-11`).set('Authorization', auth).expect(200);
  });

  it('cotação e isolamento por usuário', async () => {
    const r = (await http.get('/api/rates?base=eur').set('Authorization', auth).expect(200)).body;
    expect(r).toMatchObject({ base: 'EUR', source: 'fake-rates', stale: false });
    const other = await signUp(app, 'outra@exemplo.com');
    await http.get(`/api/trips/${tripId}/budget`).set('Authorization', other).expect(404);
    await http.get(`/api/trips/${tripId}/savings`).set('Authorization', other).expect(404);
  });
});
