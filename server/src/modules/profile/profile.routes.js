const express = require('express');
const { z } = require('zod');
const { AppError } = require('../../utils/AppError');
const { ROLES } = require('../../config/constants');
const { User } = require('../users/user.model');
const { Patient } = require('../patients/patient.model');
const { runInTransaction } = require('../../utils/transaction');

const router = express.Router();

const name = z.string().trim().min(2).max(100);
const phone = z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number');
// .strict(): role, email or any unknown field in the request is refused, not silently ignored.
const staffBody = z.object({ name, phone }).partial().strict();
const patientBody = z
  .object({
    name,
    phone,
    age: z.number().int().min(0).max(120),
    weightKg: z.number().min(1).max(400),
    heightCm: z.number().min(30).max(260),
  })
  .partial()
  .strict();

const PATIENT_FIELDS = 'name phone age gender weightKg heightCm';

async function readProfile(user) {
  const account = await User.findById(user.id).select('name email role phone specialty patient').lean();
  if (!account) throw new AppError(401, 'UNAUTHENTICATED', 'Account no longer exists');
  const base = { name: account.name, email: account.email, role: account.role, specialty: account.specialty ?? null };
  if (user.role !== ROLES.PATIENT) return { ...base, phone: account.phone ?? null };
  const file = await Patient.findById(user.patientId).select(PATIENT_FIELDS).lean();
  return { ...base, ...file, _id: undefined };
}

router.get('/', async (req, res) => {
  res.json({ profile: await readProfile(req.user) });
});

router.patch('/', async (req, res) => {
  const isPatient = req.user.role === ROLES.PATIENT;
  const changes = (isPatient ? patientBody : staffBody).parse(req.body ?? {});
  if (isPatient) {
    // Patient file and login account carry the same name: both change or neither does.
    await runInTransaction(async (session) => {
      try {
        await Patient.updateOne({ _id: req.user.patientId }, { $set: changes }, { runValidators: true, session });
      } catch (err) {
        if (err?.code === 11000) throw new AppError(409, 'PHONE_TAKEN', 'Another patient already uses this number');
        throw err;
      }
      if (changes.name) await User.updateOne({ _id: req.user.id }, { $set: { name: changes.name } }, { session });
    });
  } else {
    // Staff names appear on bookings and receipts, so two staff members may not share one.
    if (changes.name) {
      const clash = await User.exists({ _id: { $ne: req.user.id }, role: { $ne: ROLES.PATIENT }, name: changes.name });
      if (clash) throw new AppError(409, 'NAME_TAKEN', 'Another staff member already uses this name');
    }
    await User.updateOne({ _id: req.user.id }, { $set: changes }, { runValidators: true });
  }
  res.json({ profile: await readProfile(req.user) });
});

module.exports = router;
