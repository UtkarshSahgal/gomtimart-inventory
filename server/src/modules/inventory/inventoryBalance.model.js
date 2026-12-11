const mongoose = require('mongoose');

const qty = {
  type: Number,
  required: true,
  min: 0,
  default: 0,
  validate: { validator: Number.isInteger, message: '{PATH} must be an integer' },
};

const inventoryBalanceSchema = new mongoose.Schema(
  {
    sku: { type: mongoose.Schema.Types.ObjectId, ref: 'Sku', required: true },
    location: { type: String, required: true }, // location code
    availableQty: qty,
    reservedQty: qty,
    reorderLevel: qty,
  },
  { timestamps: true },
);

inventoryBalanceSchema.index({ sku: 1, location: 1 }, { unique: true });

const InventoryBalance = mongoose.model('InventoryBalance', inventoryBalanceSchema);

module.exports = { InventoryBalance };
