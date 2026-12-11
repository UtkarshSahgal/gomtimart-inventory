const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireRole } = require('../../middleware/auth');
const { requireIdempotencyKey, idempotent } = require('../../utils/idempotency');
const { ROLES } = require('../../config/constants');
const { idParams } = require('../../utils/schemas');
const { notesBody } = require('../records/record.schema');
const records = require('../records/record.service');
const payments = require('../payments/payment.service');
const { paymentBody } = require('../payments/payment.schema');
const { bookBody, listQuery } = require('./appointment.schema');
const controller = require('./appointment.controller');

const router = express.Router();
const reception = requireRole(ROLES.RECEPTIONIST);

router.get('/', validate({ query: listQuery }), controller.list);
router.post(
  '/',
  requireRole(ROLES.RECEPTIONIST, ROLES.PATIENT),
  requireIdempotencyKey,
  validate({ body: bookBody }),
  controller.book,
);
router.post('/:id/arrive', reception, validate({ params: idParams }), controller.arrive);
router.post('/:id/no-show', reception, validate({ params: idParams }), controller.noShow);
// Patients may cancel their own bookings; the service checks ownership.
router.post(
  '/:id/cancel',
  requireRole(ROLES.RECEPTIONIST, ROLES.PATIENT),
  validate({ params: idParams }),
  controller.cancel,
);
router.post(
  '/:id/record',
  requireRole(ROLES.DOCTOR),
  requireIdempotencyKey,
  validate({ params: idParams, body: notesBody }),
  idempotent('records.write', 201, (req, session) =>
    records.writeNotes(req.valid.params.id, req.valid.body, req.user, session),
  ),
);
router.post(
  '/:id/payment',
  reception,
  requireIdempotencyKey,
  validate({ params: idParams, body: paymentBody }),
  idempotent('payments.record', 201, (req, session) =>
    payments.recordPayment(req.valid.params.id, req.valid.body, req.user, session),
  ),
);

module.exports = router;
