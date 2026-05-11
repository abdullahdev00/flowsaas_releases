const mongoose = require('mongoose');

const DeletionLogSchema = new mongoose.Schema({
  itemId: { type: String, required: true },
  collectionName: { type: String, required: true }, // 'products', 'categories', etc.
  deletedAt: { type: Date, default: Date.now },
  isSynced: { type: Boolean, default: false }
}, { 
  timestamps: true 
});

module.exports = mongoose.model('DeletionLog', DeletionLogSchema);
