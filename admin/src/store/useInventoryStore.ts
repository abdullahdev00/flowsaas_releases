import { create } from 'zustand';
import { db } from '../firebase';
import {
    collection,
    query,
    onSnapshot,
    getDocs,
    type Unsubscribe
} from 'firebase/firestore';

interface InventoryState {
    inventoryValuation: number;
    lastInventoryRefresh: Date | null;
    isRealtimeEnabled: boolean;
    loading: boolean;
    error: string | null;

    // Internal
    _unsubscribe: Unsubscribe | null;

    // Actions
    setRealtimeEnabled: (enabled: boolean) => void;
    fetchInventoryValuation: (branchId?: string | null, businessId?: string | null, isFirebaseLegacy?: boolean) => Promise<void>;
    startSync: (branchId?: string | null, businessId?: string | null, isFirebaseLegacy?: boolean) => void;
    stopSync: () => void;
}

export const useInventoryStore = create<InventoryState>((set, get) => ({
    inventoryValuation: 0,
    lastInventoryRefresh: null,
    isRealtimeEnabled: localStorage.getItem('inventory_realtime') === 'true', // Default to false
    loading: false,
    error: null,
    _unsubscribe: null,

    setRealtimeEnabled: (enabled) => {
        localStorage.setItem('inventory_realtime', String(enabled));
        set({ isRealtimeEnabled: enabled });
        const { startSync, stopSync } = get();
        stopSync();
        startSync();
    },

    fetchInventoryValuation: async (branchId = null, businessId = null, isFirebaseLegacy = false) => {
        set({ loading: true });
        try {
            const q = query(collection(db, 'inventory'));
            const snapshot = await getDocs(q);
            const total = snapshot.docs.reduce((sum, doc) => {
                const data = doc.data();

                // Business isolation
                if (!isFirebaseLegacy && businessId && data.businessId && data.businessId !== businessId) return sum;

                if (branchId && branchId !== 'all') {
                    const itemBranchId = data.branchId || '';
                    const itemBranchIds = data.branchIds || [];
                    const belongsToBranch = itemBranchId === branchId || itemBranchIds.includes(branchId);
                    if (!belongsToBranch) return sum;
                }
                return sum + ((data.quantity || 0) * (data.unitCost || 0));
            }, 0);
            set({ inventoryValuation: total, lastInventoryRefresh: new Date(), loading: false });
        } catch (err: any) {
            set({ error: err.message, loading: false });
        }
    },

    startSync: (branchId = null, businessId = null, isFirebaseLegacy = false) => {
        const { isRealtimeEnabled, stopSync, _unsubscribe } = get();
        if (_unsubscribe) stopSync();

        if (!isRealtimeEnabled) {
            get().fetchInventoryValuation(branchId, businessId, isFirebaseLegacy);
            return;
        }

        const q = query(collection(db, 'inventory'));

        const unsub = onSnapshot(q, (snap) => {
            const total = snap.docs.reduce((sum, doc) => {
                const data = doc.data();

                // Business isolation
                if (!isFirebaseLegacy && businessId && data.businessId && data.businessId !== businessId) return sum;

                if (branchId && branchId !== 'all') {
                    const itemBranchId = data.branchId || '';
                    const itemBranchIds = data.branchIds || [];
                    const belongsToBranch = itemBranchId === branchId || itemBranchIds.includes(branchId);
                    if (!belongsToBranch) return sum;
                }
                return sum + ((data.quantity || 0) * (data.unitCost || 0));
            }, 0);
            set({ inventoryValuation: total, lastInventoryRefresh: new Date(), loading: false });
        }, (err) => {
            set({ error: err.message });
        });

        set({ _unsubscribe: unsub });
    },

    stopSync: () => {
        const { _unsubscribe } = get();
        if (_unsubscribe) {
            _unsubscribe();
            set({ _unsubscribe: null });
        }
    }
}));
