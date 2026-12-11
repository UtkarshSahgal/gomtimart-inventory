const mongoose = require('mongoose');
const { appendOnly } = require('../../utils/appendOnly');

// Money received at the desk. Like medical records, payments are append-only: a refund is a new
// entry pointing at the payment, so the books always show what happened and in what order.
const paymentSchema = new mongoose.Schema(
  {
    receiptNo: { type: String, required: true, unique: true },
    kind: { type: String, enum: ['PAYMENT', 'REFUND'], required: true },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger }, // whole rupees
    method: { type: String, enum: ['CASH', 'UPI', 'CARD'], required: true },
    refundOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    reason: { type: String, trim: true, maxlength: 200 },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

// The database refuses a second payment for one visit, or a second refund for one payment,
// even if two desks click at the same moment.
paymentSchema.index({ appointment: 1 }, { unique: true, partialFilterExpression: { kind: 'PAYMENT' } });
paymentSchema.index({ refundOf: 1 }, { unique: true, partialFilterExpression: { kind: 'REFUND' } });
paymentSchema.index({ patient: 1, createdAt: -1 });

paymentSchema.plugin(appendOnly, { label: 'Payments' });

const Payment = mongoose.model('Payment', paymentSchema);

module.exports = { Payment, PAYMENT_METHODS: ['CASH', 'UPI', 'CARD'] };
