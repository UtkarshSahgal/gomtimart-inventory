const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireRole } = require('../../middleware/auth');
const { requireIdempotencyKey } = require('../../utils/idempotency');
const { ROLES } = require('../../config/constants');
const { idParams } = require('../../utils/schemas');
const { createBody, receiveBody, listQuery } = require('./transfer.schema');
const controller = require('./transfer.controller');

const router = express.Router();
const canTransfer = requireRole(ROLES.ADMIN, ROLES.STORE_MANAGER);

router.get('/', validate({ query: listQuery }), controller.list);
router.post('/', canTransfer, requireIdempotencyKey, validate({ body: createBody }), controller.create);
router.post('/:id/dispatch', canTransfer, validate({ params: idParams }), controller.dispatch);
router.post('/:id/cancel', canTransfer, validate({ params: idParams }), controller.cancel);
router.post(
  '/:id/receive',
  canTransfer,
  requireIdempotencyKey,
  validate({ params: idParams, body: receiveBody }),
  controller.receive,
);

module.exports = router;
