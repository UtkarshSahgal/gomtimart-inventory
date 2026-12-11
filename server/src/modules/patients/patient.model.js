const mongoose = require('mongoose');

const patientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, unique: true },
    age: { type: Number, min: 0, max: 120 },
    gender: { type: String, enum: ['F', 'M', 'Other'] },
    weightKg: { type: Number, min: 1, max: 400 },
    heightCm: { type: Number, min: 30, max: 260 },
  },
  { timestamps: true },
);

const Patient = mongoose.model('Patient', patientSchema);

module.exports = { Patient };
