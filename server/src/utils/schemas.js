const mongoose = require('mongoose');
const { z } = require('zod');

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
const isoDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'Not a real date');
const idParams = z.object({ id: objectId });

module.exports = { objectId, isoDay, idParams };
