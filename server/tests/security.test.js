const request = require('supertest');
const { app, seedBasic, PASSWORD, loginAs, newKey, openSlot, demoPatientId } = require('./helpers');

beforeEach(() => seedBasic({ password: PASSWORD }));

describe('cross-site request protection', () => {
  test('a write from another website is refused, even with a valid session', async () => {
    const reception = await loginAs('RECEPTIONIST');
    const res = await reception
      .post('/api/appointments')
      .set('Origin', 'https://evil.example')
      .set('Idempotency-Key', newKey())
      .send({ slotId: await openSlot(), patientId: await demoPatientId() });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CROSS_SITE_REQUEST');
  });

  test('a write from the app’s own origin goes through', async () => {
    const reception = await loginAs('RECEPTIONIST');
    const res = await reception
      .post('/api/appointments')
      .set('Host', 'clinic.test')
      .set('Origin', 'https://clinic.test')
      .set('Idempotency-Key', newKey())
      .send({ slotId: await openSlot(), patientId: await demoPatientId() });
    expect(res.status).toBe(201);
  });

  test('reads are not affected', async () => {
    const reception = await loginAs('RECEPTIONIST');
    expect((await reception.get('/api/doctors').set('Origin', 'https://evil.example')).status).toBe(200);
  });

  test('login from another website is refused', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'reception@gomticare.test', password: PASSWORD });
    expect(res.status).toBe(403);
  });
});

describe('security headers', () => {
  test('the API sends the standard hardening headers and hides the framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('no CORS headers: other websites cannot read API responses', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('session cookie', () => {
  test('is httpOnly and SameSite=Lax', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'reception@gomticare.test', password: PASSWORD });
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
  });
});
