const mongoose = require('mongoose');

const stockMovementSchema = new mongoose.Schema(
  {
    sku: { type: mongoose.Schema.Types.ObjectId, ref: 'Sku', required: true },
    location: { type: String, required: true },
    type: {
      type: String,
      enum: [
        'PURCHASE_IN',
        'RESERVE',
        'RELEASE',
        'SALE_OUT',
        'TRANSFER_OUT',
        'TRANSFER_IN',
        'DAMAGE_WRITE_OFF',
        'CYCLE_COUNT_ADJUSTMENT',
      ],
      required: true,
    },
    // positive = stock added, negative = removed
    qty: {
      type: Number,
      required: true,
      validate: { validator: Number.isInteger, message: '{PATH} must be an integer' },
    },
    balanceAfter: { available: Number, reserved: Number },
    refType: { type: String, enum: ['ORDER', 'TRANSFER', 'ADJUSTMENT', 'INWARD'], required: true },
    refId: { type: mongoose.Schema.Types.ObjectId, required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    note: String,
  },
  { timestamps: true },
);

stockMovementSchema.index({ location: 1, createdAt: -1 });
stockMovementSchema.index({ sku: 1, createdAt: -1 });

function appendOnly() {
  throw new Error('StockMovement ledger is append-only');
}

stockMovementSchema.pre(
  ['updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'replaceOne', 'deleteMany'],
  appendOnly,
);
// deleteOne is also a document method; block both forms
stockMovementSchema.pre('deleteOne', { document: true, query: true }, appendOnly);
stockMovementSchema.pre('bulkWrite', appendOnly);
// Saving a new row is allowed; re-saving an edited one is not.
stockMovementSchema.pre('save', function () {
  if (!this.isNew) appendOnly();
});

const StockMovement = mongoose.model('StockMovement', stockMovementSchema);

module.exports = { StockMovement };
