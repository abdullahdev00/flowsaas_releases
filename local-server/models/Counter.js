const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  // Use Firestore doc ID as branchId (e.g., 'branch_1772604440818')
  id: { type: String, required: true, unique: true },
  branchId: { type: String, required: true, unique: true, index: true },
  lastOrderNumber: { type: Number, default: 0 },
  lastResetAt: { type: Date, default: null },
  localSessionStartDate: { type: String, default: '' },
  updatedAt: { type: Date, default: Date.now },

  // Sync Management
  isSynced: { type: Boolean, default: false, index: true }
}, {
  timestamps: false,
  strict: false
});

module.exports = mongoose.model('Counter', counterSchema);