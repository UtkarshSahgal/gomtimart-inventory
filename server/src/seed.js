// Usage: npm run seed  (reads MONGODB_URI and SEED_PASSWORD from server/.env)
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const { BOOKING_WINDOW_DAYS, CONSULTATION_FEES, DEFAULT_FEE } = require('./config/constants');
const { seedBasic, PATIENTS } = require('./seedData');
const { clinicDay, clinicInstant, addDays, weekday } = require('./utils/clinicTime');
const { slotTimes } = require('./modules/slots/slot.service');
const { User } = require('./modules/users/user.model');
const { Patient } = require('./modules/patients/patient.model');
const { Slot } = require('./modules/slots/slot.model');
const { Appointment } = require('./modules/appointments/appointment.model');
const { VisitRecord } = require('./modules/records/visitRecord.model');
const { Payment } = require('./modules/payments/payment.model');

// Made-up but realistic past visits: [patient index, doctor email, days ago, symptoms, diagnosis, prescription]
const PAST_VISITS = [
  [
    0,
    'dr.mehra',
    54,
    'Sore throat, mild fever',
    'Acute pharyngitis',
    'Azithromycin 500mg once daily for 3 days; warm salt gargles',
  ],
  [
    0,
    'dr.siddiqui',
    31,
    'Itchy red patches on forearm',
    'Contact dermatitis',
    'Hydrocortisone 1% cream twice daily for 7 days',
  ],
  [0, 'dr.mehra', 9, 'Fever for 2 days, body ache', 'Viral fever', 'Paracetamol 650mg when needed; fluids and rest'],
  [
    1,
    'dr.mehra',
    40,
    'Headaches, BP 150/95',
    'Stage 1 hypertension',
    'Amlodipine 5mg once daily; reduce salt; recheck in 4 weeks',
  ],
  [
    1,
    'dr.mehra',
    12,
    'BP review, BP 134/86',
    'Hypertension, improving',
    'Continue Amlodipine 5mg; walk 30 minutes daily',
  ],
  [2, 'dr.siddiqui', 22, 'Acne on cheeks', 'Acne vulgaris (moderate)', 'Adapalene 0.1% gel at night; gentle face wash'],
  [
    3,
    'dr.mehra',
    45,
    'Tiredness, frequent thirst',
    'Type 2 diabetes (new)',
    'Metformin 500mg twice daily after meals; diet chart given',
  ],
  [
    3,
    'dr.mehra',
    15,
    'Diabetes review, fasting sugar 132',
    'Type 2 diabetes, improving',
    'Continue Metformin; HbA1c test in 3 months',
  ],
  [4, 'dr.saxena', 28, 'Cough and runny nose', 'Common cold', 'Saline nasal drops; honey with warm water'],
  [4, 'dr.saxena', 6, 'Ear pain, fever', 'Acute otitis media', 'Amoxicillin syrup 250mg three times daily for 7 days'],
  [
    5,
    'dr.mehra',
    33,
    'Knee pain while climbing stairs',
    'Osteoarthritis of the knee',
    'Paracetamol 500mg when needed; knee exercises',
  ],
  [
    6,
    'dr.siddiqui',
    18,
    'Dandruff and scalp itching',
    'Seborrhoeic dermatitis',
    'Ketoconazole 2% shampoo twice a week',
  ],
  [7, 'dr.mehra', 26, 'Acidity after meals', 'Gastritis', 'Pantoprazole 40mg before breakfast for 14 days'],
  // Dr. Saxena (Paediatrician): Aarav Singh, 7
  [
    4,
    'dr.saxena',
    70,
    'Fever, itchy blisters on chest and back',
    'Chickenpox (varicella)',
    'Calamine lotion; Paracetamol syrup 250mg/5ml, 7.5ml when feverish; stay home until all blisters crust',
  ],
  [
    4,
    'dr.saxena',
    57,
    'Wheezing and dry cough at night',
    'Mild intermittent asthma',
    'Salbutamol inhaler with spacer, 2 puffs when wheezy; review in 4 weeks',
  ],
  [
    4,
    'dr.saxena',
    44,
    'Loose stools 5 times a day, mild dehydration',
    'Acute gastroenteritis',
    'ORS after every loose stool; Zinc 20mg once daily for 14 days',
  ],
  [
    4,
    'dr.saxena',
    35,
    'Asthma review, no night cough for 3 weeks',
    'Mild intermittent asthma, controlled',
    'Continue Salbutamol when needed; spacer technique checked',
  ],
  [
    4,
    'dr.saxena',
    13,
    'Itchy scalp, lice seen by parent',
    'Head lice (pediculosis capitis)',
    'Permethrin 1% lotion, repeat after 7 days; fine-tooth comb daily',
  ],
  // Dr. Siddiqui (Dermatologist)
  [
    1,
    'dr.siddiqui',
    58,
    'Itchy raised welts after eating prawns',
    'Acute urticaria',
    'Cetirizine 10mg once daily for 5 days; avoid prawns',
  ],
  [
    5,
    'dr.siddiqui',
    47,
    'Dry, cracked, itchy skin on shins',
    'Asteatotic eczema',
    'Emollient cream twice daily after bath; Mometasone 0.1% cream on red patches for 7 days',
  ],
  [
    7,
    'dr.siddiqui',
    39,
    'Ring-shaped itchy rash on waist',
    'Tinea corporis',
    'Luliconazole 1% cream twice daily for 4 weeks; keep the area dry',
  ],
  [
    6,
    'dr.siddiqui',
    26,
    'Painful boil on back of neck',
    'Furuncle',
    'Mupirocin 2% ointment three times daily; warm compresses',
  ],
  [
    2,
    'dr.siddiqui',
    8,
    'Acne review, fewer new spots',
    'Acne vulgaris, improving',
    'Continue Adapalene 0.1% gel at night; add Benzoyl peroxide 2.5% face wash in the morning',
  ],
];

