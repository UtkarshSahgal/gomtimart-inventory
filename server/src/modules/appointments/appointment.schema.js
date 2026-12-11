const { z } = require('zod');
const { objectId, isoDay } = require('../../utils/schemas');
const { APPOINTMENT_STATUSES } = require('./appointment.stateMachine');

const bookBody = z.object({
  slotId: objectId,
  patientId: objectId.optional(), // required for the receptionist; a patient always books for themselves
  reason: z.string().trim().max(200).optional(),
});

const listQuery = z.object({
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  date: isoDay.optional(),
  doctor: objectId.optional(),
});

module.exports = { bookBody, listQuery };
