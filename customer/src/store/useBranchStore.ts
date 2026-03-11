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
    pendingBranchId: string | null;
    pendingBranchName: string | null;
    setBranches: (branches: Branch[]) => void;
    setSelectedBranch: (branch: Branch | null) => void;
    setIsBranchLocked: (locked: boolean) => void;
    detectAndSetBranchFromId: (branchId: string, branchName?: string | null) => Promise<boolean>;
    syncBranches: () => () => void;
}

export const useBranchStore = create<BranchStore>()(
    persist(
        (set, get) => ({
            branches: [],
            selectedBranch: null,
            loading: true,
            isBranchLocked: false,
            pendingBranchId: null,
            pendingBranchName: null,

            setBranches: (branches) => set({ branches, loading: false }),

            setSelectedBranch: (branch) => set({ selectedBranch: branch }),

            setIsBranchLocked: (locked) => set({ isBranchLocked: locked }),
            
            detectAndSetBranchFromId: async (branchId, branchName = null) => {
                const state = get();
                
                // Set pending state capture immediately
                set({ pendingBranchId: branchId, pendingBranchName: branchName });

                // If branches already loaded, try immediate match
                if (state.branches.length > 0) {
                    const match = state.branches.find((b: Branch) => b.id === branchId);
                    if (match) {
                        set({ selectedBranch: match, isBranchLocked: true, pendingBranchId: null, pendingBranchName: null });
                        return true;
                    }
                }
                
                return false;
            },

            syncBranches: () => {
                const q = query(collection(db, 'branches'), where('isActive', '==', true));
                const unsub = onSnapshot(q, (snap) => {
                    const branches = snap.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    } as Branch));
                    set({ branches, loading: false });

                        // Enhanced resolution for pending branch or URL params
                        const current = get();
                        const params = new URLSearchParams(window.location.search);
                        const bid = params.get('bid') || current.pendingBranchId;
                        const bname = params.get('branch')?.trim() || current.pendingBranchName;

                        if (bid || bname) {
                            const match = branches.find(b => 
                                (bid && b.id === bid) || 
                                (bname && b.name.trim() === bname)
                            );
                            if (match) {
                                set({ 
                                    selectedBranch: match, 
                                    isBranchLocked: true,
                                    pendingBranchId: null,
                                    pendingBranchName: null
                                });
                            }
                        }
                }, (error) => {
                    console.error("Error syncing branches:", error);
                    set({ loading: false });
                });
                return unsub;
            }
        }),
        {
            name: 'branch-storage',
            partialize: (state) => ({ 
                selectedBranch: state.selectedBranch,
                isBranchLocked: state.isBranchLocked,
                pendingBranchId: state.pendingBranchId,
                pendingBranchName: state.pendingBranchName
            }),
        }
    )
);
