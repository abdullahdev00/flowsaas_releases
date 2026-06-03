const mongoose = require('mongoose');

const AdminSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  displayName: String,
  name: String,
  email: String,
  role: String,
  branchAccess: [String],
  salary: {
    amount: Number,
    frequency: String
  },
  isDeveloper: Boolean,
  walletBalance: { type: Number, default: 0 },
  address: String,
  cnic: String,
  mobileNumber: String,
  joiningDate: String,
  
  // Sync Management
  isSynced: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Admin', AdminSchema);
