const mongoose = require('mongoose');

const InventorySchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  quantity: { type: Number, default: 0 },
  minStock: { type: Number, default: 0 },
  unit: String,
  branchId: String,
  branchIds: [String],
  category: String,
  price: Number,
  unitCost: Number,
  expiryDate: Date,
  
  // Sync Management
  isSynced: { type: Boolean, default: false }, // Default false, set true when synced or pulled from cloud
  lastUpdated: { type: Date, default: Date.now }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Inventory', InventorySchema);
