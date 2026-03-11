import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface Branch {
    id: string;
    name: string;
    address: string;
    phone: string;
    googleMapUrl?: string;
    isActive: boolean;
}

interface BranchStore {
    branches: Branch[];
    selectedBranch: Branch | null;
    loading: boolean;
    isBranchLocked: boolean;
    setBranches: (branches: Branch[]) => void;
    setSelectedBranch: (branch: Branch | null) => void;
    setIsBranchLocked: (locked: boolean) => void;
    syncBranches: () => () => void;
}

export const useBranchStore = create<BranchStore>()(
    persist(
        (set) => ({
            branches: [],
            selectedBranch: null,
            loading: true,
            isBranchLocked: false,

            setBranches: (branches) => set({ branches, loading: false }),

            setSelectedBranch: (branch) => set({ selectedBranch: branch }),

            setIsBranchLocked: (locked) => set({ isBranchLocked: locked }),

            syncBranches: () => {
                const q = query(collection(db, 'branches'), where('isActive', '==', true));
                const unsub = onSnapshot(q, (snap) => {
                    const branches = snap.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    } as Branch));
                    set({ branches, loading: false });
                }, (error) => {
                    console.error("Error syncing branches:", error);
                    set({ loading: false });
                });
                return unsub;
            }
        }),
        {
            name: 'branch-storage',
            partialize: (state) => ({ selectedBranch: state.selectedBranch }),
        }
    )
);
