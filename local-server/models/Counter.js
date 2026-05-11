const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  branchId: { type: String, required: true, unique: true },
  lastOrderNumber: { type: Number, default: 0 },
  lastResetAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Counter', counterSchema);