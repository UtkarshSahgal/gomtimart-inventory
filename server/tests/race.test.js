const { loginAs, seedBasic, PASSWORD, openSlot, newKey, PATIENTS } = require('./helpers');
const { Patient } = require('../src/modules/patients/patient.model');
const { Appointment } = require('../src/modules/appointments/appointment.model');
const { Slot } = require('../src/modules/slots/slot.model');

beforeEach(() => seedBasic({ password: PASSWORD }));

// The core promise of the system: one slot can never be booked twice, even under a burst of requests.
test('10 patients booking the same slot at the same moment: exactly 1 succeeds', async () => {
  const reception = await loginAs('RECEPTIONIST');
  const slotId = await openSlot();
  const patients = await Patient.find({ name: { $in: PATIENTS.map((p) => p.name) } }).lean();

  const results = await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      reception
        .post('/api/appointments')
        .set('Idempotency-Key', newKey())
        .send({ slotId, patientId: patients[i % patients.length]._id.toString() }),
    ),
  );

  const statuses = results.map((r) => r.status);
  expect(statuses.filter((s) => s === 201)).toHaveLength(1);
  expect(statuses.filter((s) => s === 409)).toHaveLength(9);
  expect(await Appointment.countDocuments({ slot: slotId })).toBe(1);
  expect((await Slot.findById(slotId).lean()).isBooked).toBe(true);
});

test('the database itself refuses a second live appointment for one slot (second layer of defence)', async () => {
  const reception = await loginAs('RECEPTIONIST');
  const slotId = await openSlot();
  const patient = await Patient.findOne().lean();
  await reception
    .post('/api/appointments')
    .set('Idempotency-Key', newKey())
    .send({ slotId, patientId: patient._id.toString() })
    .expect(201);

  const first = await Appointment.findOne({ slot: slotId }).lean();
  const copy = { ...first, appointmentNo: `${first.appointmentNo}-X` };
  delete copy._id;
  await expect(Appointment.create(copy)).rejects.toMatchObject({
    code: 11000,
  });
});
