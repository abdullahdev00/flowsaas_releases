const mongoose = require('mongoose');

const analyticsVaultSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true }, // e.g. YYYY-MM-DD_branchId or YYYY-MM-DD
    branchId: { type: String, required: true },
    isSynced: { type: Boolean, default: false },
    lastUpdated: { type: Date, default: Date.now }
}, {
    strict: false,
    timestamps: true
});

module.exports = mongoose.model('AnalyticsVault', analyticsVaultSchema);
