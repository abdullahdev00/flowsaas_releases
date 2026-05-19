const mongoose = require('mongoose');

const LedgerSettlementSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  customerId: { type: String, index: true },
  customerName: String,
  amount: Number,
  orderIds: { type: [String], default: [] },
  settledBy: {
    uid: String,
    name: String,
    email: String
  },
  at: { type: Date, default: Date.now },
  type: { type: String, default: 'manual_settlement' },
  status: { type: String, default: 'completed' },

  // Sync Management
  isSynced: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, {
  timestamps: true,
  strict: false
});

module.exports = mongoose.model('LedgerSettlement', LedgerSettlementSchema);
