const mongoose = require('mongoose');

const receiptSettingSchema = new mongoose.Schema({
    id: { type: String, required: true, default: 'default' }, // Because usually it's one settings document, maybe 'default'
    isSynced: { type: Boolean, default: false },
    lastUpdated: { type: Date, default: Date.now }
}, { 
    strict: false, // Allow any fields since ReceiptSetting is dynamic and complex
    timestamps: true 
});

module.exports = mongoose.model('ReceiptSetting', receiptSettingSchema);
