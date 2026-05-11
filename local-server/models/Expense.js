const mongoose = require('mongoose');

const ExpenseSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  amount: { type: Number, required: true },
  category: { type: String, required: true },
  date: { type: Date, required: true },
  description: String,
  paymentMethod: String,
  reference: String,
  linkedInventoryId: String,
  unitsBought: Number,
  unitPrice: Number,
  linkedStaffId: String,
  linkedSupplierId: String,
  branchId: String,
  
  // Sync Management
  isSynced: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Expense', ExpenseSchema);
