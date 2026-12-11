const { seedBasic, PASSWORD, loginAs, demoPatientId, PATIENTS } = require('./helpers');

beforeEach(() => seedBasic({ password: PASSWORD }));

describe('profile', () => {
  test('a patient sees and edits name, phone, age, weight and height', async () => {
    const patient = await loginAs('PATIENT');
    const before = await patient.get('/api/profile');
    expect(before.status).toBe(200);
    expect(before.body.profile).toMatchObject({ name: 'Priya Sharma', phone: '9000000001', age: 29 });

    const res = await patient
      .patch('/api/profile')
      .send({ name: 'Priya S. Sharma', phone: '9876543210', age: 30, weightKg: 58.5, heightCm: 162 });
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject({ name: 'Priya S. Sharma', phone: '9876543210', weightKg: 58.5 });

    // The doctor’s side reads the same patient file.
    const me = await patient.get('/api/auth/me');
    expect(me.body.user.name).toBe('Priya S. Sharma');
    const list = await patient.get('/api/patients');
    expect(list.body.items[0]).toMatchObject({ _id: await demoPatientId(), heightCm: 162 });
  });

  test('staff edit only name and phone', async () => {
    const doctor = await loginAs('DOCTOR');
    const ok = await doctor.patch('/api/profile').send({ name: 'Dr. Anjali Mehra', phone: '9123456780' });
    expect(ok.status).toBe(200);
    expect(ok.body.profile).toMatchObject({ phone: '9123456780' });
    expect((await doctor.patch('/api/profile').send({ weightKg: 70 })).status).toBe(400);
  });

  test('role, email and unknown fields cannot be changed', async () => {
    const patient = await loginAs('PATIENT');
    expect((await patient.patch('/api/profile').send({ role: 'RECEPTIONIST' })).status).toBe(400);
    expect((await patient.patch('/api/profile').send({ email: 'x@y.test' })).status).toBe(400);
  });

  test('bad values are refused on the server', async () => {
    const patient = await loginAs('PATIENT');
    for (const body of [
      { phone: '12ab' },
      { age: -1 },
      { age: 200 },
      { weightKg: 0 },
      { heightCm: 400 },
      { name: '' },
    ]) {
      expect((await patient.patch('/api/profile').send(body)).status).toBe(400);
    }
  });

  test('a phone number another patient uses is refused', async () => {
    const res = await (await loginAs('PATIENT')).patch('/api/profile').send({ phone: PATIENTS[1].phone });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PHONE_TAKEN');
  });

  test('reception never sees weight or height', async () => {
    await (await loginAs('PATIENT')).patch('/api/profile').send({ weightKg: 60 });
    const { items } = (await (await loginAs('RECEPTIONIST')).get('/api/patients')).body;
    const priya = items.find((p) => p.phone === PATIENTS[0].phone);
    expect(priya).not.toHaveProperty('weightKg');
  });
});
