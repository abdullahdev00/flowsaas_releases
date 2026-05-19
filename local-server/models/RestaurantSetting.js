const mongoose = require('mongoose');

const restaurantSettingSchema = new mongoose.Schema({
    id: { type: String, required: true },
    businessId: { type: String },
    isSynced: { type: Boolean, default: false },
    lastUpdated: { type: Date, default: Date.now }
}, { 
    strict: false,
    timestamps: true 
});

module.exports = mongoose.model('RestaurantSetting', restaurantSettingSchema);
