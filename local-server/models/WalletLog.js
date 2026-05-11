const mongoose = require('mongoose');

const WalletLogSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  staffId: String,
  type: String, // 'settlement', 'collection', 'order', etc.
  amount: Number,
  settlementId: String,
  timestamp: { type: Date, default: Date.now },
  note: String,
  performedBy: {
    uid: String,
    name: String
  },
  
  // Sync Management
  isSynced: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('WalletLog', WalletLogSchema);
