const mongoose = require('mongoose');
const { ROLES } = require('../../config/constants');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), required: true },
    phone: { type: String, trim: true }, // staff contact number; a patient's lives on their patient file
    // Doctors only
    specialty: {
      type: String,
      trim: true,
      required: function () {
        return this.role === ROLES.DOCTOR;
      },
    },
    // Patient accounts are linked to their patient file
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: function () {
        return this.role === ROLES.PATIENT;
      },
    },
  },
  { timestamps: true },
);

const User = mongoose.model('User', userSchema);

module.exports = { User };
