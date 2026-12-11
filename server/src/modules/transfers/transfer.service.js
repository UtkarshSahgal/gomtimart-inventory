const crypto = require('node:crypto');
const { AppError } = require('../../utils/AppError');
const { runInTransaction } = require('../../utils/transaction');
const { assertCanActOnLocation, canActOnLocation } = require('../../middleware/auth');
const { changeStock } = require('../inventory/inventory.service');
const { recordMovement } = require('../ledger/ledger.service');
const { Sku } = require('../skus/sku.model');
const { Transfer } = require('./transfer.model');
const { assertTransition } = require('./transfer.stateMachine');

const POPULATE_LINES = { path: 'lines.sku', select: 'code name unit' };

function newTransferNo() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `TRF-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function create({ fromLocation, toLocation, lines }, user, session) {
  // Nothing moves until dispatch, so check SKUs here; otherwise a typo'd id would sit in the list forever.
  const skuIds = lines.map((l) => l.skuId);
  if ((await Sku.countDocuments({ _id: { $in: skuIds } }).session(session)) !== skuIds.length) {
    throw new AppError(404, 'NOT_FOUND', 'SKU not found');
  }
  const [transfer] = await Transfer.create(
    [
      {
        transferNo: newTransferNo(),
        fromLocation,
        toLocation,
        lines: lines.map((l) => ({ sku: l.skuId, qty: l.qty })),
        status: 'REQUESTED',
        history: [{ status: 'REQUESTED', at: new Date(), by: user.id }],
        createdBy: user.id,
      },
    ],
    { session },
  );
  return transfer.populate(POPULATE_LINES);
}

/**
 * Loads the transfer, checks the move is allowed, then flips the status with a filter on the
 * current status so two racing requests cannot both apply the same transition.
 * `actorLocation` picks which side of the transfer the user must belong to.
 */
async function transition(session, transferId, to, user, actorLocation, extraSet = {}) {
  const current = await Transfer.findById(transferId).session(session);
  if (!current) throw new AppError(404, 'NOT_FOUND', 'Transfer not found');
  assertCanActOnLocation(user, actorLocation(current));
  assertTransition(current.status, to);

  const updated = await Transfer.findOneAndUpdate(
    { _id: transferId, status: current.status },
    { $set: { status: to, ...extraSet }, $push: { history: { status: to, at: new Date(), by: user.id } } },
    { returnDocument: 'after', session },
  );
  if (!updated) throw new AppError(409, 'INVALID_TRANSITION', 'Transfer was changed by someone else, reload and retry');
  return updated;
}

function dispatch(transferId, user) {
  return runInTransaction(async (session) => {
    const transfer = await transition(session, transferId, 'IN_TRANSIT', user, (t) => t.fromLocation);
    for (const line of transfer.lines) {
      const balance = await changeStock(session, {
        skuId: line.sku,
        location: transfer.fromLocation,
        available: -line.qty,
      });
      await recordMovement(session, {
        sku: line.sku,
        location: transfer.fromLocation,
        type: 'TRANSFER_OUT',
        qty: -line.qty,
        balance,
        refType: 'TRANSFER',
        refId: transfer._id,
        actor: user.id,
        note: `To ${transfer.toLocation}`,
      });
    }
    return transfer.populate(POPULATE_LINES);
  });
}

function cancel(transferId, user) {
  return runInTransaction(async (session) => {
    // Either side may cancel a request that has not shipped yet.
    const side = (t) => (canActOnLocation(user, t.fromLocation) ? t.fromLocation : t.toLocation);
    const transfer = await transition(session, transferId, 'CANCELLED', user, side);
    return transfer.populate(POPULATE_LINES);
  });
}

// Runs inside withIdempotency's transaction. Units that did not arrive leave the transfer in DISCREPANCY for follow-up.
async function receive(transferId, { lines: received }, user, session) {
  const existing = await Transfer.findById(transferId).session(session).lean();
  if (!existing) throw new AppError(404, 'NOT_FOUND', 'Transfer not found');

  const receivedBySku = new Map(received.map((l) => [l.skuId, l.receivedQty]));
  const expected = existing.lines.map((l) => l.sku.toString());
  if (receivedBySku.size !== expected.length || !expected.every((id) => receivedBySku.has(id))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'The receipt must list every transfer line exactly once');
  }
  const lines = existing.lines.map((l) => {
    const receivedQty = receivedBySku.get(l.sku.toString());
    if (receivedQty > l.qty) throw new AppError(400, 'VALIDATION_ERROR', `Cannot receive more than the ${l.qty} sent`);
    return { ...l, receivedQty };
  });
  const status = lines.every((l) => l.receivedQty === l.qty) ? 'RECEIVED' : 'DISCREPANCY';

  const transfer = await transition(session, transferId, status, user, (t) => t.toLocation, { lines });
  for (const line of transfer.lines.filter((l) => l.receivedQty > 0)) {
    const balance = await changeStock(session, {
      skuId: line.sku,
      location: transfer.toLocation,
      available: line.receivedQty,
    });
    await recordMovement(session, {
      sku: line.sku,
      location: transfer.toLocation,
      type: 'TRANSFER_IN',
      qty: line.receivedQty,
      balance,
      refType: 'TRANSFER',
      refId: transfer._id,
      actor: user.id,
      note:
        line.receivedQty < line.qty
          ? `From ${transfer.fromLocation}; ${line.qty - line.receivedQty} short`
          : `From ${transfer.fromLocation}`,
    });
  }
  return transfer.populate(POPULATE_LINES);
}

async function list({ status, location }) {
  const filter = {};
  if (status) filter.status = status;
  if (location) filter.$or = [{ fromLocation: location }, { toLocation: location }];
  return Transfer.find(filter).sort({ createdAt: -1, _id: -1 }).limit(100).populate(POPULATE_LINES).lean();
}

module.exports = { create, dispatch, cancel, receive, list };
