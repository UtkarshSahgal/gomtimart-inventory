const service = require('./transfer.service');
const { AppError } = require('../../utils/AppError');
const { canActOnLocation } = require('../../middleware/auth');
const { idempotent } = require('../../utils/idempotency');

const doCreate = idempotent('transfers.create', 201, async (req, session) => ({
  transfer: await service.create(req.valid.body, req.user, session),
}));

async function create(req, res) {
  const { fromLocation, toLocation } = req.valid.body;
  // A store manager may request stock into, or send stock out of, their own store.
  if (!canActOnLocation(req.user, fromLocation) && !canActOnLocation(req.user, toLocation)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only create transfers that involve your own location');
  }
  await doCreate(req, res);
}

async function dispatch(req, res) {
  res.json({ transfer: await service.dispatch(req.valid.params.id, req.user) });
}

async function cancel(req, res) {
  res.json({ transfer: await service.cancel(req.valid.params.id, req.user) });
}

const receive = idempotent('transfers.receive', 200, async (req, session) => ({
  transfer: await service.receive(req.valid.params.id, req.valid.body, req.user, session),
}));

async function list(req, res) {
  res.json({ items: await service.list(req.valid.query) });
}

module.exports = { create, dispatch, cancel, receive, list };
