const mongoose = require('mongoose');

const OrderSchema = new mongoose.Schema({
  // Firestore equivalent fields
  branchId: { type: String, required: true, index: true },
  businessId: { type: String, required: false, index: true }, // Optional legacy
  businessDate: { type: String, required: true, index: true },
  id: { type: String, required: true, unique: true }, // Firestore Document ID
  orderNumber: { type: String, required: true, index: true },
  createdAt: { type: Date, default: Date.now, index: true },
  
  // Sync Management Fields
  firebaseId: { type: String, default: null }, 
  isSynced: { type: Boolean, default: false, index: true },
  lastUpdated: { type: Date, default: Date.now },
  inventoryProcessed: { type: Boolean, default: false }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Order', OrderSchema);
