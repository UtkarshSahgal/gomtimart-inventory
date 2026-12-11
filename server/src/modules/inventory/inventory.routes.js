const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireRole } = require('../../middleware/auth');
const { requireIdempotencyKey } = require('../../utils/idempotency');
const { ROLES } = require('../../config/constants');
const { listQuery, inwardBody, adjustBody } = require('./inventory.schema');
const controller = require('./inventory.controller');

const router = express.Router();
const canChangeStock = requireRole(ROLES.ADMIN, ROLES.STORE_MANAGER);

router.get('/', validate({ query: listQuery }), controller.list);
router.post('/inward', canChangeStock, requireIdempotencyKey, validate({ body: inwardBody }), controller.inward);
router.post('/adjust', canChangeStock, requireIdempotencyKey, validate({ body: adjustBody }), controller.adjust);

module.exports = router;
