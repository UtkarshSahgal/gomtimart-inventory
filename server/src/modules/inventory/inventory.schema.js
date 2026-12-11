const { z } = require('zod');
const { objectId, locationCode, positiveQty } = require('../../utils/schemas');

const listQuery = z.object({
  location: locationCode.optional(),
  category: z.string().trim().max(60).optional(),
  lowOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const note = z.string().trim().max(300);

const inwardBody = z.object({ skuId: objectId, locationCode, qty: positiveQty, note: note.optional() });

const adjustBody = z
  .object({
    skuId: objectId,
    locationCode,
    type: z.enum(['DAMAGE_WRITE_OFF', 'CYCLE_COUNT_ADJUSTMENT']),
    qty: z
      .number()
      .int()
      .min(-100000)
      .max(100000)
      .refine((q) => q !== 0, 'qty cannot be 0'),
    note: note.min(3, 'Explain why stock is being adjusted'),
  })
  .refine((b) => b.type !== 'DAMAGE_WRITE_OFF' || b.qty < 0, {
    path: ['qty'],
    message: 'A damage write-off must be a negative quantity',
  });

module.exports = { listQuery, inwardBody, adjustBody };
