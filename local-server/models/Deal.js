const mongoose = require('mongoose');

const DealSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  price: Number,
  isAvailable: { type: Boolean, default: true },
  isActive: { type: Boolean, default: true },
  branchId: String,
  branchIds: [String],
  
  // Sync Management
  isSynced: { type: Boolean, default: false }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Deal', DealSchema);
