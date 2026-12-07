import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, resetDatabase, signUp } from './app-factory.js';

describe('Viagens e destinos (integração)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: string;

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
  });
  beforeEach(async () => {
    await resetDatabase();
    auth = await signUp(app, 'carlos@exemplo.com');
  });
  afterAll(() => app.close());

  it('cria uma viagem só com o nome e preenche padrões', async () => {
    const res = await http
      .post('/api/trips')
      .set('Authorization', auth)
      .send({ name: 'Europa 2027' })
      .expect(201);
    expect(res.body).toMatchObject({
      name: 'Europa 2027',
      status: 'PLANNING',
      currency: 'BRL',
      travelers: 1,
      days: null,
      startDate: null,
      destinations: [],
    });
  });

  it('recusa data final antes da inicial, também na edição', async () => {
    await http
      .post('/api/trips')
      .set('Authorization', auth)
      .send({ name: 'X', startDate: '2027-05-10', endDate: '2027-05-01' })
      .expect(400);
    const trip = await http
      .post('/api/trips')
      .set('Authorization', auth)
      .send({ name: 'X', startDate: '2027-05-10' });
    const res = await http
      .patch(`/api/trips/${trip.body.id}`)
      .set('Authorization', auth)
      .send({ endDate: '2027-05-01' })
      .expect(400);
    expect(res.body.errors[0].path).toBe('endDate');
  });

  it('adiciona países com dados da referência ISO e cidades com noites', async () => {
    const trip = (
      await http.post('/api/trips').set('Authorization', auth).send({ name: 'Itália e França' })
    ).body;
    const italy = (
      await http
        .post(`/api/trips/${trip.id}/countries`)
        .set('Authorization', auth)
        .send({ countryCode: 'it' })
        .expect(201)
    ).body;
    expect(italy).toMatchObject({
      countryCode: 'IT',
      name: 'Itália',
      currencies: ['EUR'],
      flag: '🇮🇹',
    });
    expect(italy.languages).toContain('italiano');

    await http
      .post(`/api/trips/${trip.id}/countries`)
      .set('Authorization', auth)
      .send({ countryCode: 'IT' })
      .expect(409);
    await http
      .post(`/api/trips/${trip.id}/countries`)
      .set('Authorization', auth)
      .send({ countryCode: 'ZZ' })
      .expect(400);

    await http
      .post(`/api/trips/${trip.id}/countries/${italy.id}/cities`)
      .set('Authorization', auth)
      .send({
        name: 'Roma',
        lat: 41.9,
        lng: 12.49,
        arrivalDate: '2027-05-10',
        departureDate: '2027-05-14',
      })
      .expect(201);
    await http
      .post(`/api/trips/${trip.id}/countries/${italy.id}/cities`)
      .set('Authorization', auth)
      .send({ name: 'Florença', plannedNights: 3 })
      .expect(201);

    const detail = (await http.get(`/api/trips/${trip.id}`).set('Authorization', auth).expect(200))
      .body;
    expect(
      detail.destinations[0].cities.map((c: { name: string; nights: number }) => [
        c.name,
        c.nights,
      ]),
    ).toEqual([
      ['Roma', 4],
      ['Florença', 3],
    ]);
    expect(detail.cityCount).toBe(2);
    expect(detail.days).toBe(8); // 4 + 3 noites + dia da volta
    expect(detail.countries).toEqual([{ code: 'IT', name: 'Itália', flag: '🇮🇹' }]);
  });

  it('reordena países e move cidade entre países da mesma viagem', async () => {
    const trip = (await http.post('/api/trips').set('Authorization', auth).send({ name: 'Rota' }))
      .body;
    const fr = (
      await http
        .post(`/api/trips/${trip.id}/countries`)
        .set('Authorization', auth)
        .send({ countryCode: 'FR' })
    ).body;
    const it = (
      await http
        .post(`/api/trips/${trip.id}/countries`)
        .set('Authorization', auth)
        .send({ countryCode: 'IT' })
    ).body;
    const nice = (
      await http
        .post(`/api/trips/${trip.id}/countries/${fr.id}/cities`)
        .set('Authorization', auth)
        .send({ name: 'Nice' })
    ).body;
    const rome = (
      await http
        .post(`/api/trips/${trip.id}/countries/${it.id}/cities`)
        .set('Authorization', auth)
        .send({ name: 'Roma' })
    ).body;

    await http
      .put(`/api/trips/${trip.id}/countries/order`)
      .set('Authorization', auth)
      .send({ ids: [it.id, fr.id] })
      .expect(204);
    await http
      .put(`/api/trips/${trip.id}/countries/order`)
      .set('Authorization', auth)
      .send({ ids: [it.id] })
      .expect(400);

    // Arrasta Nice para depois de Roma, dentro da Itália.
    await http
      .put(`/api/trips/${trip.id}/countries/${it.id}/cities/order`)
      .set('Authorization', auth)
      .send({ ids: [rome.id, nice.id] })
      .expect(204);

    const detail = (await http.get(`/api/trips/${trip.id}`).set('Authorization', auth)).body;
    expect(detail.destinations.map((c: { countryCode: string }) => c.countryCode)).toEqual([
      'IT',
      'FR',
    ]);
    expect(detail.destinations[0].cities.map((c: { name: string }) => c.name)).toEqual([
      'Roma',
      'Nice',
    ]);
    expect(detail.destinations[1].cities).toEqual([]);
  });

  it('não deixa um usuário ver ou alterar a viagem de outro', async () => {
    const trip = (await http.post('/api/trips').set('Authorization', auth).send({ name: 'Minha' }))
      .body;
    const other = await signUp(app, 'outra@exemplo.com');
    await http.get(`/api/trips/${trip.id}`).set('Authorization', other).expect(404);
    await http
      .patch(`/api/trips/${trip.id}`)
      .set('Authorization', other)
      .send({ name: 'Hack' })
      .expect(404);
    await http
      .post(`/api/trips/${trip.id}/countries`)
      .set('Authorization', other)
      .send({ countryCode: 'FR' })
      .expect(404);
    const list = await http.get('/api/trips').set('Authorization', other).expect(200);
    expect(list.body).toEqual([]);
  });

  it('lista viagens com resumo e exclui em cascata', async () => {
    const trip = (
      await http
        .post('/api/trips')
        .set('Authorization', auth)
        .send({ name: 'Brasil', plannedDays: 10 })
    ).body;
    const br = (
      await http
        .post(`/api/trips/${trip.id}/countries`)
        .set('Authorization', auth)
        .send({ countryCode: 'BR' })
    ).body;
    await http
      .post(`/api/trips/${trip.id}/countries/${br.id}/cities`)
      .set('Authorization', auth)
      .send({ name: 'Salvador' });
    const list = (await http.get('/api/trips').set('Authorization', auth)).body;
    expect(list[0]).toMatchObject({ name: 'Brasil', days: 10, cityCount: 1, placeCount: 0 });
    await http.delete(`/api/trips/${trip.id}`).set('Authorization', auth).expect(204);
    await http.get(`/api/trips/${trip.id}`).set('Authorization', auth).expect(404);
  });

  it('valida ids na URL', async () => {
    await http.get('/api/trips/nao-e-uuid').set('Authorization', auth).expect(400);
  });
});
