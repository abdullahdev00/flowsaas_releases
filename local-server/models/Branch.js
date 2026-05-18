const mongoose = require('mongoose');

const BranchSchema = new mongoose.Schema({
  // Firestore Document ID
  id: { type: String, required: true, unique: true },

  // Core fields
  name: { type: String, required: true },
  address: { type: String, default: '' },
  phone: { type: String, default: '' },
  phone2: { type: String, default: '' },
  googleMapUrl: { type: String, default: '' },
  ipAddress: { type: String, default: '' },

  // Status flags
  isActive: { type: Boolean, default: true },
  isOpen: { type: Boolean, default: true },
  showInCustomerApp: { type: Boolean, default: true },

  // Operational settings
  businessDate: { type: String, default: '' },
  requireLocationGPS: { type: Boolean, default: false },
  serviceChargeEnabled: { type: Boolean, default: false },

  // Timestamps
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },

  // Sync Management
  isSynced: { type: Boolean, default: false, index: true }
}, {
  timestamps: false,
  strict: false // Allow extra fields like orderVerification
});

module.exports = mongoose.model('Branch', BranchSchema);
