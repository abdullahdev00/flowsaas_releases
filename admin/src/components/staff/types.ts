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
    shiftStart?: string; // "09:00"
    shiftEnd?: string;   // "18:00"
    walletBalance?: number; // Current cash in hand
    loanBalance?: number;   // Personal dues, food, loans, advances
    canAssignStaff?: boolean;
    canEditOrder?: boolean;
    canAddDiscount?: boolean;
    staffRoleAccess?: string[];
    financeAccountAccess?: string[];
    defaultFinanceAccount?: string;
    requireOnlineVerification?: boolean;
    branchAccess?: string[];
    stationId?: string;
    createdAt?: any;
}

export interface AttendanceRecord {
    id: string;
    staffEmail: string;
    staffName: string;
    date: string; // YYYY-MM-DD
    month: string; // YYYY-MM
    status: 'present' | 'absent' | 'leave' | 'half-day';
    checkInTime: any;
    checkOutTime?: any;
    isLate?: boolean;
    isPaid?: boolean;
    markedBy: string;
    branchId?: string;
}
