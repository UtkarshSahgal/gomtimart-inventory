const service = require('./inventory.service');
const { assertCanActOnLocation } = require('../../middleware/auth');
const { idempotent } = require('../../utils/idempotency');

async function list(req, res) {
  res.json({ items: await service.list(req.valid.query) });
}

const doInward = idempotent('inventory.inward', 201, (req, session) =>
  service.inward(req.valid.body, req.user, session),
);
const doAdjust = idempotent('inventory.adjust', 201, (req, session) =>
  service.adjust(req.valid.body, req.user, session),
);

async function inward(req, res) {
  assertCanActOnLocation(req.user, req.valid.body.locationCode);
  await doInward(req, res);
}

async function adjust(req, res) {
  assertCanActOnLocation(req.user, req.valid.body.locationCode);
  await doAdjust(req, res);
}

module.exports = { list, inward, adjust };
