const mongoose = require('mongoose');

const CashSettlementSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  staffId: String,
  staffName: String,
  staffEmail: String,
  amount: Number,
  settledAt: { type: Date, default: Date.now },
  settledBy: {
    uid: String,
    name: String
  },
  status: { type: String, default: 'completed' },
  
  // Sync Management
  isSynced: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('CashSettlement', CashSettlementSchema);
