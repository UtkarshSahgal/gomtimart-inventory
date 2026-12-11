const mongoose = require('mongoose');
const { z } = require('zod');
const { LOCATION_CODES } = require('../config/constants');

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
const locationCode = z.enum(LOCATION_CODES);
const positiveQty = z.number().int().positive().max(100000);
const idempotencyKey = z.string().trim().min(8).max(100);
const idParams = z.object({ id: objectId });

module.exports = { objectId, locationCode, positiveQty, idempotencyKey, idParams };
