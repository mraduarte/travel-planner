import type { INestApplication } from '@nestjs/common';
import type { GeoResult, PlaceSearchResult } from '@travel/contracts';
import pg from 'pg';
import request from 'supertest';
import { GEOCODING_PROVIDERS } from '../src/integrations/ports/geocoding.port.js';
import { PLACES_PROVIDER } from '../src/integrations/ports/places.port.js';
import { createTestApp, resetDatabase, signUp } from './app-factory.js';
import { TEST_DATABASE_URL } from './global-setup.js';

const rome: GeoResult = {
  providerRef: 'osm:relation/41485',
  name: 'Roma',
  displayName: 'Roma, Lazio, Itália',
  countryCode: 'IT',
  kind: 'city',
  lat: 41.9028,
  lng: 12.4964,
};

const trevi: PlaceSearchResult = {
  providerRef: 'osm:way/2',
  name: 'Fontana de Trevi',
  categorySlug: 'attraction',
  address: null,
  lat: 41.9009,
  lng: 12.4833,
  website: null,
  openingHours: null,
  distanceMeters: 1100,
  source: 'openstreetmap',
};

const primary = { name: 'primario', search: vi.fn() };
const backup = { name: 'reserva', search: vi.fn() };
const placesProvider = { name: 'fake-places', searchNearby: vi.fn() };

