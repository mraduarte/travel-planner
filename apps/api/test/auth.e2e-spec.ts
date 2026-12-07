import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, resetDatabase } from './app-factory.js';

const user = {
  name: 'Carlos',
  email: 'Carlos@Exemplo.com',
  password: 'viagem2027',
};

function refreshCookie(res: request.Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => c.startsWith('tp_refresh='));
  if (!cookie) throw new Error('cookie tp_refresh ausente');
  return cookie.split(';')[0]!;
}

describe('Autenticação (integração)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await app.close();
  });

  it('cadastra, normaliza o e-mail e devolve cookie httpOnly restrito a /api/auth', async () => {
    const res = await http.post('/api/auth/register').send(user).expect(201);
    expect(res.body.user.email).toBe('carlos@exemplo.com');
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).not.toHaveProperty('passwordHash');
    const raw = ([] as string[]).concat(res.headers['set-cookie']).join(';');
    expect(raw).toContain('HttpOnly');
    expect(raw).toContain('Path=/api/auth');
    expect(raw).toContain('SameSite=Lax');
  });

  it('recusa e-mail duplicado com EMAIL_IN_USE', async () => {
    await http.post('/api/auth/register').send(user).expect(201);
    const res = await http
      .post('/api/auth/register')
      .send({ ...user, email: 'carlos@exemplo.com' })
      .expect(409);
    expect(res.body.code).toBe('EMAIL_IN_USE');
  });

  it('valida o corpo e lista os campos com erro', async () => {
    const res = await http
      .post('/api/auth/register')
      .send({ name: 'C', email: 'x', password: '1' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    const paths = res.body.errors.map((e: { path: string }) => e.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('faz login e acessa /me com o access token', async () => {
    await http.post('/api/auth/register').send(user).expect(201);
    const login = await http
      .post('/api/auth/login')
      .send({ email: 'carlos@exemplo.com', password: user.password })
      .expect(200);
    const me = await http
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body.name).toBe('Carlos');
  });

  it('responde igual para e-mail inexistente e senha errada', async () => {
    await http.post('/api/auth/register').send(user).expect(201);
    const wrongPassword = await http
      .post('/api/auth/login')
      .send({ email: user.email, password: 'outraSenha1' })
      .expect(401);
    const unknownEmail = await http
      .post('/api/auth/login')
      .send({ email: 'ninguem@exemplo.com', password: 'outraSenha1' })
      .expect(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('bloqueia /me sem token', async () => {
    const res = await http.get('/api/auth/me').expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('gira o refresh token e tolera a corrida entre abas', async () => {
    const register = await http.post('/api/auth/register').send(user).expect(201);
    const first = refreshCookie(register);

    const refreshed = await http.post('/api/auth/refresh').set('Cookie', first).expect(200);
    const second = refreshCookie(refreshed);
    expect(second).not.toBe(first);

    // Logo após a rotação, reuso é tratado como outra aba renovando ao mesmo tempo.
    const race = await http.post('/api/auth/refresh').set('Cookie', first).expect(409);
    expect(race.body.code).toBe('REFRESH_CONFLICT');
    expect(race.headers['set-cookie']).toBeUndefined();
    await http.post('/api/auth/refresh').set('Cookie', second).expect(200);
  });

  it('revoga a família quando um token antigo é reutilizado fora da janela', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const register = await http.post('/api/auth/register').send(user).expect(201);
      const first = refreshCookie(register);
      const refreshed = await http.post('/api/auth/refresh').set('Cookie', first).expect(200);
      const second = refreshCookie(refreshed);

      vi.setSystemTime(Date.now() + 60_000);
      // Reusar o token antigo depois da janela indica roubo: a família inteira cai.
      const reuse = await http.post('/api/auth/refresh').set('Cookie', first).expect(401);
      expect(reuse.body.code).toBe('REFRESH_INVALID');
      await http.post('/api/auth/refresh').set('Cookie', second).expect(401);
    } finally {
      vi.useRealTimers();
    }
  });

  it('logout revoga a sessão', async () => {
    const register = await http.post('/api/auth/register').send(user).expect(201);
    const cookie = refreshCookie(register);
    await http.post('/api/auth/logout').set('Cookie', cookie).expect(204);
    await http.post('/api/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('health confirma o banco', async () => {
    const res = await http.get('/api/health').expect(200);
    expect(res.body.database).toBe('up');
  });
});
