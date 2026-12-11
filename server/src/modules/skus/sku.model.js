const mongoose = require('mongoose');

const skuSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    unit: { type: String, required: true }, // e.g. 'kg', 'pc', 'L'
    unitPrice: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

const Sku = mongoose.model('Sku', skuSchema);

module.exports = { Sku };
