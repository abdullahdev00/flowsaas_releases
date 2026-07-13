const mongoose = require('mongoose');

const CompanySchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  branchId: String,
  branchIds: [String],
  businessId: String,
  
  // Sync Management
  isSynced: { type: Boolean, default: false }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Company', CompanySchema);
