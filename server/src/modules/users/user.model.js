const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['ADMIN', 'STORE_MANAGER', 'ORDER_DESK', 'AUDITOR'],
      required: true,
    },
    locationCode: {
      type: String,
      required: function () {
        return this.role === 'STORE_MANAGER';
      },
    },
  },
  { timestamps: true },
);

const User = mongoose.model('User', userSchema);

module.exports = { User };
