const request = require('supertest');
const { app, loginAs, seedBasic, PASSWORD, demoPatientId } = require('./helpers');

beforeEach(() => seedBasic({ password: PASSWORD }));

test('login with correct password sets an httpOnly token cookie and returns the user', async () => {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: 'reception@gomticare.test', password: PASSWORD });
  expect(res.status).toBe(200);
  expect(res.body.user).toMatchObject({ email: 'reception@gomticare.test', role: 'RECEPTIONIST' });
  expect(res.body.user.passwordHash).toBeUndefined();
  const cookie = res.headers['set-cookie'].join(';');
  expect(cookie).toMatch(/token=/);
  expect(cookie).toMatch(/HttpOnly/i);
});

test('wrong password and unknown email give the same 401', async () => {
  const wrong = await request(app)
    .post('/api/auth/login')
    .send({ email: 'reception@gomticare.test', password: 'nope-nope' });
  const unknown = await request(app)
    .post('/api/auth/login')
    .send({ email: 'ghost@gomticare.test', password: 'nope-nope' });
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

test('GET /api/auth/me returns the logged-in user, with the patient link for a patient', async () => {
  const agent = await loginAs('PATIENT');
  const res = await agent.get('/api/auth/me');
  expect(res.status).toBe(200);
  expect(res.body.user).toMatchObject({ role: 'PATIENT', patientId: await demoPatientId() });
});

test('a doctor account carries its specialty', async () => {
  const agent = await loginAs('DOCTOR');
  const res = await agent.get('/api/auth/me');
  expect(res.body.user).toMatchObject({ role: 'DOCTOR', specialty: 'General Physician' });
});

test('logout clears the cookie', async () => {
  const agent = await loginAs('RECEPTIONIST');
  await agent.post('/api/auth/logout').expect(204);
  const res = await agent.get('/api/auth/me');
  expect(res.status).toBe(401);
});

test('malformed id in the URL is a 400, not a 500', async () => {
  const agent = await loginAs('RECEPTIONIST');
  const res = await agent.post('/api/appointments/not-an-id/arrive');
  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe('VALIDATION_ERROR');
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
    request(app).post('/api/auth/login').send({ email: 'patient@gomticare.test', password });

  test('successful logins do not use up the limit, so demo role switching keeps working', async () => {
    for (let i = 0; i < 12; i++) expect((await attempt(PASSWORD)).status).toBe(200);
  });

  test('failed logins are still limited to 10 per 15 minutes', async () => {
    for (let i = 0; i < 10; i++) expect((await attempt('wrong-pass')).status).toBe(401);
    expect((await attempt('wrong-pass')).status).toBe(429);
  });
});

test('re-running the seed with a new password resets the demo accounts to it', async () => {
  await seedBasic({ password: 'NewDemo@Pass2' });
  const login = (password) =>
    request(app).post('/api/auth/login').send({ email: 'reception@gomticare.test', password });
  expect((await login(PASSWORD)).status).toBe(401);
  expect((await login('NewDemo@Pass2')).status).toBe(200);
});
