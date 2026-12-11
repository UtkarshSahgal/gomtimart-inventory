const mongoose = require('mongoose');

const locationSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['GODOWN', 'STORE'], required: true },
  },
  { timestamps: true },
);

const Location = mongoose.model('Location', locationSchema);

module.exports = { Location };
