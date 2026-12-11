const request = require('supertest');
const { createApp } = require('../src/app');
const { seedBasic, USERS, PATIENTS } = require('../src/seedData');
const { Slot } = require('../src/modules/slots/slot.model');
const { User } = require('../src/modules/users/user.model');
const { Patient } = require('../src/modules/patients/patient.model');

const app = createApp();
const PASSWORD = 'Password@123';

const EMAILS = {
  RECEPTIONIST: 'reception@gomticare.test',
  DOCTOR: 'dr.mehra@gomticare.test',
  OTHER_DOCTOR: 'dr.saxena@gomticare.test',
  PATIENT: 'patient@gomticare.test',
};

// Returns a supertest agent logged in as the given demo account.
async function loginAs(who) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email: EMAILS[who], password: PASSWORD });
  if (res.status !== 200) throw new Error(`login as ${who} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

const userId = async (who) => (await User.findOne({ email: EMAILS[who] }).lean())._id.toString();

// The patient linked to the demo patient account (Priya Sharma).
const demoPatientId = async () => (await User.findOne({ email: EMAILS.PATIENT }).lean()).patient.toString();

// Any other seeded patient (not the demo patient account).
const otherPatientId = async () => (await Patient.findOne({ name: PATIENTS[1].name }).lean())._id.toString();

// An open future slot for a doctor (Dr. Mehra by default).
async function openSlot(who = 'DOCTOR') {
  const doctor = await userId(who);
  const slot = await Slot.findOne({ doctor, isBooked: false, startsAt: { $gt: new Date() } })
    .sort({ startsAt: 1 })
    .lean();
  return slot._id.toString();
}

async function pastSlot(who = 'DOCTOR') {
  const doctor = await userId(who);
  const [slot] = await Slot.create([{ doctor, startsAt: new Date(Date.now() - 24 * 60 * 60 * 1000) }]);
  return slot._id.toString();
}

let keyCounter = 0;
const newKey = () => `test-key-${Date.now()}-${++keyCounter}`;

// Books a slot as the receptionist and returns the appointment.
async function book({ slotId, patientId, as } = {}) {
  const agent = as ?? (await loginAs('RECEPTIONIST'));
  const res = await agent
    .post('/api/appointments')
    .set('Idempotency-Key', newKey())
    .send({ slotId: slotId ?? (await openSlot()), patientId: patientId ?? (await demoPatientId()), reason: 'Fever' });
  if (res.status !== 201) throw new Error(`booking failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.appointment;
}

// Books and checks the patient in, ready for the doctor to write notes.
async function arrivedAppointment(opts) {
  const appt = await book(opts);
  const reception = await loginAs('RECEPTIONIST');
  await reception.post(`/api/appointments/${appt._id}/arrive`).expect(200);
  return appt;
}

const NOTES = { symptoms: 'Fever for 2 days', diagnosis: 'Viral fever', prescription: 'Paracetamol 500mg twice a day' };

module.exports = {
  app,
  PASSWORD,
  EMAILS,
  USERS,
  PATIENTS,
  seedBasic,
  loginAs,
  userId,
  demoPatientId,
  otherPatientId,
  openSlot,
  pastSlot,
  newKey,
  book,
  arrivedAppointment,
  NOTES,
};
