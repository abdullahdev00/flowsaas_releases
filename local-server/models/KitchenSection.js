const mongoose = require('mongoose');

const KitchenSectionSchema = new mongoose.Schema({
  // Firestore Document ID
  id: { type: String, required: true, unique: true },

  // Core fields
  name: { type: String, required: true },
  categories: { type: [String], default: [] },
  order: { type: Number, default: 0 },
  targetPrepTime: { type: Number, default: 10 }, // minutes

  // Timestamps
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },

  // Sync Management
  isSynced: { type: Boolean, default: false, index: true }
}, {
  timestamps: false,
  strict: false
});

module.exports = mongoose.model('KitchenSection', KitchenSectionSchema);
