import { create } from 'zustand';
import { db } from '../firebase';
import {
    collection,
    query,
    onSnapshot,
    orderBy,
    where,
    limit,
    getDocs,
    type Unsubscribe
} from 'firebase/firestore';
import type { FinanceAccount, FinanceTransaction, Entity } from '../types/finance';
import { useLocalServerStore } from './useLocalServerStore';

interface FinanceState {
    accounts: FinanceAccount[];
    transactions: FinanceTransaction[];
    entities: Entity[];
    vaultSnapshots: any[];

    loading: boolean;
    error: string | null;

    // Internal
    _unsubscribers: Unsubscribe[];

    // Actions
    startSync: (branchId: string | null, businessId?: string | null, isFirebaseLegacy?: boolean) => void;
    stopSync: () => void;
    refreshAll: (branchId: string | null, businessId?: string | null, isFirebaseLegacy?: boolean) => Promise<void>;
}

export const useFinanceStore = create<FinanceState>((set, get) => ({
    accounts: [],
    transactions: [],
    entities: [],
    vaultSnapshots: [],

    loading: false,
    error: null,
    _unsubscribers: [],

    startSync: (branchId = null, businessId = null, isFirebaseLegacy = false) => {
        const { stopSync } = get();
        stopSync(); // Safety cleanup

        const localServerStore = useLocalServerStore.getState();
        const isMongoLocal = localServerStore.isMongoLocalEnabled;
        const isSqliteLocal = localServerStore.isSqliteLocalEnabled;

        if (isSqliteLocal) {
            set({ loading: true });

            const syncLocalData = async () => {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    // 1. Fetch Accounts
                    const accountsRows = await sqliteService.query('SELECT data FROM financeaccounts');
                    const rawAccounts = accountsRows.map(r => JSON.parse(r.data));
                    const filteredAccounts = rawAccounts
                        .map((acc: any) => ({
                            id: acc.id || acc._id,
                            name: acc.name,
                            type: acc.type,
                            category: acc.category,
                            balance: acc.balance || 0,
                            status: acc.status || 'active',
                            branchId: acc.branchId,
                            businessId: acc.businessId,
                            isSynced: acc.isSynced
                        } as FinanceAccount))
                        .filter((acc: any) => {
                            if (branchId && branchId !== 'all') {
                                const belongs = acc.branchId === branchId || (acc.branchIds && acc.branchIds.includes(branchId));
                                if (!belongs) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !acc.businessId || acc.businessId === businessId;
                        });

                    // 2. Fetch Transactions
                    const txRows = await sqliteService.query('SELECT data FROM financetransactions');
                    const rawTransactions = txRows.map(r => JSON.parse(r.data));
                    const sortedTransactions = rawTransactions.sort((a, b) => {
                        const dateA = a.date ? new Date(a.date).getTime() : 0;
                        const dateB = b.date ? new Date(b.date).getTime() : 0;
                        return dateB - dateA;
                    });
                    const filteredTransactions = sortedTransactions
                        .map((tx: any) => ({
                            id: tx.id || tx._id,
                            type: tx.type,
                            amount: tx.amount || 0,
                            description: tx.description || '',
                            reference: tx.reference || '',
                            voucherNo: tx.voucherNo || '',
                            date: tx.date ? {
                                toDate: () => new Date(tx.date),
                                seconds: Math.floor(new Date(tx.date).getTime() / 1000)
                            } : null,
                            category: tx.category,
                            entityId: tx.entityId || null,
                            entityType: tx.entityType || null,
                            entityName: tx.entityName || null,
                            staffBalanceType: tx.staffBalanceType || null,
                            status: tx.status || 'posted',
                            businessDate: tx.businessDate || '',
                            supplierTxId: tx.supplierTxId || null,
                            toAccountId: tx.toAccountId || '',
                            fromAccountId: tx.fromAccountId || '',
                            branchId: tx.branchId,
                            branchIds: tx.branchIds,
                            businessId: tx.businessId,
                            isSynced: tx.isSynced
                        } as FinanceTransaction))
                        .filter((tx: any) => {
                            if (branchId && branchId !== 'all') {
                                const belongs = tx.branchId === branchId || (tx.branchIds && tx.branchIds.includes(branchId));
                                if (!belongs) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !tx.businessId || tx.businessId === businessId;
                        });

                    // 3. Fetch Suppliers
                    const supRows = await sqliteService.query('SELECT data FROM suppliers');
                    const rawSuppliers = supRows.map(r => JSON.parse(r.data));
                    const filteredSuppliers = rawSuppliers
                        .map((d: any) => ({
                            id: d.id,
                            name: d.name,
                            type: 'supplier',
                            balance: d.currentBalance || 0,
                            businessId: d.businessId,
                            branchId: d.branchId,
                            branchIds: d.branchIds
                        } as Entity))
                        .filter((ent: Entity) => {
                            if (branchId && branchId !== 'all') {
                                const belongsToBranch = 
                                    ent.branchId === branchId || 
                                    ent.branchId === 'all' ||
                                    (ent.branchIds && (ent.branchIds.includes(branchId) || ent.branchIds.includes('all')));
                                if (!belongsToBranch) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !ent.businessId || ent.businessId === businessId;
                        });

                    // 4. Fetch Staff/Admins
                    const staffRows = await sqliteService.query('SELECT data FROM admins');
                    const rawStaff = staffRows.map(r => JSON.parse(r.data));
                    const filteredStaff = rawStaff
                        .filter((data: any) => 
                            data.isDeveloper !== true && 
                            String(data.isDeveloper).toLowerCase() !== 'true' &&
                            data.isdeveloper !== true &&
                            String(data.isdeveloper).toLowerCase() !== 'true'
                        )
                        .filter((data: any) => {
                            if (branchId && branchId !== 'all') {
                                const hasAccess = 
                                    data.activeBranchId === branchId ||
                                    data.activeBranchId === 'all' ||
                                    (data.branchAccess && (data.branchAccess.includes(branchId) || data.branchAccess.includes('all')));
                                if (!hasAccess) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !data.businessId || data.businessId === businessId;
                        })
                        .map((data: any) => ({
                            id: data.id,
                            name: data.displayName,
                            type: (data.role === 'partner' ? 'partner' : 'staff'),
                            balance: data.walletBalance || 0,
                            loanBalance: data.loanBalance || 0,
                            salary: data.salary,
                            businessId: data.businessId
                        } as Entity));

                    // 5. Fetch Customers (Receivable)
                    const custRows = await sqliteService.query('SELECT data FROM customers');
                    const rawCusts = custRows.map(r => JSON.parse(r.data));
                    const filteredCustomers = rawCusts
                        .filter((d: any) => d.ledgerBalance > 0)
                        .map((d: any) => ({
                            id: d.id,
                            name: d.displayName,
                            type: 'customer',
                            balance: d.ledgerBalance,
                            businessId: d.businessId,
                            branchId: d.branchId
                        } as Entity))
                        .filter((ent: any) => {
                            if (branchId && branchId !== 'all') {
                                if (ent.branchId !== branchId) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !ent.businessId || ent.businessId === businessId;
                        });

                    // 6. Fetch Vault Snapshots (last 30 days)
                    const vaultRows = await sqliteService.query('SELECT data FROM analyticsvaults');
                    const rawVault = vaultRows.map(r => JSON.parse(r.data));
                    const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                    const filteredVault = rawVault
                        .filter((v: any) => {
                            const date = v.metadata?.date || '';
                            return date >= thirtyDaysAgoIso;
                        })
                        .filter((v: any) => {
                            if (branchId && branchId !== 'all') {
                                if (v.branchId !== branchId) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !v.businessId || v.businessId === businessId;
                        });

                    set({
                        accounts: filteredAccounts,
                        transactions: filteredTransactions.slice(0, 200),
                        entities: [...filteredSuppliers, ...filteredStaff, ...filteredCustomers],
                        vaultSnapshots: filteredVault,
                        loading: false
                    });
                } catch (err: any) {
                    set({ error: err.message, loading: false });
                }
            };

            // Call immediately
            syncLocalData();

            // Set up a 5-second polling interval
            const intervalId = setInterval(syncLocalData, 5000);

            // Clean-up handler
            const cleanUp = () => clearInterval(intervalId);
            set({ _unsubscribers: [cleanUp] });
            return;
        }

        if (isMongoLocal) {
            set({ loading: true });

            const syncLocalData = async () => {
                try {
                    const baseUrl = localServerStore.localServerUrl;

                    // 1. Fetch Accounts
                    let accountsUrl = `${baseUrl}/api/finance_accounts`;
                    if (branchId && branchId !== 'all') {
                        accountsUrl += `?branchId=${branchId}`;
                    }
                    const accountsRes = await fetch(accountsUrl);
                    const accountsData = await accountsRes.json();
                    const rawAccounts = accountsData.success ? accountsData.data : [];
                    const filteredAccounts = rawAccounts
                        .map((acc: any) => ({
                            id: acc.id || acc._id,
                            name: acc.name,
                            type: acc.type,
                            category: acc.category,
                            balance: acc.balance || 0,
                            status: acc.status || 'active',
                            branchId: acc.branchId,
                            businessId: acc.businessId,
                            isSynced: acc.isSynced
                        } as FinanceAccount))
                        .filter((acc: any) => {
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !acc.businessId || acc.businessId === businessId;
                        });

                    // 2. Fetch Transactions
                    let txUrl = `${baseUrl}/api/finance_transactions`;
                    if (branchId && branchId !== 'all') {
                        txUrl += `?branchId=${branchId}`;
                    }
                    const txRes = await fetch(txUrl);
                    const txData = await txRes.json();
                    const rawTransactions = txData.success ? txData.data : [];
                    const filteredTransactions = rawTransactions
                        .map((tx: any) => ({
                            id: tx.id || tx._id,
                            type: tx.type,
                            amount: tx.amount || 0,
                            description: tx.description || '',
                            reference: tx.reference || '',
                            voucherNo: tx.voucherNo || '',
                            date: tx.date ? {
                                toDate: () => new Date(tx.date),
                                seconds: Math.floor(new Date(tx.date).getTime() / 1000)
                            } : null,
                            category: tx.category,
                            entityId: tx.entityId || null,
                            entityType: tx.entityType || null,
                            entityName: tx.entityName || null,
                            staffBalanceType: tx.staffBalanceType || null,
                            status: tx.status || 'posted',
                            businessDate: tx.businessDate || '',
                            supplierTxId: tx.supplierTxId || null,
                            toAccountId: tx.toAccountId || '',
                            fromAccountId: tx.fromAccountId || '',
                            branchId: tx.branchId,
                            branchIds: tx.branchIds,
                            businessId: tx.businessId,
                            isSynced: tx.isSynced
                        } as FinanceTransaction))
                        .filter((tx: any) => {
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !tx.businessId || tx.businessId === businessId;
                        });

                    // 3. Fetch Suppliers
                    let supUrl = `${baseUrl}/api/suppliers`;
                    if (branchId && branchId !== 'all') {
                        supUrl += `?branchId=${branchId}`;
                    }
                    const supRes = await fetch(supUrl);
                    const supData = await supRes.json();
                    const rawSuppliers = supData.success ? supData.data : [];
                    const filteredSuppliers = rawSuppliers
                        .map((d: any) => ({
                            id: d.id,
                            name: d.name,
                            type: 'supplier',
                            balance: d.currentBalance || 0,
                            businessId: d.businessId,
                            branchId: d.branchId,
                            branchIds: d.branchIds
                        } as Entity))
                        .filter((ent: Entity) => {
                            if (branchId && branchId !== 'all') {
                                const belongsToBranch = 
                                    ent.branchId === branchId || 
                                    ent.branchId === 'all' ||
                                    (ent.branchIds && (ent.branchIds.includes(branchId) || ent.branchIds.includes('all')));
                                if (!belongsToBranch) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !ent.businessId || ent.businessId === businessId;
                        });

                    // 4. Fetch Staff/Admins
                    let staffUrl = `${baseUrl}/api/admins`;
                    if (branchId && branchId !== 'all') {
                        staffUrl += `?branchId=${branchId}`;
                    }
                    const staffRes = await fetch(staffUrl);
                    const staffData = await staffRes.json();
                    const rawStaff = staffData.success ? staffData.data : [];
                    const filteredStaff = rawStaff
                        .filter((data: any) => 
                            data.isDeveloper !== true && 
                            String(data.isDeveloper).toLowerCase() !== 'true' &&
                            data.isdeveloper !== true &&
                            String(data.isdeveloper).toLowerCase() !== 'true'
                        )
                        .filter((data: any) => {
                            if (branchId && branchId !== 'all') {
                                const hasAccess = 
                                    data.activeBranchId === branchId ||
                                    data.activeBranchId === 'all' ||
                                    (data.branchAccess && (data.branchAccess.includes(branchId) || data.branchAccess.includes('all')));
                                if (!hasAccess) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !data.businessId || data.businessId === businessId;
                        })
                        .map((data: any) => ({
                            id: data.id,
                            name: data.displayName,
                            type: (data.role === 'partner' ? 'partner' : 'staff'),
                            balance: data.walletBalance || 0,
                            loanBalance: data.loanBalance || 0,
                            salary: data.salary,
                            businessId: data.businessId
                        } as Entity));

                    // 5. Fetch Customers (Receivable)
                    let custUrl = `${baseUrl}/api/customers`;
                    const custRes = await fetch(custUrl);
                    const custData = await custRes.json();
                    const rawCusts = custData.success ? custData.data : [];
                    const filteredCustomers = rawCusts
                        .filter((d: any) => d.ledgerBalance > 0)
                        .map((d: any) => ({
                            id: d.id,
                            name: d.displayName,
                            type: 'customer',
                            balance: d.ledgerBalance,
                            businessId: d.businessId,
                            branchId: d.branchId
                        } as Entity))
                        .filter((ent: any) => {
                            if (branchId && branchId !== 'all') {
                                if (ent.branchId !== branchId) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !ent.businessId || ent.businessId === businessId;
                        });

                    // 6. Fetch Vault Snapshots (last 30 days)
                    const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                    let vaultUrl = `${baseUrl}/api/analytics_vault?startDate=${thirtyDaysAgoIso}`;
                    if (branchId && branchId !== 'all') {
                        vaultUrl += `&branchId=${branchId}`;
                    }
                    const vaultRes = await fetch(vaultUrl);
                    const vaultData = await vaultRes.json();
                    const rawVault = vaultData.success ? vaultData.data : [];
                    const filteredVault = rawVault.filter((v: any) => {
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !v.businessId || v.businessId === businessId;
                    });

                    set({
                        accounts: filteredAccounts,
                        transactions: filteredTransactions.slice(0, 200),
                        entities: [...filteredSuppliers, ...filteredStaff, ...filteredCustomers],
                        vaultSnapshots: filteredVault,
                        loading: false
                    });
                } catch (err: any) {
                    set({ error: err.message, loading: false });
                }
            };

            // Call immediately
            syncLocalData();

            // Set up a 5-second polling interval
            const intervalId = setInterval(syncLocalData, 5000);

            // Clean-up handler
            const cleanUp = () => clearInterval(intervalId);
            set({ _unsubscribers: [cleanUp] });
            return;
        }

        const unsubs: Unsubscribe[] = [];

        // 1. Accounts Listener
        let accountsQ = query(collection(db, 'finance_accounts'), orderBy('name', 'asc'));
        if (branchId && branchId !== 'all') {
            accountsQ = query(accountsQ, where('branchId', '==', branchId));
        }
        unsubs.push(onSnapshot(accountsQ, (snap) => {
            const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceAccount));
            const filtered = list.filter(acc => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                return !acc.businessId || acc.businessId === businessId;
            });
            set({ accounts: filtered });
        }));

        // 2. Transactions Listener
        let txQ = query(collection(db, 'finance_transactions'), orderBy('date', 'desc'), limit(200));
        if (branchId && branchId !== 'all') {
            txQ = query(txQ, where('branchId', '==', branchId));
        }
        unsubs.push(onSnapshot(txQ, (snap) => {
            const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceTransaction));
            const filtered = list.filter(tx => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                return !tx.businessId || tx.businessId === businessId;
            });
            set({ transactions: filtered });
        }));

        // 3. Suppliers Listener
        let suppliersQ = query(collection(db, 'suppliers'));
        unsubs.push(onSnapshot(suppliersQ, (snap) => {
            const data = snap.docs
                .map(doc => {
                    const d = doc.data();
                    return { 
                        id: doc.id, 
                        name: d.name, 
                        type: 'supplier', 
                        balance: d.currentBalance || 0, 
                        businessId: d.businessId,
                        branchId: d.branchId,
                        branchIds: d.branchIds
                    } as Entity;
                })
                .filter(ent => {
                    // Branch Filter (JS side to handle legacy branchId vs branchIds)
                    if (branchId && branchId !== 'all') {
                        const belongsToBranch = 
                            ent.branchId === branchId || 
                            ent.branchId === 'all' ||
                            (ent.branchIds && (ent.branchIds.includes(branchId) || ent.branchIds.includes('all')));
                        if (!belongsToBranch) return false;
                    }

                    // Business Filter
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !ent.businessId || ent.businessId === businessId;
                });
            set(state => ({ entities: [...state.entities.filter(e => e.type !== 'supplier'), ...data] }));
        }));

        // 4. Staff Listener
        let staffQ = query(collection(db, 'admins'));
        unsubs.push(onSnapshot(staffQ, (snap) => {
            const data = snap.docs
                .map(doc => ({ id: doc.id, ...(doc.data() as any) }))
                .filter((data: any) => 
                    data.isDeveloper !== true && 
                    String(data.isDeveloper).toLowerCase() !== 'true' &&
                    data.isdeveloper !== true &&
                    String(data.isdeveloper).toLowerCase() !== 'true'
                )
                .filter(data => {
                    // Branch Filter
                    if (branchId && branchId !== 'all') {
                        const hasAccess = 
                            data.activeBranchId === branchId ||
                            data.activeBranchId === 'all' ||
                            (data.branchAccess && (data.branchAccess.includes(branchId) || data.branchAccess.includes('all')));
                        if (!hasAccess) return false;
                    }

                    // Business Filter
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !data.businessId || data.businessId === businessId;
                })
                .map(data => ({
                    id: data.id,
                    name: data.displayName,
                    type: (data.role === 'partner' ? 'partner' : 'staff'),
                    balance: data.walletBalance || 0,
                    loanBalance: data.loanBalance || 0,
                    salary: data.salary,
                    businessId: data.businessId
                } as Entity));
            set(state => ({ entities: [...state.entities.filter(e => e.type !== 'staff' && e.type !== 'partner'), ...data] }));
        }));

        // 5. Receivable/Customers
        let usersQ = query(collection(db, 'users'), where('ledgerBalance', '>', 0));
        if (branchId && branchId !== 'all') {
            usersQ = query(usersQ, where('branchId', '==', branchId));
        }
        unsubs.push(onSnapshot(usersQ, (snap) => {
            const data = snap.docs
                .map(doc => ({ id: doc.id, name: doc.data().displayName, type: 'customer', balance: doc.data().ledgerBalance, businessId: doc.data().businessId } as Entity))
                .filter(ent => {
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !ent.businessId || ent.businessId === businessId;
                });
            set(state => ({ entities: [...state.entities.filter(e => e.type !== 'customer'), ...data] }));
        }));

        // 6. Vault Snapshots (Last 30 days)
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        let vaultQ = query(
            collection(db, 'analytics_vault'),
            where('metadata.date', '>=', thirtyDaysAgo.toISOString().split('T')[0]),
            orderBy('metadata.date', 'desc')
        );
        if (branchId && branchId !== 'all') {
            vaultQ = query(vaultQ, where('branchId', '==', branchId));
        }
        unsubs.push(onSnapshot(vaultQ, (snap) => {
            const list = snap.docs.map(doc => doc.data());
            const filtered = list.filter(v => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                return !v.businessId || v.businessId === businessId;
            });
            set({ vaultSnapshots: filtered, loading: false });
        }));

        set({ _unsubscribers: unsubs });
    },

    stopSync: () => {
        const { _unsubscribers } = get();
        _unsubscribers.forEach(unsub => unsub());
        set({ _unsubscribers: [] });
    },

    refreshAll: async (branchId = null, businessId = null, isFirebaseLegacy = false) => {
        set({ loading: true });
        const localServerStore = useLocalServerStore.getState();
        const isMongoLocal = localServerStore.isMongoLocalEnabled;
        const isSqliteLocal = localServerStore.isSqliteLocalEnabled;

        if (isSqliteLocal) {
            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                // 1. Fetch Accounts
                const accountsRows = await sqliteService.query('SELECT data FROM financeaccounts');
                const rawAccounts = accountsRows.map(r => JSON.parse(r.data));
                const filteredAccounts = rawAccounts
                    .map((acc: any) => ({
                        id: acc.id || acc._id,
                        name: acc.name,
                        type: acc.type,
                        category: acc.category,
                        balance: acc.balance || 0,
                        status: acc.status || 'active',
                        branchId: acc.branchId,
                        businessId: acc.businessId,
                        isSynced: acc.isSynced
                    } as FinanceAccount))
                    .filter((acc: any) => {
                        if (branchId && branchId !== 'all') {
                            const belongs = acc.branchId === branchId || (acc.branchIds && acc.branchIds.includes(branchId));
                            if (!belongs) return false;
                        }
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !acc.businessId || acc.businessId === businessId;
                    });

                // 2. Fetch Transactions
                const txRows = await sqliteService.query('SELECT data FROM financetransactions');
                const rawTransactions = txRows.map(r => JSON.parse(r.data));
                const sortedTransactions = rawTransactions.sort((a, b) => {
                    const dateA = a.date ? new Date(a.date).getTime() : 0;
                    const dateB = b.date ? new Date(b.date).getTime() : 0;
                    return dateB - dateA;
                });
                const filteredTransactions = sortedTransactions
                    .map((tx: any) => ({
                        id: tx.id || tx._id,
                        type: tx.type,
                        amount: tx.amount || 0,
                        description: tx.description || '',
                        reference: tx.reference || '',
                        voucherNo: tx.voucherNo || '',
                        date: tx.date ? {
                            toDate: () => new Date(tx.date),
                            seconds: Math.floor(new Date(tx.date).getTime() / 1000)
                        } : null,
                        category: tx.category,
                        entityId: tx.entityId || null,
                        entityType: tx.entityType || null,
                        entityName: tx.entityName || null,
                        staffBalanceType: tx.staffBalanceType || null,
                        status: tx.status || 'posted',
                        businessDate: tx.businessDate || '',
                        supplierTxId: tx.supplierTxId || null,
                        toAccountId: tx.toAccountId || '',
                        fromAccountId: tx.fromAccountId || '',
                        branchId: tx.branchId,
                        branchIds: tx.branchIds,
                        businessId: tx.businessId,
                        isSynced: tx.isSynced
                    } as FinanceTransaction))
                    .filter((tx: any) => {
                        if (branchId && branchId !== 'all') {
                            const belongs = tx.branchId === branchId || (tx.branchIds && tx.branchIds.includes(branchId));
                            if (!belongs) return false;
                        }
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !tx.businessId || tx.businessId === businessId;
                    });

                // 3. Fetch Suppliers
                const supRows = await sqliteService.query('SELECT data FROM suppliers');
                const rawSuppliers = supRows.map(r => JSON.parse(r.data));
                const filteredSuppliers = rawSuppliers
                    .map((d: any) => ({
                        id: d.id,
                        name: d.name,
                        type: 'supplier',
                        balance: d.currentBalance || 0,
                        businessId: d.businessId,
                        branchId: d.branchId,
                        branchIds: d.branchIds
                    } as Entity))
                    .filter((ent: Entity) => {
                        if (branchId && branchId !== 'all') {
                            const belongsToBranch = 
                                ent.branchId === branchId || 
                                ent.branchId === 'all' ||
                                (ent.branchIds && (ent.branchIds.includes(branchId) || ent.branchIds.includes('all')));
                            if (!belongsToBranch) return false;
                        }
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !ent.businessId || ent.businessId === businessId;
                    });

                // 4. Fetch Staff/Admins
                const staffRows = await sqliteService.query('SELECT data FROM admins');
                const rawStaff = staffRows.map(r => JSON.parse(r.data));
                const filteredStaff = rawStaff
                    .filter((data: any) => 
                        data.isDeveloper !== true && 
                        String(data.isDeveloper).toLowerCase() !== 'true' &&
                        data.isdeveloper !== true &&
                        String(data.isdeveloper).toLowerCase() !== 'true'
                    )
                    .filter((data: any) => {
                        if (branchId && branchId !== 'all') {
                            const hasAccess = 
                                data.activeBranchId === branchId ||
                                data.activeBranchId === 'all' ||
                                (data.branchAccess && (data.branchAccess.includes(branchId) || data.branchAccess.includes('all')));
                            if (!hasAccess) return false;
                        }
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !data.businessId || data.businessId === businessId;
                    })
                    .map((data: any) => ({
                        id: data.id,
                        name: data.displayName,
                        type: (data.role === 'partner' ? 'partner' : 'staff'),
                        balance: data.walletBalance || 0,
                        loanBalance: data.loanBalance || 0,
                        salary: data.salary,
                        businessId: data.businessId
                    } as Entity));

                // 5. Fetch Customers (Receivable)
                const custRows = await sqliteService.query('SELECT data FROM customers');
                const rawCusts = custRows.map(r => JSON.parse(r.data));
                const filteredCustomers = rawCusts
                    .filter((d: any) => d.ledgerBalance > 0)
                    .map((d: any) => ({
                        id: d.id,
                        name: d.displayName,
                        type: 'customer',
                        balance: d.ledgerBalance,
                        businessId: d.businessId,
                        branchId: d.branchId
                    } as Entity))
                    .filter((ent: any) => {
                        if (branchId && branchId !== 'all') {
                            if (ent.branchId !== branchId) return false;
                        }
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !ent.businessId || ent.businessId === businessId;
                    });

                // 6. Fetch Vault Snapshots (last 30 days)
                const vaultRows = await sqliteService.query('SELECT data FROM analyticsvaults');
                const rawVault = vaultRows.map(r => JSON.parse(r.data));
                const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                const filteredVault = rawVault
                    .filter((v: any) => {
                        const date = v.metadata?.date || '';
                        return date >= thirtyDaysAgoIso;
                    })
                    .filter((v: any) => {
                        if (branchId && branchId !== 'all') {
                            if (v.branchId !== branchId) return false;
                        }
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !v.businessId || v.businessId === businessId;
                    });

                set({
                    accounts: filteredAccounts,
                    transactions: filteredTransactions.slice(0, 200),
                    entities: [...filteredSuppliers, ...filteredStaff, ...filteredCustomers],
                    vaultSnapshots: filteredVault,
                    loading: false
                });
            } catch (err: any) {
                set({ error: err.message, loading: false });
            }
            return;
        }

        if (isMongoLocal) {
            try {
                const baseUrl = localServerStore.localServerUrl;

                // 1. Fetch Accounts
                let accountsUrl = `${baseUrl}/api/finance_accounts`;
                if (branchId && branchId !== 'all') {
                    accountsUrl += `?branchId=${branchId}`;
                }
                const accountsRes = await fetch(accountsUrl);
                const accountsData = await accountsRes.json();
                const rawAccounts = accountsData.success ? accountsData.data : [];
                const filteredAccounts = rawAccounts
                    .map((acc: any) => ({
                        id: acc.id || acc._id,
                        name: acc.name,
                        type: acc.type,
                        category: acc.category,
                        balance: acc.balance || 0,
                        status: acc.status || 'active',
                        branchId: acc.branchId,
                        businessId: acc.businessId,
                        isSynced: acc.isSynced
                    } as FinanceAccount))
                    .filter((acc: any) => {
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !acc.businessId || acc.businessId === businessId;
                    });

                // 2. Fetch Transactions
                let txUrl = `${baseUrl}/api/finance_transactions`;
                if (branchId && branchId !== 'all') {
                    txUrl += `?branchId=${branchId}`;
                }
                const txRes = await fetch(txUrl);
                const txData = await txRes.json();
                const rawTransactions = txData.success ? txData.data : [];
                const filteredTransactions = rawTransactions
                    .map((tx: any) => ({
                        id: tx.id || tx._id,
                        type: tx.type,
                        amount: tx.amount || 0,
                        description: tx.description || '',
                        reference: tx.reference || '',
                        voucherNo: tx.voucherNo || '',
                        date: tx.date ? {
                            toDate: () => new Date(tx.date),
                            seconds: Math.floor(new Date(tx.date).getTime() / 1000)
                        } : null,
                        category: tx.category,
                        entityId: tx.entityId || null,
                        entityType: tx.entityType || null,
                        entityName: tx.entityName || null,
                        staffBalanceType: tx.staffBalanceType || null,
                        status: tx.status || 'posted',
                        businessDate: tx.businessDate || '',
                        supplierTxId: tx.supplierTxId || null,
                        toAccountId: tx.toAccountId || '',
                        fromAccountId: tx.fromAccountId || '',
                        branchId: tx.branchId,
                        branchIds: tx.branchIds,
                        businessId: tx.businessId,
                        isSynced: tx.isSynced
                    } as FinanceTransaction))
                    .filter((tx: any) => {
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !tx.businessId || tx.businessId === businessId;
                    });

                // 3. Fetch Suppliers
                let supUrl = `${baseUrl}/api/suppliers`;
                if (branchId && branchId !== 'all') {
                    supUrl += `?branchId=${branchId}`;
                }
                const supRes = await fetch(supUrl);
                const supData = await supRes.json();
                const rawSuppliers = supData.success ? supData.data : [];
                const filteredSuppliers = rawSuppliers
                    .map((d: any) => ({
                        id: d.id,
                        name: d.name,
                        type: 'supplier',
                        balance: d.currentBalance || 0,
                        businessId: d.businessId,
                        branchId: d.branchId,
                        branchIds: d.branchIds
                    } as Entity))
                    .filter((ent: Entity) => {
                        if (branchId && branchId !== 'all') {
                            const belongsToBranch = 
                                ent.branchId === branchId || 
                                ent.branchId === 'all' ||
                                (ent.branchIds && (ent.branchIds.includes(branchId) || ent.branchIds.includes('all')));
                            if (!belongsToBranch) return false;
                        }
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !ent.businessId || ent.businessId === businessId;
                    });

                // 4. Fetch Staff/Admins
                let staffUrl = `${baseUrl}/api/admins`;
                if (branchId && branchId !== 'all') {
                    staffUrl += `?branchId=${branchId}`;
                }
                const staffRes = await fetch(staffUrl);
                const staffData = await staffRes.json();
                const rawStaff = staffData.success ? staffData.data : [];
                const filteredStaff = rawStaff
                    .filter((data: any) => 
                        data.isDeveloper !== true && 
                        String(data.isDeveloper).toLowerCase() !== 'true' &&
                        data.isdeveloper !== true &&
                        String(data.isdeveloper).toLowerCase() !== 'true'
                    )
                    .filter((data: any) => {
                        if (branchId && branchId !== 'all') {
                            const hasAccess = 
                                data.activeBranchId === branchId ||
                                data.activeBranchId === 'all' ||
                                (data.branchAccess && (data.branchAccess.includes(branchId) || data.branchAccess.includes('all')));
                            if (!hasAccess) return false;
                        }
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !data.businessId || data.businessId === businessId;
                    })
                    .map((data: any) => ({
                        id: data.id,
                        name: data.displayName,
                        type: (data.role === 'partner' ? 'partner' : 'staff'),
                        balance: data.walletBalance || 0,
                        loanBalance: data.loanBalance || 0,
                        salary: data.salary,
                        businessId: data.businessId
                    } as Entity));

                // 5. Fetch Customers (Receivable)
                let custUrl = `${baseUrl}/api/customers`;
                const custRes = await fetch(custUrl);
                const custData = await custRes.json();
                const rawCusts = custData.success ? custData.data : [];
                const filteredCustomers = rawCusts
                    .filter((d: any) => d.ledgerBalance > 0)
                    .map((d: any) => ({
                            id: d.id,
                            name: d.displayName,
                            type: 'customer',
                            balance: d.ledgerBalance,
                            businessId: d.businessId,
                            branchId: d.branchId
                        } as Entity))
                        .filter((ent: any) => {
                            if (branchId && branchId !== 'all') {
                                if (ent.branchId !== branchId) return false;
                            }
                            if (isFirebaseLegacy) return true;
                            if (!businessId) return true;
                            return !ent.businessId || ent.businessId === businessId;
                        });

                    // 6. Fetch Vault Snapshots (last 30 days)
                    const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                    let vaultUrl = `${baseUrl}/api/analytics_vault?startDate=${thirtyDaysAgoIso}`;
                    if (branchId && branchId !== 'all') {
                        vaultUrl += `&branchId=${branchId}`;
                    }
                    const vaultRes = await fetch(vaultUrl);
                    const vaultData = await vaultRes.json();
                    const rawVault = vaultData.success ? vaultData.data : [];
                    const filteredVault = rawVault.filter((v: any) => {
                        if (isFirebaseLegacy) return true;
                        if (!businessId) return true;
                        return !v.businessId || v.businessId === businessId;
                    });

                    set({
                        accounts: filteredAccounts,
                        transactions: filteredTransactions.slice(0, 200),
                        entities: [...filteredSuppliers, ...filteredStaff, ...filteredCustomers],
                        vaultSnapshots: filteredVault,
                        loading: false
                    });
                } catch (err: any) {
                    set({ error: err.message, loading: false });
                }
                return;
            }

        try {
            const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

            let accQ = query(collection(db, 'finance_accounts'), orderBy('name', 'asc'));
            let txQ = query(collection(db, 'finance_transactions'), orderBy('date', 'desc'), limit(200));
            let supQ = query(collection(db, 'suppliers'));
            let admQ = query(collection(db, 'admins'));
            let usrQ = query(collection(db, 'users'), where('ledgerBalance', '>', 0));
            let vltQ = query(collection(db, 'analytics_vault'), where('metadata.date', '>=', thirtyDaysAgoIso), orderBy('metadata.date', 'desc'));

            if (branchId && branchId !== 'all') {
                accQ = query(accQ, where('branchId', '==', branchId));
                txQ = query(txQ, where('branchId', '==', branchId));
                usrQ = query(usrQ, where('branchId', '==', branchId));
                vltQ = query(vltQ, where('branchId', '==', branchId));
            }

            const [accs, txs, sups, staff, custs, vault] = await Promise.all([
                getDocs(accQ),
                getDocs(txQ),
                getDocs(supQ),
                getDocs(admQ),
                getDocs(usrQ),
                getDocs(vltQ)
            ]);

            const filteredStaff = staff.docs
                .map(doc => ({ id: doc.id, ...(doc.data() as any) }))
                .filter((data: any) => 
                    data.isDeveloper !== true && 
                    String(data.isDeveloper).toLowerCase() !== 'true' &&
                    data.isdeveloper !== true &&
                    String(data.isdeveloper).toLowerCase() !== 'true'
                );

            const allEntities: Entity[] = [
                ...sups.docs.map(doc => {
                    const d = doc.data();
                    return { 
                        id: doc.id, 
                        name: d.name, 
                        type: 'supplier', 
                        balance: d.currentBalance || 0,
                        businessId: d.businessId,
                        branchId: d.branchId,
                        branchIds: d.branchIds
                    } as Entity;
                }).filter(ent => {
                    if (branchId && branchId !== 'all') {
                        const belongs = ent.branchId === branchId || ent.branchId === 'all' || (ent.branchIds && (ent.branchIds.includes(branchId) || ent.branchIds.includes('all')));
                        if (!belongs) return false;
                    }
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !ent.businessId || ent.businessId === businessId;
                }),
                ...filteredStaff.filter(data => {
                    if (branchId && branchId !== 'all') {
                        const hasAccess = data.activeBranchId === branchId || data.activeBranchId === 'all' || (data.branchAccess && (data.branchAccess.includes(branchId) || data.branchAccess.includes('all')));
                        if (!hasAccess) return false;
                    }
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !data.businessId || data.businessId === businessId;
                }).map(data => ({
                    id: data.id,
                    name: data.displayName,
                    type: (data.role === 'partner' ? 'partner' : 'staff'),
                    balance: data.walletBalance || 0,
                    loanBalance: data.loanBalance || 0,
                    businessId: data.businessId
                } as Entity)),
                ...custs.docs.map(doc => ({ 
                    id: doc.id, 
                    name: doc.data().displayName, 
                    type: 'customer', 
                    balance: doc.data().ledgerBalance || 0,
                    businessId: doc.data().businessId
                } as Entity)).filter(ent => {
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !ent.businessId || ent.businessId === businessId;
                })
            ];

            set({
                accounts: accs.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceAccount)).filter(a => isFirebaseLegacy || !businessId || !a.businessId || a.businessId === businessId),
                transactions: txs.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceTransaction)).filter(t => isFirebaseLegacy || !businessId || !t.businessId || t.businessId === businessId),
                entities: allEntities.filter(e => isFirebaseLegacy || !businessId || !(e as any).businessId || (e as any).businessId === businessId),
                vaultSnapshots: vault.docs.map(doc => doc.data()).filter(v => isFirebaseLegacy || !businessId || !v.businessId || v.businessId === businessId),
                loading: false
            });
        } catch (err: any) {
            set({ error: err.message, loading: false });
        }
    }
}));
