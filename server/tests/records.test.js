const {
  loginAs,
  seedBasic,
  PASSWORD,
  newKey,
  book,
  arrivedAppointment,
  openSlot,
  demoPatientId,
  otherPatientId,
  NOTES,
} = require('./helpers');
const { VisitRecord } = require('../src/modules/records/visitRecord.model');

beforeEach(() => seedBasic({ password: PASSWORD }));

const writeNotes = (agent, apptId, body = NOTES, key = newKey()) =>
  agent.post(`/api/appointments/${apptId}/record`).set('Idempotency-Key', key).send(body);

describe('writing visit notes', () => {
  test('the doctor writes notes for an arrived patient: record saved, appointment completed', async () => {
    const appt = await arrivedAppointment();
    const res = await writeNotes(await loginAs('DOCTOR'), appt._id, { ...NOTES, followUpDate: '2027-01-15' });
    expect(res.status).toBe(201);
    expect(res.body.record).toMatchObject({ diagnosis: 'Viral fever', isCorrection: false });
    expect(res.body.appointment.status).toBe('COMPLETED');
  });

  test('notes need an arrived appointment: a booked one is 409', async () => {
    const appt = await book();
    const res = await writeNotes(await loginAs('DOCTOR'), appt._id);
    expect(res.status).toBe(409);
  });

  test('a doctor cannot write notes for another doctor’s appointment', async () => {
    const appt = await arrivedAppointment({ slotId: await openSlot('OTHER_DOCTOR') });
    expect((await writeNotes(await loginAs('DOCTOR'), appt._id)).status).toBe(403);
  });

  test('receptionists and patients cannot write notes', async () => {
    const appt = await arrivedAppointment();
    expect((await writeNotes(await loginAs('RECEPTIONIST'), appt._id)).status).toBe(403);
    expect((await writeNotes(await loginAs('PATIENT'), appt._id)).status).toBe(403);
  });

  test('notes for one appointment can only be written once', async () => {
    const appt = await arrivedAppointment();
    const doctor = await loginAs('DOCTOR');
    await writeNotes(doctor, appt._id).expect(201);
    expect((await writeNotes(doctor, appt._id)).status).toBe(409);
    expect(await VisitRecord.countDocuments()).toBe(1);
  });

  test('diagnosis is required and the follow-up date must be a real date', async () => {
    const appt = await arrivedAppointment();
    const doctor = await loginAs('DOCTOR');
    expect((await writeNotes(doctor, appt._id, { ...NOTES, diagnosis: '' })).status).toBe(400);
    expect((await writeNotes(doctor, appt._id, { ...NOTES, followUpDate: 'soon' })).status).toBe(400);
  });
});

describe('reading past records (privacy)', () => {
  async function completedVisitFor(patientId) {
    const appt = await arrivedAppointment({ patientId });
    await writeNotes(await loginAs('DOCTOR'), appt._id).expect(201);
  }

  test('a patient reads their own history', async () => {
    const me = await demoPatientId();
    await completedVisitFor(me);
    const res = await (await loginAs('PATIENT')).get(`/api/patients/${me}/records`);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].doctor.name).toBe('Dr. Anjali Mehra');
  });

  test('a patient cannot read another patient’s history', async () => {
    const other = await otherPatientId();
    await completedVisitFor(other);
    expect((await (await loginAs('PATIENT')).get(`/api/patients/${other}/records`)).status).toBe(403);
  });

  test('the receptionist cannot read medical records at all', async () => {
    const me = await demoPatientId();
    await completedVisitFor(me);
    const res = await (await loginAs('RECEPTIONIST')).get(`/api/patients/${me}/records`);
    expect(res.status).toBe(403);
  });

  test('a doctor reads records only for patients they have seen', async () => {
    const me = await demoPatientId();
    await completedVisitFor(me);
    expect((await (await loginAs('DOCTOR')).get(`/api/patients/${me}/records`)).status).toBe(200);
    const saxena = await loginAs('OTHER_DOCTOR');
    expect((await saxena.get(`/api/patients/${me}/records`)).status).toBe(403);
    expect((await saxena.get('/api/patients')).body.items).toEqual([]);
  });

  test('a cancelled booking does not give a doctor access to the patient’s history', async () => {
    const me = await demoPatientId();
    await completedVisitFor(me); // history written by Dr. Mehra
    const appt = await book({ slotId: await openSlot('OTHER_DOCTOR'), patientId: me });
    await (await loginAs('RECEPTIONIST')).post(`/api/appointments/${appt._id}/cancel`).expect(200);
    // Dr. Saxena never saw this patient; the cancelled booking alone must not open the file.
    expect((await (await loginAs('OTHER_DOCTOR')).get(`/api/patients/${me}/records`)).status).toBe(403);
  });

  test('a doctor’s patient list holds only their own patients', async () => {
    await completedVisitFor(await demoPatientId());
    const res = await (await loginAs('DOCTOR')).get('/api/patients');
    expect(res.body.items.map((p) => p._id)).toEqual([await demoPatientId()]);
    const other = await (await loginAs('OTHER_DOCTOR')).get('/api/patients');
    expect(other.body.items).toEqual([]);
  });

  test('the receptionist’s patient list has contact details but no medical data', async () => {
    const res = await (await loginAs('RECEPTIONIST')).get('/api/patients');
    expect(res.body.items.length).toBeGreaterThan(5);
    expect(res.body.items[0]).toHaveProperty('phone');
    expect(res.body.items[0]).not.toHaveProperty('records');
  });
});

describe('corrections', () => {
  async function firstRecord() {
    const appt = await arrivedAppointment();
    const res = await writeNotes(await loginAs('DOCTOR'), appt._id);
    return res.body.record;
  }

  test('the doctor who wrote a record can add a correction; the original stays untouched', async () => {
    const original = await firstRecord();
    const res = await (
      await loginAs('DOCTOR')
    )
      .post(`/api/records/${original._id}/correction`)
      .set('Idempotency-Key', newKey())
      .send({ ...NOTES, diagnosis: 'Dengue (NS1 positive)', correctionReason: 'Lab report came back' });
    expect(res.status).toBe(201);
    expect(res.body.record).toMatchObject({ isCorrection: true, corrects: original._id });
    expect((await VisitRecord.findById(original._id).lean()).diagnosis).toBe('Viral fever');
  });

  test('a correction needs a reason, and only the original author may correct', async () => {
    const original = await firstRecord();
    const url = `/api/records/${original._id}/correction`;
    const noReason = await (await loginAs('DOCTOR')).post(url).set('Idempotency-Key', newKey()).send(NOTES);
    expect(noReason.status).toBe(400);
    const otherDoctor = await (
      await loginAs('OTHER_DOCTOR')
    )
      .post(url)
      .set('Idempotency-Key', newKey())
      .send({ ...NOTES, correctionReason: 'I disagree' });
    expect(otherDoctor.status).toBe(403);
  });
});
