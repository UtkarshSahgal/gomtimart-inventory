const mongoose = require('mongoose');
const { TRANSFER_STATUSES } = require('./transfer.stateMachine');

const transferSchema = new mongoose.Schema(
  {
    transferNo: { type: String, required: true, unique: true },
    fromLocation: { type: String, required: true },
    toLocation: { type: String, required: true },
    lines: [
      {
        _id: false,
        sku: { type: mongoose.Schema.Types.ObjectId, ref: 'Sku', required: true },
        qty: { type: Number, required: true, min: 1 },
        receivedQty: { type: Number, min: 0 },
      },
    ],
    status: { type: String, enum: TRANSFER_STATUSES, required: true, default: 'REQUESTED' },
    history: [
      {
        _id: false,
        status: { type: String, enum: TRANSFER_STATUSES, required: true },
        at: { type: Date, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      },
    ],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

transferSchema.index({ status: 1, createdAt: -1 });
transferSchema.index({ fromLocation: 1, createdAt: -1 });
transferSchema.index({ toLocation: 1, createdAt: -1 });

const Transfer = mongoose.model('Transfer', transferSchema);

module.exports = { Transfer };
