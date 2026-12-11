const mongoose = require('mongoose');
const { appendOnly } = require('../../utils/appendOnly');

// A doctor's notes from one visit. Medical records are append-only: a mistake is fixed by adding a
// correction (a new record pointing at the old one), never by editing or deleting.
const visitRecordSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true },
    symptoms: { type: String, trim: true, maxlength: 1000 },
    diagnosis: { type: String, required: true, trim: true, maxlength: 500 },
    prescription: { type: String, trim: true, maxlength: 2000 },
    followUpDate: Date,
    isCorrection: { type: Boolean, default: false },
    corrects: { type: mongoose.Schema.Types.ObjectId, ref: 'VisitRecord' },
    correctionReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true },
);

// One original record per appointment; corrections are extra.
visitRecordSchema.index({ appointment: 1 }, { unique: true, partialFilterExpression: { isCorrection: false } });
visitRecordSchema.index({ patient: 1, createdAt: -1 });

visitRecordSchema.plugin(appendOnly, { label: 'Visit records' });

const VisitRecord = mongoose.model('VisitRecord', visitRecordSchema);

module.exports = { VisitRecord };
