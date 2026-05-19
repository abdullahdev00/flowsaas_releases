const mongoose = require('mongoose');

const securityConfigSchema = new mongoose.Schema({
    id: { type: String, required: true },
    businessId: { type: String },
    isSynced: { type: Boolean, default: false },
    lastUpdated: { type: Date, default: Date.now }
}, { 
    strict: false,
    timestamps: true 
});

module.exports = mongoose.model('SecurityConfig', securityConfigSchema);
