const { z } = require('zod');
const { isoDay } = require('../../utils/schemas');

const notesBody = z.object({
  symptoms: z.string().trim().max(1000).optional(),
  diagnosis: z.string().trim().min(1, 'Diagnosis is required').max(500),
  prescription: z.string().trim().max(2000).optional(),
  followUpDate: isoDay.optional(),
});

const correctionBody = notesBody.extend({
  correctionReason: z.string().trim().min(3, 'Say why the record is being corrected').max(300),
});

module.exports = { notesBody, correctionBody };
