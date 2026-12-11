const mongoose = require('mongoose');

// One 15-minute consulting slot. isBooked is flipped with a guarded atomic update, never read-then-write.
const slotSchema = new mongoose.Schema({
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  startsAt: { type: Date, required: true },
  isBooked: { type: Boolean, default: false },
});

slotSchema.index({ doctor: 1, startsAt: 1 }, { unique: true });

const Slot = mongoose.model('Slot', slotSchema);

module.exports = { Slot };
