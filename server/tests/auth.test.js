const request = require('supertest');
const { app, loginAs, seedBasic, PASSWORD } = require('./helpers');

beforeEach(() => seedBasic({ password: PASSWORD }));

test('login with correct password sets an httpOnly token cookie and returns the user', async () => {
  const res = await request(app).post('/api/auth/login').send({ email: 'admin@gomtimart.test', password: PASSWORD });
  expect(res.status).toBe(200);
  expect(res.body.user).toMatchObject({ email: 'admin@gomtimart.test', role: 'ADMIN' });
  expect(res.body.user.passwordHash).toBeUndefined();
  const cookie = res.headers['set-cookie'].join(';');
  expect(cookie).toMatch(/token=/);
  expect(cookie).toMatch(/HttpOnly/i);
});

test('wrong password and unknown email give the same 401', async () => {
  const wrong = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@gomtimart.test', password: 'nope-nope' });
  const unknown = await request(app)
    .post('/api/auth/login')
    .send({ email: 'ghost@gomtimart.test', password: 'nope-nope' });
  expect(wrong.status).toBe(401);
  expect(unknown.status).toBe(401);
  expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
  expect(unknown.body.error).toEqual(wrong.body.error);
});

test('login with a malformed body is a 400 validation error', async () => {
  const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe('VALIDATION_ERROR');
});

test('GET /api/auth/me without a cookie is 401', async () => {
  const res = await request(app).get('/api/auth/me');
  expect(res.status).toBe(401);
  expect(res.body.error.code).toBe('UNAUTHENTICATED');
});

test('GET /api/auth/me returns the logged-in user', async () => {
  const agent = await loginAs('STORE_MANAGER');
  const res = await agent.get('/api/auth/me');
  expect(res.status).toBe(200);
  expect(res.body.user).toMatchObject({ role: 'STORE_MANAGER', locationCode: 'STORE_GOMTI_NAGAR' });
});

test('logout clears the cookie', async () => {
  const agent = await loginAs('ADMIN');
  await agent.post('/api/auth/logout').expect(204);
  const res = await agent.get('/api/auth/me');
  expect(res.status).toBe(401);
});

test('AUDITOR cannot create a SKU (ADMIN only)', async () => {
  const agent = await loginAs('AUDITOR');
  const res = await agent
    .post('/api/skus')
    .send({ code: 'NEW-1', name: 'New', category: 'Misc', unit: 'pc', unitPrice: 10 });
  expect(res.status).toBe(403);
  expect(res.body.error.code).toBe('FORBIDDEN');
});

test('ADMIN can create a SKU', async () => {
  const agent = await loginAs('ADMIN');
  const res = await agent
    .post('/api/skus')
    .send({ code: 'NEW-1', name: 'New', category: 'Misc', unit: 'pc', unitPrice: 10 });
  expect(res.status).toBe(201);
  expect(res.body.sku.code).toBe('NEW-1');
});

test('malformed id in the URL is a 400, not a 500', async () => {
  const agent = await loginAs('ADMIN');
  const res = await agent.get('/api/skus/not-an-id');
  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe('INVALID_ID');
});

describe('login rate limit (switched on outside test mode)', () => {
  const env = process.env.NODE_ENV;
  beforeAll(() => {
    process.env.NODE_ENV = 'development';
  });
  afterAll(() => {
    process.env.NODE_ENV = env;
  });
  const attempt = (password) =>
    request(app).post('/api/auth/login').send({ email: 'auditor@gomtimart.test', password });

  test('successful logins do not use up the limit, so demo role switching keeps working', async () => {
    for (let i = 0; i < 12; i++) expect((await attempt(PASSWORD)).status).toBe(200);
  });

  test('failed logins are still limited to 10 per 15 minutes', async () => {
    for (let i = 0; i < 10; i++) expect((await attempt('wrong-pass')).status).toBe(401);
    expect((await attempt('wrong-pass')).status).toBe(429);
  });
});
