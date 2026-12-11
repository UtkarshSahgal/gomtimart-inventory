const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireRole } = require('../../middleware/auth');
const { requireIdempotencyKey, idempotent } = require('../../utils/idempotency');
const { ROLES } = require('../../config/constants');
const { idParams } = require('../../utils/schemas');
const { refundBody } = require('./payment.schema');
const service = require('./payment.service');

const router = express.Router();

router.post(
  '/:id/refund',
  requireRole(ROLES.RECEPTIONIST),
  requireIdempotencyKey,
  validate({ params: idParams, body: refundBody }),
  idempotent('payments.refund', 201, (req, session) =>
    service.refund(req.valid.params.id, req.valid.body, req.user, session),
  ),
);

module.exports = router;
