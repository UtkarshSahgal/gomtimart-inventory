const crypto = require('node:crypto');
const { AppError } = require('../../utils/AppError');
const { runInTransaction } = require('../../utils/transaction');
const { forbidden } = require('../../middleware/auth');
const { ROLES } = require('../../config/constants');
const { clinicDayRange } = require('../../utils/clinicTime');
const { Slot } = require('../slots/slot.model');
const { Patient } = require('../patients/patient.model');
const { Appointment } = require('./appointment.model');
const { assertTransition } = require('./appointment.stateMachine');

// Required lazily: the payment service depends on this module through the record service.
const paymentsByAppointment = (ids) => require('../payments/payment.service').paymentsByAppointment(ids);

const POPULATE = [
  { path: 'doctor', select: 'name specialty' },
  { path: 'patient', select: 'name phone age gender' },
];

function newAppointmentNo() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `APT-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// Claims the slot with one guarded update: only a request that finds it still free and in the future wins.
async function book({ slotId, patientId, reason }, user, session) {
  if (!(await Patient.exists({ _id: patientId }).session(session))) {
    throw new AppError(404, 'NOT_FOUND', 'Patient not found');
  }

  const slot = await Slot.findOneAndUpdate(
    { _id: slotId, isBooked: false, startsAt: { $gt: new Date() } },
    { $set: { isBooked: true } },
    { returnDocument: 'after', session },
  );
  if (!slot) {
    const existing = await Slot.findById(slotId).session(session).lean();
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Slot not found');
    if (existing.startsAt <= new Date()) throw new AppError(400, 'SLOT_IN_PAST', 'This time has already passed');
    throw new AppError(409, 'SLOT_TAKEN', 'Sorry, someone has just booked this time. Please pick another slot.');
  }

  const [appointment] = await Appointment.create(
    [
      {
        appointmentNo: newAppointmentNo(),
        slot: slot._id,
        doctor: slot.doctor,
        patient: patientId,
        startsAt: slot.startsAt,
        reason,
        status: 'BOOKED',
        active: true,
        history: [{ status: 'BOOKED', at: new Date(), by: user.id }],
        bookedBy: user.id,
      },
    ],
    { session },
  );
  return appointment.populate(POPULATE);
}

// Who may move an appointment to `to`. COMPLETED only happens through writing visit notes.
function assertMayChange(user, appointment, to) {
  if (user.role === ROLES.RECEPTIONIST) return;
  if (user.role === ROLES.PATIENT && to === 'CANCELLED' && String(appointment.patient) === user.patientId) return;
  throw forbidden();
}

/**
 * Moves an appointment from its current status to `to` with a status-guarded atomic update,
 * so two staff members acting at once cannot both succeed. Cancelling frees the slot.
 */
async function changeStatus(id, to, user, session, { authorise = assertMayChange } = {}) {
  const current = await Appointment.findById(id).select('status patient doctor').session(session).lean();
  if (!current) throw new AppError(404, 'NOT_FOUND', 'Appointment not found');
  authorise(user, current, to);
  assertTransition(current.status, to);

  const update = { $set: { status: to }, $push: { history: { status: to, at: new Date(), by: user.id } } };
  if (to === 'CANCELLED') update.$set.active = false;
  const appointment = await Appointment.findOneAndUpdate({ _id: id, status: current.status }, update, {
    returnDocument: 'after',
    session,
  });
  if (!appointment) throw new AppError(409, 'INVALID_TRANSITION', 'This appointment was changed by someone else');

  if (to === 'CANCELLED') await Slot.updateOne({ _id: appointment.slot }, { $set: { isBooked: false } }, { session });
  return appointment.populate(POPULATE);
}

const transition = (id, to, user) => runInTransaction((session) => changeStatus(id, to, user, session));

// Each role sees only its own slice: doctors their appointments, patients their bookings.
async function list({ status, date, doctor }, user) {
  const filter = {};
  if (status) filter.status = status;
  if (date) {
    const { from, to } = clinicDayRange(date);
    filter.startsAt = { $gte: from, $lt: to };
  }
  if (doctor) filter.doctor = doctor;
  if (user.role === ROLES.DOCTOR) filter.doctor = user.id;
  if (user.role === ROLES.PATIENT) filter.patient = user.patientId;
  const items = await Appointment.find(filter).sort({ startsAt: 1, _id: 1 }).limit(300).populate(POPULATE).lean();
  const paid = await paymentsByAppointment(items.map((a) => a._id));
  return items.map((a) => ({ ...a, payment: paid.get(String(a._id)) ?? null }));
}

module.exports = { book, transition, changeStatus, list, POPULATE };
