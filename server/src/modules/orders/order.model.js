const mongoose = require('mongoose');

const ORDER_STATUSES = ['RESERVED', 'DISPATCHED', 'CANCELLED'];

const orderSchema = new mongoose.Schema(
  {
    orderNo: { type: String, required: true, unique: true },
    locationCode: { type: String, required: true },
    lines: {
      type: [
        {
          _id: false,
          sku: { type: mongoose.Schema.Types.ObjectId, ref: 'Sku', required: true },
          qty: { type: Number, required: true, min: 1 },
        },
      ],
      validate: { validator: (v) => v.length > 0, message: 'An order needs at least one line' },
    },
    status: { type: String, enum: ORDER_STATUSES, required: true, default: 'RESERVED' },
    history: [
      {
        _id: false,
        status: { type: String, enum: ORDER_STATUSES, required: true },
        at: { type: Date, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      },
    ],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

orderSchema.index({ locationCode: 1, status: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });

const Order = mongoose.model('Order', orderSchema);

module.exports = { Order, ORDER_STATUSES };
