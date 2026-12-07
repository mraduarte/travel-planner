import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ROUTING_PROVIDER } from '../src/integrations/ports/routing.port.js';
import { createTestApp, resetDatabase, signUp } from './app-factory.js';

const routing = { name: 'fake-routing', route: vi.fn() };

describe('Roteiro (integração)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: string;
  let tripId: string;
  const base = () => `/api/trips/${tripId}/activities`;

  beforeAll(async () => {
    app = await createTestApp((b) => b.overrideProvider(ROUTING_PROVIDER).useValue(routing));
    http = request(app.getHttpServer());
  });

  beforeEach(async () => {
    vi.resetAllMocks();
    await resetDatabase();
    auth = await signUp(app, 'carlos@exemplo.com');
    tripId = (
      await http
        .post('/api/trips')
        .set('Authorization', auth)
        .send({ name: 'Itália', startDate: '2027-05-08', endDate: '2027-05-12' })
    ).body.id;
  });

  afterAll(() => app.close());

  const create = (body: object) =>
    http
      .post(base())
      .set('Authorization', auth)
      .send(body)
      .expect(201)
      .then((r) => r.body);

  it('cria atividade, valida horários e duplica', async () => {
    const a = await create({
      name: 'Coliseu',
      dayIndex: 0,
      startTime: '09:00',
      endTime: '11:00',
      price: '18',
    });
    expect(a).toMatchObject({
      dayIndex: 0,
      status: 'PLANNED',
      priceSource: 'MANUAL',
      price: '18.00',
    });

    const bad = await http
      .post(base())
      .set('Authorization', auth)
      .send({ name: 'X', startTime: '10:00', endTime: '09:00' });
    expect(bad.status).toBe(400);
    await http
      .patch(`${base()}/${a.id}`)
      .set('Authorization', auth)
      .send({ endTime: '08:00' })
      .expect(400);

    const copy = (
      await http.post(`${base()}/${a.id}/duplicate`).set('Authorization', auth).expect(201)
    ).body;
    expect(copy).toMatchObject({ name: 'Coliseu (cópia)', dayIndex: 0, startTime: '09:00' });
    expect(copy.position > a.position).toBe(true);
  });

  it('cria a partir de um lugar salvo e marca o lugar como agendado', async () => {
    const categories = (await http.get('/api/place-categories').set('Authorization', auth)).body;
    const place = (
      await http.post(`/api/trips/${tripId}/places`).set('Authorization', auth).send({
        name: 'Pantheon',
        categoryId: categories[0].id,
        lat: 41.8986,
        lng: 12.4769,
        visitMinutes: 45,
      })
    ).body;
    const a = await create({ placeId: place.id, dayIndex: 2 });
    expect(a).toMatchObject({
      name: 'Pantheon',
      lat: 41.8986,
      durationMinutes: 45,
      categoryId: categories[0].id,
    });

    const scheduled = (await http.get(`/api/trips/${tripId}/places`).set('Authorization', auth))
      .body;
    expect(scheduled[0].scheduledDays).toEqual([2]);
    const pending = await http
      .get(`/api/trips/${tripId}/places?scheduled=false`)
      .set('Authorization', auth);
    expect(pending.body).toHaveLength(0);
  });

  it('move atividades entre dias e para o grupo sem data', async () => {
    const a = await create({ name: 'A', dayIndex: 0 });
    const b = await create({ name: 'B', dayIndex: 0 });
    const c = await create({ name: 'C', dayIndex: 1 });

    // C vai para o dia 0, entre A e B.
    const moved = (
      await http
        .put(`${base()}/order`)
        .set('Authorization', auth)
        .send({ dayIndex: 0, ids: [a.id, c.id, b.id] })
        .expect(200)
    ).body;
    expect(
      moved
        .filter((x: { dayIndex: number }) => x.dayIndex === 0)
        .map((x: { name: string }) => x.name),
    ).toEqual(['A', 'C', 'B']);

    // A ordem nova precisa conter tudo que já está no dia.
    await http
      .put(`${base()}/order`)
      .set('Authorization', auth)
      .send({ dayIndex: 0, ids: [a.id] })
      .expect(400);

    const unscheduled = (
      await http
        .put(`${base()}/order`)
        .set('Authorization', auth)
        .send({ dayIndex: null, ids: [b.id] })
        .expect(200)
    ).body;
    expect(unscheduled.find((x: { id: string }) => x.id === b.id).dayIndex).toBeNull();
  });

  it('aplica o plano do montador: ordem por dia, horários e o que sobrou no fim', async () => {
    const already = await create({ name: 'Já estava', dayIndex: 1 });
    const a = await create({ name: 'Coliseu' });
    const b = await create({ name: 'Fórum' });
    const list = (
      await http
        .put(`${base()}/plan`)
        .set('Authorization', auth)
        .send({
          days: [{ dayIndex: 1, ids: [b.id, a.id] }],
          times: [
            { id: b.id, startTime: '09:00', endTime: '11:00' },
            { id: a.id, startTime: '11:20', endTime: '13:50' },
          ],
        })
        .expect(200)
    ).body;
    const day1 = list.filter((x: { dayIndex: number }) => x.dayIndex === 1);
    expect(day1.map((x: { name: string }) => x.name)).toEqual(['Fórum', 'Coliseu', 'Já estava']);
    expect(day1[0]).toMatchObject({ startTime: '09:00', endTime: '11:00' });

    await http
      .put(`${base()}/plan`)
      .set('Authorization', auth)
      .send({
        days: [
          { dayIndex: 0, ids: [already.id] },
          { dayIndex: 2, ids: [already.id] },
        ],
      })
      .expect(400);
  });

  it('não deixa mexer em atividades de outra pessoa', async () => {
    const a = await create({ name: 'A', dayIndex: 0 });
    const other = await signUp(app, 'outra@exemplo.com');
    await http.get(base()).set('Authorization', other).expect(404);
    await http.delete(`${base()}/${a.id}`).set('Authorization', other).expect(404);
  });

  it('calcula rota e cai para estimativa quando o roteador falha', async () => {
    const points = [
      { lat: 41.8902, lng: 12.4922 },
      { lat: 41.9009, lng: 12.4833 },
    ];
    routing.route.mockResolvedValueOnce([{ meters: 1700, minutes: 22 }]);
    const ok = await http
      .post('/api/geo/route')
      .set('Authorization', auth)
      .send({ points })
      .expect(200);
    expect(ok.body).toMatchObject({
      source: 'osrm',
      mode: 'foot',
      legs: [{ meters: 1700, minutes: 22 }],
    });

    routing.route.mockRejectedValueOnce(new Error('fora do ar'));
    const fallback = await http
      .post('/api/geo/route')
      .set('Authorization', auth)
      .send({ mode: 'car', points })
      .expect(200);
    expect(fallback.body.source).toBe('estimate');
    expect(fallback.body.legs[0].meters).toBeGreaterThan(1300);
  });
});
