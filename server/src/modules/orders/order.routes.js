const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireRole } = require('../../middleware/auth');
const { requireIdempotencyKey } = require('../../utils/idempotency');
const { ROLES } = require('../../config/constants');
const { idParams } = require('../../utils/schemas');
const { placeBody, listQuery } = require('./order.schema');
const controller = require('./order.controller');

const router = express.Router();
const canHandleOrders = requireRole(ROLES.ADMIN, ROLES.ORDER_DESK, ROLES.STORE_MANAGER);

router.get('/', validate({ query: listQuery }), controller.list);
router.post('/', canHandleOrders, requireIdempotencyKey, validate({ body: placeBody }), controller.place);
router.post('/:id/dispatch', canHandleOrders, validate({ params: idParams }), controller.dispatch);
router.post('/:id/cancel', canHandleOrders, validate({ params: idParams }), controller.cancel);

module.exports = router;