describe('Lugares e integrações (integração)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let auth: string;
  let tripId: string;
  let cityId: string;

  beforeAll(async () => {
    app = await createTestApp((b) =>
      b
        .overrideProvider(GEOCODING_PROVIDERS)
        .useValue([primary, backup])
        .overrideProvider(PLACES_PROVIDER)
        .useValue(placesProvider),
    );
    http = request(app.getHttpServer());
  });

  beforeEach(async () => {
    vi.resetAllMocks();
    await resetDatabase();
    auth = await signUp(app, 'carlos@exemplo.com');
    tripId = (await http.post('/api/trips').set('Authorization', auth).send({ name: 'Itália' }))
      .body.id;
    const it = (
      await http
        .post(`/api/trips/${tripId}/countries`)
        .set('Authorization', auth)
        .send({ countryCode: 'IT' })
    ).body;
    cityId = (
      await http
        .post(`/api/trips/${tripId}/countries/${it.id}/cities`)
        .set('Authorization', auth)
        .send({ name: 'Roma', lat: rome.lat, lng: rome.lng, providerRef: rome.providerRef })
    ).body.id;
  });

  afterAll(() => app.close());

  async function categoryId(slug: string): Promise<string> {
    const categories = (await http.get('/api/place-categories').set('Authorization', auth)).body;
    return categories.find((c: { slug: string }) => c.slug === slug).id;
  }

  it('cria as 15 categorias padrão no primeiro acesso, sem duplicar', async () => {
    await http.get('/api/place-categories').set('Authorization', auth);
    const res = await http.get('/api/place-categories').set('Authorization', auth).expect(200);
    expect(res.body).toHaveLength(15);
    expect(res.body[0]).toMatchObject({
      slug: 'attraction',
      name: 'Pontos turísticos',
      isDefault: true,
    });
  });

  it('cria categoria própria e impede excluir categoria em uso ou padrão', async () => {
    const custom = (
      await http
        .post('/api/place-categories')
        .set('Authorization', auth)
        .send({ name: 'Gelaterias', color: '#E0A526' })
        .expect(201)
    ).body;
    await http
      .post(`/api/trips/${tripId}/places`)
      .set('Authorization', auth)
      .send({ name: 'Giolitti', categoryId: custom.id })
      .expect(201);
    await http.delete(`/api/place-categories/${custom.id}`).set('Authorization', auth).expect(409);
    await http
      .delete(`/api/place-categories/${await categoryId('museum')}`)
      .set('Authorization', auth)
      .expect(400);
  });

  it('salva lugar com distância até a cidade, filtra e evita duplicata do mesmo ponto do OSM', async () => {
    const attraction = await categoryId('attraction');
    const created = await http
      .post(`/api/trips/${tripId}/places`)
      .set('Authorization', auth)
      .send({ ...trevi, categoryId: attraction, cityId, entryPrice: '0', isFavorite: true })
      .expect(201);
    expect(created.body.distanceFromCityMeters).toBeGreaterThan(1000);
    expect(created.body.entryPriceSource).toBe('MANUAL');

    await http
      .post(`/api/trips/${tripId}/places`)
      .set('Authorization', auth)
      .send({ ...trevi, categoryId: attraction })
      .expect(409);

    await http
      .post(`/api/trips/${tripId}/places`)
      .set('Authorization', auth)
      .send({
        name: 'Trattoria',
        categoryId: await categoryId('restaurant'),
        rating: 4.5,
        priceLevel: 2,
      })
      .expect(201);

    const favorites = (
      await http.get(`/api/trips/${tripId}/places?favorite=true`).set('Authorization', auth)
    ).body;
    expect(favorites.map((p: { name: string }) => p.name)).toEqual(['Fontana de Trevi']);
    const rated = (
      await http.get(`/api/trips/${tripId}/places?minRating=4`).set('Authorization', auth)
    ).body;
    expect(rated.map((p: { name: string }) => p.name)).toEqual(['Trattoria']);

    const trip = (await http.get(`/api/trips/${tripId}`).set('Authorization', auth)).body;
    expect(trip.placeCount).toBe(2);
  });

  it('organiza lugares em listas personalizadas', async () => {
    const place = (
      await http
        .post(`/api/trips/${tripId}/places`)
        .set('Authorization', auth)
        .send({ name: 'Coliseu', categoryId: await categoryId('monument') })
    ).body;
    const list = (
      await http
        .post(`/api/trips/${tripId}/lists`)
        .set('Authorization', auth)
        .send({ name: 'Imperdíveis' })
        .expect(201)
    ).body;
    await http
      .put(`/api/trips/${tripId}/lists/${list.id}/places/${place.id}`)
      .set('Authorization', auth)
      .expect(204);
    await http
      .put(`/api/trips/${tripId}/lists/${list.id}/places/${place.id}`)
      .set('Authorization', auth)
      .expect(204);

    const lists = (await http.get(`/api/trips/${tripId}/lists`).set('Authorization', auth)).body;
    expect(lists).toEqual([expect.objectContaining({ name: 'Imperdíveis', placeCount: 1 })]);
    const inList = (
      await http.get(`/api/trips/${tripId}/places?listId=${list.id}`).set('Authorization', auth)
    ).body;
    expect(inList[0].listIds).toEqual([list.id]);

    await http
      .delete(`/api/trips/${tripId}/lists/${list.id}/places/${place.id}`)
      .set('Authorization', auth)
      .expect(204);
    const after = (await http.get(`/api/trips/${tripId}/lists`).set('Authorization', auth)).body;
    expect(after[0].placeCount).toBe(0);
  });

  it('usa o geocodificador reserva quando o principal falha e guarda em cache', async () => {
    primary.search.mockRejectedValue(new Error('fora do ar'));
    backup.search.mockResolvedValue([rome]);

    const first = await http
      .get('/api/geo/search?q=Roma&countryCode=IT')
      .set('Authorization', auth)
      .expect(200);
    expect(first.body.results).toEqual([rome]);
    expect(first.body.meta).toMatchObject({ source: 'reserva', cached: false, stale: false });

    const second = await http
      .get('/api/geo/search?q=roma&countryCode=IT')
      .set('Authorization', auth)
      .expect(200);
    expect(second.body.meta.cached).toBe(true);
    expect(backup.search).toHaveBeenCalledTimes(1);
  });

  it('devolve o último resultado salvo, marcado como desatualizado, quando o fornecedor cai', async () => {
    primary.search.mockResolvedValue([rome]);
    await http.get('/api/geo/search?q=Roma').set('Authorization', auth).expect(200);
    const pool = new pg.Pool({ connectionString: TEST_DATABASE_URL });
    await pool.query("UPDATE provider_cache SET expires_at = now() - interval '1 day'");
    await pool.end();
    primary.search.mockRejectedValue(new Error('x'));
    backup.search.mockRejectedValue(new Error('y'));
    const res = await http.get('/api/geo/search?q=Roma').set('Authorization', auth).expect(200);
    expect(res.body.results).toEqual([rome]);
    expect(res.body.meta).toMatchObject({ cached: true, stale: true });
  });

  it('responde 503 com mensagem acionável quando nenhum fornecedor responde', async () => {
    primary.search.mockRejectedValue(new Error('x'));
    backup.search.mockRejectedValue(new Error('y'));
    const res = await http.get('/api/geo/search?q=Paris').set('Authorization', auth).expect(503);
    expect(res.body.code).toBe('PROVIDER_UNAVAILABLE');
    expect(res.body.message).toMatch(/cadastrar manualmente/);
  });

  it('busca lugares próximos pelo fornecedor e reaproveita o cache em coordenadas vizinhas', async () => {
    placesProvider.searchNearby.mockResolvedValue([trevi]);
    const res = await http
      .get(`/api/geo/places?lat=${rome.lat}&lng=${rome.lng}&category=attraction`)
      .set('Authorization', auth)
      .expect(200);
    expect(res.body.results[0].name).toBe('Fontana de Trevi');
    await http
      .get(`/api/geo/places?lat=${rome.lat + 0.0001}&lng=${rome.lng}&category=attraction`)
      .set('Authorization', auth)
      .expect(200);
    expect(placesProvider.searchNearby).toHaveBeenCalledTimes(1);
  });
});
