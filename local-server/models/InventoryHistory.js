const mongoose = require('mongoose');

const InventoryHistorySchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  itemId: { type: String, required: true, index: true },
  itemName: String,
  type: { type: String, enum: ['addition', 'deduction', 'adjustment', 'reversal', 'expiry_removal', 'transfer', 'add', 'deduct', 'correction', 'order_deduct', 'expiry_cleanup', 'manual_update'], required: true },
  quantity: { type: Number, required: true },
  previousQuantity: Number,
  newQuantity: Number,
  reason: String,
  timestamp: { type: Date, default: Date.now, index: true },
  branchId: String,
  performedBy: Object,
  orderId: String, // If linked to an order
  
  // Sync Management
  isSynced: { type: Boolean, default: false }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('InventoryHistory', InventoryHistorySchema);
