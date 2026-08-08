const mongoose = require('mongoose');

const financeAccountSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['cash', 'bank'], default: 'cash' },
    balance: { type: Number, default: 0 },
    accountNumber: { type: String },
    bankName: { type: String },
    category: { type: String },
    status: { type: String },
    businessId: { type: String },
    branchId: { type: String },
    isSynced: { type: Boolean, default: false },
    lastUpdated: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('FinanceAccount', financeAccountSchema);
