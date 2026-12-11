const service = require('./order.service');
const { assertCanActOnLocation } = require('../../middleware/auth');
const { idempotent } = require('../../utils/idempotency');

const doPlace = idempotent('orders.place', 201, async (req, session) => ({
  order: await service.place(req.valid.body, req.user, session),
}));

async function place(req, res) {
  assertCanActOnLocation(req.user, req.valid.body.locationCode);
  await doPlace(req, res);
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
