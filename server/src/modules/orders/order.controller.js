const service = require('./order.service');
const { assertCanActOnLocation } = require('../../middleware/auth');
const { withIdempotency, sendResult } = require('../../utils/idempotency');

async function place(req, res) {
  assertCanActOnLocation(req.user, req.valid.body.locationCode);
  const result = await withIdempotency(req, 'orders.place', async (session) => ({
    status: 201,
    body: { order: await service.place(req.valid.body, req.user, session) },
  }));
  sendResult(res, result);
}

async function dispatch(req, res) {
  res.json({ order: await service.finish(req.valid.params.id, 'DISPATCHED', req.user) });
}

async function cancel(req, res) {
  res.json({ order: await service.finish(req.valid.params.id, 'CANCELLED', req.user) });
}

async function list(req, res) {
  res.json({ items: await service.list(req.valid.query) });
}

module.exports = { place, dispatch, cancel, list };
