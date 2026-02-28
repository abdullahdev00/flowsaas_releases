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
    startSync: () => void;
    stopSync: () => void;
    refreshAll: () => Promise<void>;
}

export const useFinanceStore = create<FinanceState>((set, get) => ({
    accounts: [],
    transactions: [],
    entities: [],
    vaultSnapshots: [],

    loading: false,
    error: null,
    _unsubscribers: [],

    startSync: () => {
        const { stopSync } = get();
        stopSync(); // Safety cleanup

        set({ loading: true });

        const unsubs: Unsubscribe[] = [];

        // 1. Accounts Listener
        unsubs.push(onSnapshot(query(collection(db, 'finance_accounts'), orderBy('name', 'asc')), (snap) => {
            set({ accounts: snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceAccount)) });
        }));

        // 2. Transactions Listener
        unsubs.push(onSnapshot(query(collection(db, 'finance_transactions'), orderBy('date', 'desc'), limit(200)), (snap) => {
            set({ transactions: snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as FinanceTransaction)) });
        }));

        // 3. Suppliers Listener
        unsubs.push(onSnapshot(collection(db, 'suppliers'), (snap) => {
            const data = snap.docs.map(doc => ({ id: doc.id, name: doc.data().name, type: 'supplier', balance: doc.data().currentBalance } as Entity));
            set(state => ({ entities: [...state.entities.filter(e => e.type !== 'supplier'), ...data] }));
        }));

        // 4. Staff Listener
        unsubs.push(onSnapshot(collection(db, 'admins'), (snap) => {
            const data = snap.docs.map(doc => ({
                id: doc.id,
                name: doc.data().displayName,
                type: (doc.data().role === 'partner' ? 'partner' : 'staff'),
                balance: doc.data().walletBalance || 0,
                loanBalance: doc.data().loanBalance || 0,
                salary: doc.data().salary
            } as Entity));
            set(state => ({ entities: [...state.entities.filter(e => e.type !== 'staff' && e.type !== 'partner'), ...data] }));
        }));

        // 5. Receivable/Customers
        unsubs.push(onSnapshot(query(collection(db, 'users'), where('ledgerBalance', '>', 0)), (snap) => {
            const data = snap.docs.map(doc => ({ id: doc.id, name: doc.data().displayName, type: 'customer', balance: doc.data().ledgerBalance } as Entity));
            set(state => ({ entities: [...state.entities.filter(e => e.type !== 'customer'), ...data] }));
        }));

        // 6. Vault Snapshots (Last 30 days)
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        unsubs.push(onSnapshot(query(
            collection(db, 'analytics_vault'),
            where('metadata.date', '>=', thirtyDaysAgo.toISOString().split('T')[0]),
            orderBy('metadata.date', 'desc')
        ), (snap) => {
            set({ vaultSnapshots: snap.docs.map(doc => doc.data()), loading: false });
        }));

        set({ _unsubscribers: unsubs });
    },

    stopSync: () => {
        const { _unsubscribers } = get();
        _unsubscribers.forEach(unsub => unsub());
        set({ _unsubscribers: [] });
    },

    refreshAll: async () => {
        set({ loading: true });
        try {
            const [accs, txs, sups, staff, custs, vault] = await Promise.all([
                getDocs(query(collection(db, 'finance_accounts'), orderBy('name', 'asc'))),
                getDocs(query(collection(db, 'finance_transactions'), orderBy('date', 'desc'), limit(200))),
                getDocs(collection(db, 'suppliers')),
                getDocs(collection(db, 'admins')),
                getDocs(query(collection(db, 'users'), where('ledgerBalance', '>', 0))),
                getDocs(query(
                    collection(db, 'analytics_vault'),
                    where('metadata.date', '>=', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]),
                    orderBy('metadata.date', 'desc')
                ))
            ]);

            const allEntities: Entity[] = [
                ...sups.docs.map(doc => ({ id: doc.id, name: doc.data().name, type: 'supplier', balance: doc.data().currentBalance } as Entity)),
                ...staff.docs.map(doc => ({
                    id: doc.id,
                    name: doc.data().displayName,
                    type: (doc.data().role === 'partner' ? 'partner' : 'staff'),
                    balance: doc.data().walletBalance || 0,
                    loanBalance: doc.data().loanBalance || 0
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
