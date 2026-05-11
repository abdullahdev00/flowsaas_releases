const mongoose = require('mongoose');

const TableSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  number: String,
  capacity: Number,
  branchId: { type: String, default: 'all' },
  branchIds: { type: [String], default: ['all'] },
  showOnAllBranches: { type: Boolean, default: true },
  status: { type: String, default: 'available' },
  isActive: { type: Boolean, default: true },
  qrUrl: String,
  
  // Sync Management
  isSynced: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Table', TableSchema);
