const mongoose = require('mongoose');

const DeliveryPartnerSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  scope: String,
  isActive: { type: Boolean, default: true },
  
  // Sync Management
  isSynced: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('DeliveryPartner', DeliveryPartnerSchema);