const appointmentNo = (at) =>
  `APT-${at.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

// Nearest past working day `daysAgo` back (the clinic is closed on Sundays).
function pastWorkingDay(daysAgo) {
  let day = addDays(clinicDay(), -daysAgo);
  if (weekday(day) === 0) day = addDays(day, -1);
  return day;
}

async function seedHistory() {
  if (await VisitRecord.exists({})) return console.log('Visit records already exist, skipping history');
  const reception = await User.findOne({ role: 'RECEPTIONIST' }).lean();
  const doctors = new Map((await User.find({ role: 'DOCTOR' }).lean()).map((d) => [d.email.split('@')[0], d]));
  const patients = await Patient.find({ phone: { $in: PATIENTS.map((p) => p.phone) } }).lean();
  const patientAt = (i) => patients.find((p) => p.phone === PATIENTS[i].phone);

  const records = [];
  for (const [pi, doctorKey, daysAgo, symptoms, diagnosis, prescription] of PAST_VISITS) {
    const doctor = doctors.get(doctorKey);
    const patient = patientAt(pi);
    const day = pastWorkingDay(daysAgo);
    const times = slotTimes(day);
    const startsAt = clinicInstant(day, times[(pi * 3 + daysAgo) % times.length]);
    const slot = await Slot.findOneAndUpdate(
      { doctor: doctor._id, startsAt },
      { $set: { isBooked: true } },
      { upsert: true, returnDocument: 'after' },
    );
    const appointment = await Appointment.create({
      appointmentNo: appointmentNo(startsAt),
      slot: slot._id,
      doctor: doctor._id,
      patient: patient._id,
      startsAt,
      reason: symptoms,
      status: 'COMPLETED',
      active: true,
      history: [
        { status: 'BOOKED', at: new Date(startsAt.getTime() - 2 * 86400000), by: reception._id },
        { status: 'ARRIVED', at: startsAt, by: reception._id },
        { status: 'COMPLETED', at: new Date(startsAt.getTime() + 15 * 60000), by: doctor._id },
      ],
      bookedBy: reception._id,
    });
    const writtenAt = new Date(startsAt.getTime() + 15 * 60000);
    records.push({
      patient: patient._id,
      doctor: doctor._id,
      appointment: appointment._id,
      symptoms,
      diagnosis,
      prescription,
      isCorrection: false,
      createdAt: writtenAt,
      updatedAt: writtenAt,
    });
  }
  // Raw driver insert keeps the back-dated createdAt values (Mongoose timestamps would overwrite them).
  await VisitRecord.collection.insertMany(records);
  console.log(`Inserted ${records.length} past visits with records`);
}

// A few bookings on the next working day so the reception queue and doctor's day are not empty.
async function seedUpcoming() {
  if (await Appointment.exists({ status: 'BOOKED' })) return console.log('Upcoming bookings exist, skipping');
  const reception = await User.findOne({ role: 'RECEPTIONIST' }).lean();
  const mehra = await User.findOne({ email: 'dr.mehra@gomticare.test' }).lean();
  const patients = await Patient.find().sort({ phone: 1 }).lean();
  const slots = await Slot.find({ doctor: mehra._id, isBooked: false, startsAt: { $gt: new Date() } })
    .sort({ startsAt: 1 })
    .limit(4)
    .lean();
  const reasons = ['Follow-up: viral fever', 'BP check', 'Diabetes review', 'Stomach pain'];
  for (const [i, slot] of slots.entries()) {
    await Slot.updateOne({ _id: slot._id }, { isBooked: true });
    await Appointment.create({
      appointmentNo: appointmentNo(slot.startsAt),
      slot: slot._id,
      doctor: mehra._id,
      patient: patients[[0, 1, 3, 7][i]]._id,
      startsAt: slot.startsAt,
      reason: reasons[i],
      status: 'BOOKED',
      active: true,
      history: [{ status: 'BOOKED', at: new Date(), by: reception._id }],
      bookedBy: reception._id,
    });
  }
  console.log(`Booked ${slots.length} upcoming appointments`);
}

// Every completed visit was paid for at the desk. Runs on its own, so an already-seeded database gets payments too.
async function seedPayments() {
  if (await Payment.exists({})) return console.log('Payments exist, skipping');
  const reception = await User.findOne({ role: 'RECEPTIONIST' }).lean();
  const visits = await Appointment.find({ status: 'COMPLETED' }).populate('doctor', 'specialty').lean();
  const methods = ['UPI', 'CASH', 'CARD'];
  const payments = visits.map((v, i) => {
    const paidAt = new Date(v.startsAt.getTime() + 20 * 60000);
    return {
      receiptNo: `RCT-${paidAt.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      kind: 'PAYMENT',
      appointment: v._id,
      patient: v.patient,
      doctor: v.doctor._id,
      amount: CONSULTATION_FEES[v.doctor.specialty] ?? DEFAULT_FEE,
      method: methods[i % methods.length],
      recordedBy: reception._id,
      createdAt: paidAt,
      updatedAt: paidAt,
    };
  });
  // Raw driver insert keeps the back-dated createdAt values, as for visit records.
  if (payments.length) await Payment.collection.insertMany(payments);
  console.log(`Inserted ${payments.length} past payments`);
}

async function main() {
  const { MONGODB_URI, SEED_PASSWORD, NODE_ENV } = process.env;
  if (!MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (NODE_ENV === 'production' && !SEED_PASSWORD) throw new Error('SEED_PASSWORD is required in production');
  if (SEED_PASSWORD && SEED_PASSWORD.length < 8) throw new Error('SEED_PASSWORD must be at least 8 characters');

  await connectDB(MONGODB_URI);
  await mongoose.connection.syncIndexes();
  await seedBasic({ password: SEED_PASSWORD || 'Password@123', slotDays: BOOKING_WINDOW_DAYS });
  await seedHistory();
  await seedUpcoming();
  await seedPayments();
  console.log('Seed complete');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
