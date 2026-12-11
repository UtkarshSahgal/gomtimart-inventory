const {
  loginAs,
  seedBasic,
  PASSWORD,
  openSlot,
  pastSlot,
  newKey,
  book,
  demoPatientId,
  otherPatientId,
  userId,
} = require('./helpers');
const { Slot } = require('../src/modules/slots/slot.model');
const { Appointment } = require('../src/modules/appointments/appointment.model');

beforeEach(() => seedBasic({ password: PASSWORD }));

const post = (agent, body, key = newKey()) => agent.post('/api/appointments').set('Idempotency-Key', key).send(body);

describe('doctors and slots', () => {
  test('anyone logged in can list doctors with their specialty', async () => {
    const res = await (await loginAs('PATIENT')).get('/api/doctors');
    expect(res.status).toBe(200);
    expect(res.body.items.map((d) => d.specialty)).toEqual(
      expect.arrayContaining(['General Physician', 'Paediatrician', 'Dermatologist']),
    );
    expect(res.body.items[0].passwordHash).toBeUndefined();
  });

  test('slots for a doctor and day come back in time order with a booked flag, and never show who booked', async () => {
    const reception = await loginAs('RECEPTIONIST');
    const slotId = await openSlot();
    await book({ slotId });
    const slot = await Slot.findById(slotId).lean();
    const day = new Date(slot.startsAt.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10); // IST date

    const res = await reception.get(`/api/slots?doctor=${slot.doctor}&date=${day}`);
    expect(res.status).toBe(200);
    const times = res.body.items.map((s) => new Date(s.startsAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    const mine = res.body.items.find((s) => s._id === slotId);
    expect(mine.isBooked).toBe(true);
    expect(mine.patient).toBeUndefined();
  });

  test('the day summary counts free future slots per clinic day, and drops when a slot is booked', async () => {
    const patient = await loginAs('PATIENT');
    const doctor = await userId('DOCTOR');
    const before = (await patient.get(`/api/slots/summary?doctor=${doctor}`)).body.items;
    expect(before.length).toBeGreaterThan(0);
    expect(before.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.free >= 0)).toBe(true);

    const slotId = await openSlot();
    const day = new Date((await Slot.findById(slotId).lean()).startsAt.getTime() + 330 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    await book({ slotId });
    const after = (await patient.get(`/api/slots/summary?doctor=${doctor}`)).body.items;
    expect(after.find((d) => d.date === day).free).toBe(before.find((d) => d.date === day).free - 1);
  });

  test('slot listing validates the date format', async () => {
    const res = await (await loginAs('PATIENT')).get(`/api/slots?doctor=${await userId('DOCTOR')}&date=11-12-2026`);
    expect(res.status).toBe(400);
  });
});

describe('booking', () => {
  test('the receptionist books an open slot for a patient: 201, slot marked booked', async () => {
    const slotId = await openSlot();
    const res = await post(await loginAs('RECEPTIONIST'), {
      slotId,
      patientId: await otherPatientId(),
      reason: 'Skin rash',
    });
    expect(res.status).toBe(201);
    expect(res.body.appointment).toMatchObject({ status: 'BOOKED', reason: 'Skin rash' });
    expect(res.body.appointment.appointmentNo).toMatch(/^APT-\d{8}-[0-9A-F]{6}$/);
    expect((await Slot.findById(slotId).lean()).isBooked).toBe(true);
  });

  test('a patient always books for themselves, even if the body names someone else', async () => {
    const res = await post(await loginAs('PATIENT'), { slotId: await openSlot(), patientId: await otherPatientId() });
    expect(res.status).toBe(201);
    expect(res.body.appointment.patient._id).toBe(await demoPatientId());
  });

  test('the receptionist must say which patient the booking is for', async () => {
    const res = await post(await loginAs('RECEPTIONIST'), { slotId: await openSlot() });
    expect(res.status).toBe(400);
  });

  test('a doctor cannot book appointments', async () => {
    const res = await post(await loginAs('DOCTOR'), { slotId: await openSlot(), patientId: await demoPatientId() });
    expect(res.status).toBe(403);
  });

  test('booking a taken slot is 409 SLOT_TAKEN', async () => {
    const slotId = await openSlot();
    await book({ slotId });
    const res = await post(await loginAs('RECEPTIONIST'), { slotId, patientId: await otherPatientId() });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLOT_TAKEN');
  });

  test('booking a slot in the past is 400 SLOT_IN_PAST', async () => {
    const res = await post(await loginAs('PATIENT'), { slotId: await pastSlot() });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SLOT_IN_PAST');
  });

  test('unknown slot or patient is 404', async () => {
    const reception = await loginAs('RECEPTIONIST');
    const ghost = '64b000000000000000000000';
    expect((await post(reception, { slotId: ghost, patientId: await demoPatientId() })).status).toBe(404);
    expect((await post(reception, { slotId: await openSlot(), patientId: ghost })).status).toBe(404);
  });

  test('a missing Idempotency-Key is rejected', async () => {
    const res = await (await loginAs('PATIENT')).post('/api/appointments').send({ slotId: await openSlot() });
    expect(res.status).toBe(400);
  });

  test('retrying with the same Idempotency-Key replays the booking instead of failing as taken', async () => {
    const agent = await loginAs('PATIENT');
    const body = { slotId: await openSlot(), reason: 'Check-up' };
    const first = await post(agent, body, 'same-key-123');
    const again = await post(agent, body, 'same-key-123');
    expect(first.status).toBe(201);
    expect(again.status).toBe(201);
    expect(again.headers['idempotent-replayed']).toBe('true');
    expect(again.body.appointment._id).toBe(first.body.appointment._id);
    expect(await Appointment.countDocuments()).toBe(1);
  });

  test('a reason longer than 200 characters is rejected', async () => {
    const res = await post(await loginAs('PATIENT'), { slotId: await openSlot(), reason: 'x'.repeat(201) });
    expect(res.status).toBe(400);
  });
});

describe('appointment status changes', () => {
  test('arrive, then a second arrive is 409', async () => {
    const appt = await book();
    const reception = await loginAs('RECEPTIONIST');
    const res = await reception.post(`/api/appointments/${appt._id}/arrive`);
    expect(res.status).toBe(200);
    expect(res.body.appointment.status).toBe('ARRIVED');
    expect((await reception.post(`/api/appointments/${appt._id}/arrive`)).status).toBe(409);
  });

  test('no-show is recorded and keeps the slot taken', async () => {
    const appt = await book();
    const res = await (await loginAs('RECEPTIONIST')).post(`/api/appointments/${appt._id}/no-show`);
    expect(res.body.appointment.status).toBe('NO_SHOW');
    expect((await Slot.findById(appt.slot).lean()).isBooked).toBe(true);
  });

  test('cancelling frees the slot so someone else can book it', async () => {
    const slotId = await openSlot();
    const appt = await book({ slotId });
    const reception = await loginAs('RECEPTIONIST');
    const res = await reception.post(`/api/appointments/${appt._id}/cancel`);
    expect(res.body.appointment.status).toBe('CANCELLED');
    expect((await Slot.findById(slotId).lean()).isBooked).toBe(false);
    expect((await post(reception, { slotId, patientId: await otherPatientId() })).status).toBe(201);
  });

  test('a patient can cancel their own booking but not someone else’s', async () => {
    const patient = await loginAs('PATIENT');
    const mine = await book({ patientId: await demoPatientId() });
    const theirs = await book({ patientId: await otherPatientId() });
    expect((await patient.post(`/api/appointments/${mine._id}/cancel`)).status).toBe(200);
    expect((await patient.post(`/api/appointments/${theirs._id}/cancel`)).status).toBe(403);
  });

  test('a patient cannot mark themselves as arrived', async () => {
    const appt = await book();
    expect((await (await loginAs('PATIENT')).post(`/api/appointments/${appt._id}/arrive`)).status).toBe(403);
  });

  test('an arrived appointment can no longer be cancelled', async () => {
    const appt = await book();
    const reception = await loginAs('RECEPTIONIST');
    await reception.post(`/api/appointments/${appt._id}/arrive`).expect(200);
    const res = await reception.post(`/api/appointments/${appt._id}/cancel`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
  });

  test('arrive and cancel racing each other: exactly one wins', async () => {
    const appt = await book();
    const reception = await loginAs('RECEPTIONIST');
    const [a, b] = await Promise.all([
      reception.post(`/api/appointments/${appt._id}/arrive`),
      reception.post(`/api/appointments/${appt._id}/cancel`),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });
});

describe('listing appointments', () => {
  test('each role sees only what it should', async () => {
    await book({ patientId: await demoPatientId() });
    await book({ patientId: await otherPatientId(), slotId: await openSlot('OTHER_DOCTOR') });

    const all = await (await loginAs('RECEPTIONIST')).get('/api/appointments');
    const doctor = await (await loginAs('DOCTOR')).get('/api/appointments');
    const patient = await (await loginAs('PATIENT')).get('/api/appointments');

    expect(all.body.items).toHaveLength(2);
    expect(doctor.body.items).toHaveLength(1);
    expect(doctor.body.items[0].doctor._id).toBe(await userId('DOCTOR'));
    expect(patient.body.items).toHaveLength(1);
    expect(patient.body.items[0].patient._id).toBe(await demoPatientId());
  });

  test('status filter works and rejects unknown statuses', async () => {
    const appt = await book();
    const reception = await loginAs('RECEPTIONIST');
    await reception.post(`/api/appointments/${appt._id}/cancel`).expect(200);
    expect((await reception.get('/api/appointments?status=CANCELLED')).body.items).toHaveLength(1);
    expect((await reception.get('/api/appointments?status=BOOKED')).body.items).toHaveLength(0);
    expect((await reception.get('/api/appointments?status=LOST')).status).toBe(400);
  });
});
