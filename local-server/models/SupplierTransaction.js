const mongoose = require('mongoose');

const SupplierTransactionSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  supplierId: { type: String, required: true },
  type: { type: String, required: true }, // BILL, PAYMENT, PARTIAL, etc.
  amount: { type: Number, required: true },
  description: String,
  date: { type: Date, required: true },
  
  // Sync Management
  isSynced: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('SupplierTransaction', SupplierTransactionSchema);
