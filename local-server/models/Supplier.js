const mongoose = require('mongoose');

const SupplierSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  currentBalance: { type: Number, default: 0 },
  branchId: String,
  
  // Sync Management
  isSynced: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Supplier', SupplierSchema);
