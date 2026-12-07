import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import pg from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/setup-app.js';
import { TEST_DATABASE_URL } from './global-setup.js';

export async function createTestApp(
  customize?: (builder: TestingModuleBuilder) => TestingModuleBuilder,
): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (customize) builder = customize(builder);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  setupApp(app);
  await app.init();
  return app;
}

export async function resetDatabase(): Promise<void> {
  const pool = new pg.Pool({ connectionString: TEST_DATABASE_URL });
  try {
    await pool.query(
      'TRUNCATE provider_cache, transport_options, transport_legs, savings_entries, savings_goals, expenses, budget_items, activities, place_list_items, place_lists, places, place_categories, trip_cities, trip_countries, trips, refresh_tokens, users RESTART IDENTITY CASCADE',
    );
  } finally {
    await pool.end();
  }
}

/** Cria um usuário e devolve o header Authorization pronto. */
export async function signUp(app: INestApplication, email: string): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ name: 'Teste', email, password: 'viagem2027' })
    .expect(201);
  return `Bearer ${res.body.accessToken}`;
}
