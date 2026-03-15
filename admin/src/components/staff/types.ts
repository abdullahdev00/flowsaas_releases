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
    stationId?: string;
    createdAt?: any;
}

export interface Shift {
    id: string;
    name: string;
    startTime: string; // "10:00"
    endTime: string;   // "18:00"
    branchId?: string;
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
}
