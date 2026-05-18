const mongoose = require('mongoose');

const CouponSchema = new mongoose.Schema({
  // Firestore Document ID
  id: { type: String, required: true, unique: true },

  // Core fields
  code: { type: String, required: true, index: true },
  type: { type: String, required: true }, // 'percentage', 'fixed', 'free_item'
  value: { type: Number, default: 0 },
  minOrderAmount: { type: Number, default: 0 },
  usageLimit: { type: Number, default: 1 },
  usedCount: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },

  // Branch targeting
  branchId: { type: String, default: 'all' },
  branchIds: { type: [String], default: ['all'] },
  businessId: { type: String, default: '' },

  // Free item fields
  freeItemId: { type: String, default: '' },
  freeItemTitle: { type: String, default: '' },

  // Timestamps
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },

  // Sync Management
  isSynced: { type: Boolean, default: false, index: true }
}, {
  timestamps: false,
  strict: false // Allow extra fields like freeItems array
});

module.exports = mongoose.model('Coupon', CouponSchema);
