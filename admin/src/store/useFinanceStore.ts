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
    startSync: (branchId?: string | null) => void;
    stopSync: () => void;
    refreshAll: (branchId?: string | null) => Promise<void>;
}

export const useFinanceStore = create<FinanceState>((set, get) => ({
    accounts: [],
    transactions: [],
    entities: [],
    vaultSnapshots: [],

    loading: false,
    error: null,
    _unsubscribers: [],

    startSync: (branchId = null) => {
        const { stopSync } = get();
        stopSync(); // Safety cleanup

        set({ loading: true });

        const unsubs: Unsubscribe[] = [];

        // 1. Accounts Listener
        let accountsQ = query(collection(db, 'finance_accounts'), orderBy('name', 'asc'));
        if (branchId && branchId !== 'all') {
            accountsQ = query(accountsQ, where('branchId', '==', branchId));
        }
        unsubs.push(onSnapshot(accountsQ, (snap) => {
            set({ accounts: snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceAccount)) });
        }));

        // 2. Transactions Listener
        let txQ = query(collection(db, 'finance_transactions'), orderBy('date', 'desc'), limit(200));
        if (branchId && branchId !== 'all') {
            txQ = query(txQ, where('branchId', '==', branchId));
        }
        unsubs.push(onSnapshot(txQ, (snap) => {
            set({ transactions: snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceTransaction)) });
        }));

        // 3. Suppliers Listener
        let suppliersQ = query(collection(db, 'suppliers'));
        if (branchId && branchId !== 'all') {
            suppliersQ = query(suppliersQ, where('branchId', '==', branchId));
        }
        unsubs.push(onSnapshot(suppliersQ, (snap) => {
            const data = snap.docs.map(doc => ({ id: doc.id, name: doc.data().name, type: 'supplier', balance: doc.data().currentBalance } as Entity));
            set(state => ({ entities: [...state.entities.filter(e => e.type !== 'supplier'), ...data] }));
        }));

        // 4. Staff Listener
        let staffQ = query(collection(db, 'admins'));
        if (branchId && branchId !== 'all') {
            staffQ = query(staffQ, where('branchAccess', 'array-contains', branchId));
        }
        unsubs.push(onSnapshot(staffQ, (snap) => {
            const data = snap.docs
                .map(doc => ({ id: doc.id, ...(doc.data() as any) }))
                .filter((data: any) => 
                    data.isDeveloper !== true && 
                    String(data.isDeveloper).toLowerCase() !== 'true' &&
                    data.isdeveloper !== true &&
                    String(data.isdeveloper).toLowerCase() !== 'true'
                )
                .map(data => ({
                    id: data.id,
                    name: data.displayName,
                    type: (data.role === 'partner' ? 'partner' : 'staff'),
                    balance: data.walletBalance || 0,
                    loanBalance: data.loanBalance || 0,
                    salary: data.salary
                } as Entity));
            set(state => ({ entities: [...state.entities.filter(e => e.type !== 'staff' && e.type !== 'partner'), ...data] }));
        }));

        // 5. Receivable/Customers
        let usersQ = query(collection(db, 'users'), where('ledgerBalance', '>', 0));
        if (branchId && branchId !== 'all') {
            usersQ = query(usersQ, where('branchId', '==', branchId));
        }
        unsubs.push(onSnapshot(usersQ, (snap) => {
            const data = snap.docs.map(doc => ({ id: doc.id, name: doc.data().displayName, type: 'customer', balance: doc.data().ledgerBalance } as Entity));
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
            set({ vaultSnapshots: snap.docs.map(doc => doc.data()), loading: false });
        }));

        set({ _unsubscribers: unsubs });
    },

    stopSync: () => {
        const { _unsubscribers } = get();
        _unsubscribers.forEach(unsub => unsub());
        set({ _unsubscribers: [] });
    },

    refreshAll: async (branchId = null) => {
        set({ loading: true });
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
                supQ = query(supQ, where('branchId', '==', branchId));
                admQ = query(admQ, where('branchAccess', 'array-contains', branchId));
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
                ...sups.docs.map(doc => ({ id: doc.id, name: doc.data().name, type: 'supplier', balance: doc.data().currentBalance } as Entity)),
                ...filteredStaff.map(data => ({
                    id: data.id,
                    name: data.displayName,
                    type: (data.role === 'partner' ? 'partner' : 'staff'),
                    balance: data.walletBalance || 0,
                    loanBalance: data.loanBalance || 0
                } as Entity)),
                ...custs.docs.map(doc => ({ id: doc.id, name: doc.data().displayName, type: 'customer', balance: doc.data().ledgerBalance } as Entity))
            ];

            set({
                accounts: accs.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceAccount)),
                transactions: txs.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceTransaction)),
                entities: allEntities,
                vaultSnapshots: vault.docs.map(doc => doc.data()),
                loading: false
            });
        } catch (err: any) {
            set({ error: err.message, loading: false });
        }
    }
}));
