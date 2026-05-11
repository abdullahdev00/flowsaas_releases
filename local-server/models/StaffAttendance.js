const mongoose = require('mongoose');

const staffAttendanceSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    staffEmail: { type: String, required: true },
    staffName: { type: String },
    date: { type: String, required: true }, // YYYY-MM-DD
    month: { type: String }, // YYYY-MM
    status: { type: String, enum: ['present', 'absent', 'leave', 'half-day'], default: 'present' },
    branchId: { type: String },
    markedAt: { type: String },
    markedBy: { type: String },
    checkInTime: { type: String },
    checkOutTime: { type: String },
    isPaid: { type: Boolean, default: false },
    
    // Salary/Checkout data
    expectedHours: { type: Number },
    workedHours: { type: Number },
    dailyRate: { type: Number },
    hourlyRate: { type: Number },
    earnedAmount: { type: Number },
    
    // Early leave
    isEarlyLeave: { type: Boolean },
    earlyLeaveHours: { type: Number },
    earlyLeaveDeduction: { type: Number },
    earlyLeaveApplied: { type: Boolean },
    
    // Overtime
    isOvertime: { type: Boolean },
    overtimeHours: { type: Number },
    overtimeAmount: { type: Number },
    overtimeApplied: { type: Boolean },

    isSynced: { type: Boolean, default: false },
    lastUpdated: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('StaffAttendance', staffAttendanceSchema);
