const mongoose = require('mongoose');
const { APPOINTMENT_STATUSES } = require('./appointment.stateMachine');

const appointmentSchema = new mongoose.Schema(
  {
    appointmentNo: { type: String, required: true, unique: true },
    slot: { type: mongoose.Schema.Types.ObjectId, ref: 'Slot', required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    startsAt: { type: Date, required: true }, // copied from the slot for sorting and day filters
    reason: { type: String, trim: true, maxlength: 200 },
    status: { type: String, enum: APPOINTMENT_STATUSES, required: true },
    // true while the appointment holds its slot (everything except CANCELLED)
    active: { type: Boolean, required: true, default: true },
    history: [
      {
        _id: false,
        status: { type: String, enum: APPOINTMENT_STATUSES },
        at: Date,
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
    ],
    bookedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

// Second layer against double-booking: at most one live appointment per slot, enforced by the database.
appointmentSchema.index({ slot: 1 }, { unique: true, partialFilterExpression: { active: true } });
appointmentSchema.index({ doctor: 1, startsAt: 1 });
appointmentSchema.index({ patient: 1, startsAt: -1 });

const Appointment = mongoose.model('Appointment', appointmentSchema);

module.exports = { Appointment };
