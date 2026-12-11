const crypto = require('node:crypto');
const { AppError } = require('../../utils/AppError');
const { ROLES, CONSULTATION_FEES, DEFAULT_FEE } = require('../../config/constants');
const { Appointment } = require('../appointments/appointment.model');
const { assertCanRead } = require('../records/record.service');
const { Payment } = require('./payment.model');

const POPULATE = { path: 'doctor', select: 'name specialty' };
// A visit can be paid for once the patient is at the clinic.
const PAYABLE = ['ARRIVED', 'COMPLETED'];

function newReceiptNo() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `RCT-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// The unique indexes turn a lost race into a duplicate-key error; report it as the conflict it is.
async function insertOnce(doc, session, conflict) {
  try {
    const [payment] = await Payment.create([doc], { session });
    return payment.populate(POPULATE);
  } catch (err) {
    // Only the one-payment / one-refund indexes mean a lost race; a receipt-number clash is a real error.
    if (err?.code === 11000 && (err.keyPattern?.appointment || err.keyPattern?.refundOf)) throw conflict;
    throw err;
  }
}

async function recordPayment(appointmentId, { method }, user, session) {
  const appointment = await Appointment.findById(appointmentId).populate('doctor', 'specialty').session(session).lean();
  if (!appointment) throw new AppError(404, 'NOT_FOUND', 'Appointment not found');
  if (!PAYABLE.includes(appointment.status)) {
    throw new AppError(409, 'NOT_READY_FOR_PAYMENT', 'Payment is taken once the patient has arrived');
  }
  const alreadyPaid = new AppError(409, 'ALREADY_PAID', 'This visit has already been paid for');
  if (await Payment.exists({ appointment: appointmentId, kind: 'PAYMENT' }).session(session)) throw alreadyPaid;

  const payment = await insertOnce(
    {
      receiptNo: newReceiptNo(),
      kind: 'PAYMENT',
      appointment: appointment._id,
      patient: appointment.patient,
      doctor: appointment.doctor._id,
      amount: CONSULTATION_FEES[appointment.doctor.specialty] ?? DEFAULT_FEE,
      method,
      recordedBy: user.id,
    },
    session,
    alreadyPaid,
  );
  return { payment };
}

// A refund returns the full amount by the same method, as a new linked entry.
async function refund(paymentId, { reason }, user, session) {
  const original = await Payment.findOne({ _id: paymentId, kind: 'PAYMENT' }).session(session).lean();
  if (!original) throw new AppError(404, 'NOT_FOUND', 'Payment not found');
  const alreadyRefunded = new AppError(409, 'ALREADY_REFUNDED', 'This payment has already been refunded');
  if (await Payment.exists({ refundOf: paymentId, kind: 'REFUND' }).session(session)) throw alreadyRefunded;

  const payment = await insertOnce(
    {
      receiptNo: newReceiptNo(),
      kind: 'REFUND',
      appointment: original.appointment,
      patient: original.patient,
      doctor: original.doctor,
      amount: original.amount,
      method: original.method,
      refundOf: original._id,
      reason,
      recordedBy: user.id,
    },
    session,
    alreadyRefunded,
  );
  return { payment };
}

// Reception sees every payment; a doctor only those for their own visits, and only for their patients;
// a patient only their own.
async function listForPatient(patientId, user) {
  const filter = { patient: patientId };
  if (user.role !== ROLES.RECEPTIONIST) await assertCanRead(user, patientId);
  if (user.role === ROLES.DOCTOR) filter.doctor = user.id;
  return Payment.find(filter).sort({ createdAt: -1, _id: -1 }).populate(POPULATE).lean();
}

// For the appointment list: the payment for each visit, if any, and whether it was refunded.
async function paymentsByAppointment(appointmentIds) {
  const rows = await Payment.find({ appointment: { $in: appointmentIds } })
    .select('kind appointment receiptNo amount method')
    .lean();
  const byAppointment = new Map();
  for (const p of rows.filter((r) => r.kind === 'PAYMENT')) {
    byAppointment.set(String(p.appointment), {
      _id: p._id,
      receiptNo: p.receiptNo,
      amount: p.amount,
      method: p.method,
    });
  }
  for (const r of rows.filter((row) => row.kind === 'REFUND')) {
    const paid = byAppointment.get(String(r.appointment));
    if (paid) paid.refunded = true;
  }
  return byAppointment;
}

module.exports = { recordPayment, refund, listForPatient, paymentsByAppointment };
