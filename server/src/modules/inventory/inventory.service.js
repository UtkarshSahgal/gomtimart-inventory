const mongoose = require('mongoose');
const { AppError } = require('../../utils/AppError');
const { Sku } = require('../skus/sku.model');
const { InventoryBalance } = require('./inventoryBalance.model');
const { recordMovement } = require('../ledger/ledger.service');

/**
 * Atomically adds `available` and `reserved` (either may be negative) to one balance row.
 * The filter only matches when the row has enough stock, so two concurrent requests can
 * never both take the last unit: MongoDB applies the check and the change as one step.
 * Throws 409 INSUFFICIENT_STOCK when the row is short.
 */
async function changeStock(session, { skuId, location, available = 0, reserved = 0 }) {
  const filter = { sku: skuId, location };
  if (available < 0) filter.availableQty = { $gte: -available };
  if (reserved < 0) filter.reservedQty = { $gte: -reserved };
  const onlyAdding = available >= 0 && reserved >= 0;

  const update = { $inc: { availableQty: available, reservedQty: reserved } };
  if (onlyAdding) update.$setOnInsert = { reorderLevel: 0 };

  const updated = await InventoryBalance.findOneAndUpdate(filter, update, {
    returnDocument: 'after',
    upsert: onlyAdding, // receiving stock at a location that never held this SKU creates the row
    session,
  }).lean();

  if (!updated) {
    const sku = await Sku.findById(skuId).select('code').session(session).lean();
    throw new AppError(409, 'INSUFFICIENT_STOCK', `Not enough stock of ${sku?.code ?? skuId} at ${location}`, {
      skuId: String(skuId),
      location,
      requested: Math.abs(available < 0 ? available : reserved),
    });
  }
  return updated;
}

async function assertSkuExists(skuId, session) {
  if (!(await Sku.exists({ _id: skuId }).session(session))) throw new AppError(404, 'NOT_FOUND', 'SKU not found');
}

// shortcut: no pagination; rows = SKUs x 4 locations. Add paging past ~2,000 SKUs.
async function list({ location, category, lowOnly }) {
  const filter = {};
  if (location) filter.location = location;
  if (category) filter.sku = { $in: await Sku.find({ category }).distinct('_id') };
  if (lowOnly) filter.$expr = { $lte: ['$availableQty', '$reorderLevel'] };

  const rows = await InventoryBalance.find(filter).populate('sku', 'code name category unit unitPrice').lean();
  return rows
    .map((r) => ({ ...r, isLow: r.availableQty <= r.reorderLevel }))
    .sort((a, b) => a.location.localeCompare(b.location) || a.sku.name.localeCompare(b.sku.name));
}

async function inward({ skuId, locationCode, qty, note }, user, session) {
  await assertSkuExists(skuId, session);
  const balance = await changeStock(session, { skuId, location: locationCode, available: qty });
  const movement = await recordMovement(session, {
    sku: skuId,
    location: locationCode,
    type: 'PURCHASE_IN',
    qty,
    balance,
    refType: 'INWARD',
    refId: new mongoose.Types.ObjectId(),
    actor: user.id,
    note,
  });
  return { balance, movement };
}

async function adjust({ skuId, locationCode, type, qty, note }, user, session) {
  await assertSkuExists(skuId, session);
  const balance = await changeStock(session, { skuId, location: locationCode, available: qty });
  const movement = await recordMovement(session, {
    sku: skuId,
    location: locationCode,
    type,
    qty,
    balance,
    refType: 'ADJUSTMENT',
    refId: new mongoose.Types.ObjectId(),
    actor: user.id,
    note,
  });
  return { balance, movement };
}

module.exports = { changeStock, list, inward, adjust };
