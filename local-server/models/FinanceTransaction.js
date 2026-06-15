const mongoose = require('mongoose');

const financeTransactionSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    voucherNo: { type: String, required: true },
    amount: { type: Number, required: true },
    category: { type: String },
    date: { type: String, required: true }, // YYYY-MM-DD
    description: { type: String },
    entityId: { type: String },
    entityName: { type: String },
    entityType: { type: String },
    type: { type: String, enum: ['in', 'out', 'income', 'expense', 'transfer'], required: true },
    method: { type: String },
    accountId: { type: String },
    accountName: { type: String },
    toAccountId: { type: String },
    fromAccountId: { type: String },
    status: { type: String },
    businessDate: { type: String },
    supplierTxId: { type: String },
    businessId: { type: String },
    reference: { type: String },
    addedBy: { type: String },
    branchId: { type: String },
    branchIds: [{ type: String }],
    staffBalanceType: { type: String },
    verifiedBy: { type: String },
    isSynced: { type: Boolean, default: false },
    lastUpdated: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('FinanceTransaction', financeTransactionSchema);
