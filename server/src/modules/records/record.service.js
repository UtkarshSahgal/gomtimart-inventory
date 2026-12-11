const { AppError } = require('../../utils/AppError');
const { forbidden } = require('../../middleware/auth');
const { ROLES } = require('../../config/constants');
const { Appointment } = require('../appointments/appointment.model');
const { changeStatus } = require('../appointments/appointment.service');
const { VisitRecord } = require('./visitRecord.model');

const POPULATE = { path: 'doctor', select: 'name specialty' };

const toRecordFields = ({ symptoms, diagnosis, prescription, followUpDate }) => ({
  symptoms,
  diagnosis,
  prescription,
  followUpDate: followUpDate ? new Date(`${followUpDate}T00:00:00Z`) : undefined,
});

const onlyTheTreatingDoctor = (user, appointment) => {
  if (String(appointment.doctor) !== user.id) throw forbidden('Only the doctor seeing this patient can write notes');
};

// Writing the notes completes the visit; both happen in one transaction or not at all.
async function writeNotes(appointmentId, body, user, session) {
  const appointment = await changeStatus(appointmentId, 'COMPLETED', user, session, {
    authorise: onlyTheTreatingDoctor,
  });
  const [record] = await VisitRecord.create(
    [
      {
        ...toRecordFields(body),
        patient: appointment.patient._id,
        doctor: user.id,
        appointment: appointment._id,
      },
    ],
    { session },
  );
  return { record: await record.populate(POPULATE), appointment };
}

// A correction is a new record pointing at the old one; the original is never touched.
async function correct(recordId, body, user, session) {
  const original = await VisitRecord.findById(recordId).session(session).lean();
  if (!original) throw new AppError(404, 'NOT_FOUND', 'Record not found');
  if (String(original.doctor) !== user.id) throw forbidden('Only the doctor who wrote this record can correct it');
  const [record] = await VisitRecord.create(
    [
      {
        ...toRecordFields(body),
        patient: original.patient,
        doctor: user.id,
        appointment: original.appointment,
        isCorrection: true,
        corrects: original._id,
        correctionReason: body.correctionReason,
      },
    ],
    { session },
  );
  return { record: await record.populate(POPULATE) };
}

// Appointments that make someone a doctor's patient. Cancelled and no-show bookings do not, so booking
// and cancelling cannot be used to open a patient's history to another doctor.
const CARE_STATUSES = ['BOOKED', 'ARRIVED', 'COMPLETED'];

// Patients see their own file; doctors see patients they are seeing or have seen; reception sees no medical data.
async function assertCanRead(user, patientId) {
  if (user.role === ROLES.PATIENT && user.patientId === patientId) return;
  const careLink = { doctor: user.id, patient: patientId, status: { $in: CARE_STATUSES } };
  if (user.role === ROLES.DOCTOR && (await Appointment.exists(careLink))) return;
  throw forbidden('You cannot see this patient’s medical records');
}

async function listForPatient(patientId, user) {
  await assertCanRead(user, patientId);
  return VisitRecord.find({ patient: patientId }).sort({ createdAt: -1, _id: -1 }).populate(POPULATE).lean();
}

module.exports = { writeNotes, correct, listForPatient, assertCanRead, CARE_STATUSES };
