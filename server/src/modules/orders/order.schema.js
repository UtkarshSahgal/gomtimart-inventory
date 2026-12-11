const { z } = require('zod');
const { objectId, locationCode, positiveQty } = require('../../utils/schemas');
const { ORDER_STATUSES } = require('./order.model');

const placeBody = z.object({
  locationCode,
  lines: z
    .array(z.object({ skuId: objectId, qty: positiveQty }))
    .min(1, 'Add at least one line')
    .max(20, 'An order can have at most 20 lines')
    .refine((lines) => new Set(lines.map((l) => l.skuId)).size === lines.length, 'Each SKU may appear only once'),
});

const listQuery = z.object({ location: locationCode.optional(), status: z.enum(ORDER_STATUSES).optional() });

module.exports = { placeBody, listQuery };
