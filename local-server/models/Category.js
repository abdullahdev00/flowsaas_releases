const mongoose = require('mongoose');

const CategorySchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: String,
  order: { type: Number, default: 0 },
  branchId: String,
  branchIds: [String],
  
  // Sync Management
  isSynced: { type: Boolean, default: false }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Category', CategorySchema);
