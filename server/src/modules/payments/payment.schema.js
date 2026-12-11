const { z } = require('zod');
const { PAYMENT_METHODS } = require('./payment.model');

// .strict(): an `amount` in the request is refused, the fee always comes from the clinic.
const paymentBody = z.object({ method: z.enum(PAYMENT_METHODS) }).strict();
const refundBody = z.object({ reason: z.string().trim().min(3).max(200) }).strict();

module.exports = { paymentBody, refundBody };
