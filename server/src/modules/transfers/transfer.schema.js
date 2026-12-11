const { z } = require('zod');
const { objectId, locationCode, positiveQty } = require('../../utils/schemas');
const { TRANSFER_STATUSES } = require('./transfer.stateMachine');

const uniqueSkus = (lines) => new Set(lines.map((l) => l.skuId)).size === lines.length;

const createBody = z
  .object({
    fromLocation: locationCode,
    toLocation: locationCode,
    lines: z
      .array(z.object({ skuId: objectId, qty: positiveQty }))
      .min(1)
      .max(50)
      .refine(uniqueSkus, 'Each SKU may appear only once'),
  })
  .refine((b) => b.fromLocation !== b.toLocation, { path: ['toLocation'], message: 'From and to must be different' });

const receiveBody = z.object({
  lines: z
    .array(z.object({ skuId: objectId, receivedQty: z.number().int().min(0).max(100000) }))
    .min(1)
    .max(50)
    .refine(uniqueSkus, 'Each SKU may appear only once'),
});

const listQuery = z.object({ status: z.enum(TRANSFER_STATUSES).optional(), location: locationCode.optional() });

module.exports = { createBody, receiveBody, listQuery };
