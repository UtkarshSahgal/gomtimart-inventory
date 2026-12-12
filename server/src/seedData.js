const { ROLES } = require('./config/constants');
const { User } = require('./modules/users/user.model');
const { Patient } = require('./modules/patients/patient.model');
const { hashPassword } = require('./modules/auth/auth.service');
const { ensureSlots } = require('./modules/slots/slot.service');

// All names and phone numbers are made up for the demo.
const PATIENTS = [
  { name: 'Priya Sharma', phone: '9000000001', age: 29, gender: 'F' },
  { name: 'Amit Verma', phone: '9000000002', age: 41, gender: 'M' },
  { name: 'Sana Qureshi', phone: '9000000003', age: 35, gender: 'F' },
  { name: 'Rakesh Tiwari', phone: '9000000004', age: 58, gender: 'M' },
  { name: 'Aarav Singh', phone: '9000000005', age: 7, gender: 'M' },
  { name: 'Meera Pandey', phone: '9000000006', age: 66, gender: 'F' },
  { name: 'Kabir Rastogi', phone: '9000000007', age: 23, gender: 'M' },
  { name: 'Fatima Ansari', phone: '9000000008', age: 47, gender: 'F' },
];

const USERS = [
  { name: 'Reception Desk', email: 'reception@gomticare.test', role: ROLES.RECEPTIONIST },
  { name: 'Dr. Anjali Mehra', email: 'dr.mehra@gomticare.test', role: ROLES.DOCTOR, specialty: 'General Physician' },
  { name: 'Dr. Rahul Saxena', email: 'dr.saxena@gomticare.test', role: ROLES.DOCTOR, specialty: 'Paediatrician' },
  { name: 'Dr. Farah Siddiqui', email: 'dr.siddiqui@gomticare.test', role: ROLES.DOCTOR, specialty: 'Dermatologist' },
  { name: 'Priya Sharma', email: 'patient@gomticare.test', role: ROLES.PATIENT, patientPhone: '9000000001' },
];

// Idempotent: safe to run many times. Never overwrites existing data.
async function seedBasic({ password, slotDays = 3 }) {
  await Patient.bulkWrite(
    PATIENTS.map((p) => ({ updateOne: { filter: { phone: p.phone }, update: { $setOnInsert: p }, upsert: true } })),
  );
  const byPhone = new Map((await Patient.find().select('phone').lean()).map((p) => [p.phone, p._id]));

  const passwordHash = await hashPassword(password);
  await User.bulkWrite(
    USERS.map(({ patientPhone, ...u }) => ({
      updateOne: {
        filter: { email: u.email },
        // $set on the hash: re-running the seed resets the demo password to SEED_PASSWORD.
        update: {
          $setOnInsert: { ...u, ...(patientPhone && { patient: byPhone.get(patientPhone) }) },
          $set: { passwordHash },
        },
        upsert: true,
      },
    })),
  );
  await ensureSlots({ days: slotDays });
}

module.exports = { seedBasic, USERS, PATIENTS };
