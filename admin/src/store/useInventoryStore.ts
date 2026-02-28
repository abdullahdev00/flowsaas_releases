import { create } from 'zustand';
import { db } from '../firebase';
import {
    collection,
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
    fetchInventoryValuation: () => Promise<void>;
    startSync: () => void;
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

    fetchInventoryValuation: async () => {
        set({ loading: true });
        try {
            const snapshot = await getDocs(collection(db, 'inventory'));
            const total = snapshot.docs.reduce((sum, doc) => {
                const data = doc.data();
                return sum + ((data.quantity || 0) * (data.unitCost || 0));
            }, 0);
            set({ inventoryValuation: total, lastInventoryRefresh: new Date(), loading: false });
        } catch (err: any) {
            set({ error: err.message, loading: false });
        }
    },

    startSync: () => {
        const { isRealtimeEnabled, stopSync, _unsubscribe } = get();
        if (_unsubscribe) stopSync();

        if (!isRealtimeEnabled) {
            get().fetchInventoryValuation();
            return;
        }

        const unsub = onSnapshot(collection(db, 'inventory'), (snap) => {
            const total = snap.docs.reduce((sum, doc) => {
                const data = doc.data();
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
