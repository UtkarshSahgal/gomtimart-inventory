const crypto = require('node:crypto');
const { AppError } = require('../../utils/AppError');
const { runInTransaction } = require('../../utils/transaction');
const { assertCanActOnLocation } = require('../../middleware/auth');
const { changeStock } = require('../inventory/inventory.service');
const { recordMovement } = require('../ledger/ledger.service');
const { Order } = require('./order.model');

const POPULATE_LINES = { path: 'lines.sku', select: 'code name unit unitPrice' };

function newOrderNo() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `ORD-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// Reserves every line or none: any short line throws 409 and the transaction rolls back.
async function place({ locationCode, lines }, user, session) {
  const [order] = await Order.create(
    [
      {
        orderNo: newOrderNo(),
        locationCode,
        lines: lines.map((l) => ({ sku: l.skuId, qty: l.qty })),
        status: 'RESERVED',
        history: [{ status: 'RESERVED', at: new Date(), by: user.id }],
        createdBy: user.id,
      },
    ],
    { session },
  );

  for (const line of order.lines) {
    const balance = await changeStock(session, {
      skuId: line.sku,
      location: locationCode,
      available: -line.qty,
      reserved: line.qty,
    });
    await recordMovement(session, {
      sku: line.sku,
      location: locationCode,
      type: 'RESERVE',
      qty: -line.qty,
      balance,
      refType: 'ORDER',
      refId: order._id,
      actor: user.id,
    });
  }

  return order.populate(POPULATE_LINES);
}

// Moves a RESERVED order to `to`. The status check and change are one atomic update,
// so a dispatch and a cancel racing each other cannot both succeed.
async function finish(orderId, to, user) {
  return runInTransaction(async (session) => {
    const current = await Order.findById(orderId).select('locationCode status').session(session).lean();
    if (!current) throw new AppError(404, 'NOT_FOUND', 'Order not found');
    assertCanActOnLocation(user, current.locationCode);

    const order = await Order.findOneAndUpdate(
      { _id: orderId, status: 'RESERVED' },
      { $set: { status: to }, $push: { history: { status: to, at: new Date(), by: user.id } } },
      { returnDocument: 'after', session },
    );
    if (!order) throw new AppError(409, 'INVALID_STATE', `Order is ${current.status}; only RESERVED orders can change`);

    for (const line of order.lines) {
      const dispatched = to === 'DISPATCHED';
      const balance = await changeStock(session, {
        skuId: line.sku,
        location: order.locationCode,
        reserved: -line.qty,
        available: dispatched ? 0 : line.qty,
      });
      await recordMovement(session, {
        sku: line.sku,
        location: order.locationCode,
        type: dispatched ? 'SALE_OUT' : 'RELEASE',
        qty: dispatched ? -line.qty : line.qty,
        balance,
        refType: 'ORDER',
        refId: order._id,
        actor: user.id,
      });
    }
    return order.populate(POPULATE_LINES);
  });
}

async function list({ location, status }) {
  const filter = {};
  if (location) filter.locationCode = location;
  if (status) filter.status = status;
  return Order.find(filter).sort({ createdAt: -1, _id: -1 }).limit(100).populate(POPULATE_LINES).lean();
}

module.exports = { place, finish, list };
