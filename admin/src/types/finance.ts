import { Timestamp } from 'firebase/firestore';

export interface FinanceAccount {
    id: string;
    name: string;
    type: 'cash' | 'bank' | 'vault' | 'ledger';
    category: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
    balance: number;
    updatedAt?: any;
    branchId?: string | null;
    branchIds?: string[];
    businessId?: string;
    isSynced?: boolean;
}

export interface FinanceTransaction {
    id: string;
    type: 'income' | 'expense' | 'transfer';
    amount: number;
    fromAccountId?: string;
    toAccountId?: string;
    category: string;
    description: string;
    reference?: string;
    voucherNo: string;
    entityId?: string;
    entityType?: 'supplier' | 'staff' | 'customer' | 'partner';
    entityName?: string;
    staffBalanceType?: 'wallet' | 'loan';
    status: 'posted' | 'pending' | 'pending_verification';
    date: Timestamp;
    businessDate?: string;
    supplierTxId?: string;
    tags?: string[];
    branchId?: string | null;
    branchIds?: string[];
    businessId?: string;
    isSynced?: boolean;
}

export interface Entity {
    id: string;
    name: string;
    type: 'supplier' | 'staff' | 'customer' | 'partner';
    balance?: number;
    loanBalance?: number;
    salary?: {
        amount: number;
        frequency: 'daily' | 'monthly';
    };
    businessId?: string;
    branchId?: string;
    branchIds?: string[];
}
