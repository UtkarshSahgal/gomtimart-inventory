const { StockMovement } = require('./stockMovement.model');

// Appends one row to the ledger inside the caller's transaction.
async function recordMovement(session, { sku, location, type, qty, balance, refType, refId, actor, note }) {
  const [movement] = await StockMovement.create(
    [
      {
        sku,
        location,
        type,
        qty,
        balanceAfter: { available: balance.availableQty, reserved: balance.reservedQty },
        refType,
        refId,
        actor,
        note,
      },
    ],
    { session },
  );
  return movement;
}

module.exports = { recordMovement };
