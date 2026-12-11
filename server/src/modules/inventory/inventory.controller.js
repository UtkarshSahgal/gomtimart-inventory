const service = require('./inventory.service');
const { assertCanActOnLocation } = require('../../middleware/auth');
const { withIdempotency, sendResult } = require('../../utils/idempotency');

async function list(req, res) {
  res.json({ items: await service.list(req.valid.query) });
}

async function inward(req, res) {
  assertCanActOnLocation(req.user, req.valid.body.locationCode);
  const result = await withIdempotency(req, 'inventory.inward', async (session) => ({
    status: 201,
    body: await service.inward(req.valid.body, req.user, session),
  }));
  sendResult(res, result);
}

async function adjust(req, res) {
  assertCanActOnLocation(req.user, req.valid.body.locationCode);
  const result = await withIdempotency(req, 'inventory.adjust', async (session) => ({
    status: 201,
    body: await service.adjust(req.valid.body, req.user, session),
  }));
  sendResult(res, result);
}

module.exports = { list, inward, adjust };
