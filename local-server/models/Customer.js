const mongoose = require('mongoose');

const CustomerSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true }, // Firebase UID
  displayName: { type: String, default: '' },
  email: { type: String, default: '' },
  phoneNumber: { type: String, default: '', index: true },
  whatsappNumber: { type: String, default: '' },
  photoURL: { type: String, default: '' },
  isVipManual: { type: Boolean, default: false },
  isLedgerEnabled: { type: Boolean, default: false },
  isBlocked: { type: Boolean, default: false },
  ledgerBalance: { type: Number, default: 0 },
  totalOrders: { type: Number, default: 0 },
  totalSpent: { type: Number, default: 0 },
  walletBalance: { type: Number, default: 0 },
  searchKeywords: { type: [String], default: [] },
  createdAt: { type: Date, default: Date.now },

  // Sync Management
  isSynced: { type: Boolean, default: false, index: true },
  lastUpdated: { type: Date, default: Date.now }
}, {
  timestamps: true,
  strict: false // Allow extra fields from Firebase
});

module.exports = mongoose.model('Customer', CustomerSchema);
