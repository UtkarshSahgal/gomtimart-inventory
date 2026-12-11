const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireRole } = require('../../middleware/auth');
const { requireIdempotencyKey, idempotent } = require('../../utils/idempotency');
const { ROLES } = require('../../config/constants');
const { idParams } = require('../../utils/schemas');
const { correctionBody } = require('./record.schema');
const service = require('./record.service');

const router = express.Router();

router.post(
  '/:id/correction',
  requireRole(ROLES.DOCTOR),
  requireIdempotencyKey,
  validate({ params: idParams, body: correctionBody }),
  idempotent('records.correct', 201, (req, session) =>
    service.correct(req.valid.params.id, req.valid.body, req.user, session),
  ),
);

module.exports = router;
