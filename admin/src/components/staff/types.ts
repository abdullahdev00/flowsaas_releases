export interface Staff {
    id: string;
    email: string;
    displayName: string;
    role: string;
    permissions: string[];
    categoryAccess?: string[];
    deliveryMethodAccess?: string[];
    salary?: {
        amount: number;
        frequency: 'daily' | 'monthly';
        overtimeEnabled?: boolean;      // Allow overtime pay
        overtimeMultiplier?: number;     // e.g. 1.5x
    };
    shiftId?: string;
    shiftStart?: string; // "09:00" - legacy or fallback
    shiftEnd?: string;   // "18:00" - legacy or fallback
    walletBalance?: number; // Current cash in hand
    loanBalance?: number;   // Personal dues, food, loans, advances
    canAssignStaff?: boolean;
    canEditOrder?: boolean;
    allowedQuantityReductionStatuses?: string[];
    canUpdateOrderStatus?: boolean;
    allowedStatusUpdates?: string[];
    canAddDiscount?: boolean;
    staffRoleAccess?: string[];
    financeAccountAccess?: string[];
    defaultFinanceAccount?: string;
    requireOnlineVerification?: boolean;
    branchAccess?: string[];
    websiteOrdersOnly?: boolean;
    stationId?: string;
    address?: string;
    cnic?: string;
    mobileNumber?: string;
    joiningDate?: string;
    isOnDuty?: boolean;
    isOnline?: boolean;
    lastDutyAt?: string;
    createdAt?: any;
}

export interface Shift {
    id: string;
    name: string;
    startTime: string; // "10:00"
    endTime: string;   // "18:00"
    branchId?: string;
    businessId?: string;
}

export interface AttendanceRecord {
    id: string;
    staffEmail: string;
    staffName: string;
    date: string; // YYYY-MM-DD
    month: string; // YYYY-MM
    status: 'present' | 'absent' | 'leave' | 'half-day';
    shiftId?: string;
    shiftName?: string;
    checkInTime: any;
    checkOutTime?: any;
    isLate?: boolean;
    isPaid?: boolean;
    markedBy: string;
    branchId?: string;
    businessId?: string;

    // ─── Salary Tracking Fields ───
    expectedHours?: number;        // Shift duration in hours
    workedHours?: number;          // Actual worked hours
    dailyRate?: number;            // Calculated daily rate for that day
    hourlyRate?: number;           // Calculated hourly rate
    earnedAmount?: number;         // Final earned amount for the day

    // Early leave
    isEarlyLeave?: boolean;
    earlyLeaveHours?: number;      // Hours left early
    earlyLeaveDeduction?: number;  // Amount deducted
    earlyLeaveApplied?: boolean;   // Whether deduction was applied

    // Overtime
    isOvertime?: boolean;
    overtimeHours?: number;        // Extra hours worked
    overtimeAmount?: number;       // Additional overtime pay
    overtimeApplied?: boolean;     // Whether overtime pay was added
}
