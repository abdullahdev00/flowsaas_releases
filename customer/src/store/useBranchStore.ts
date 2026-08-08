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
    showInCustomerApp?: boolean;
    requireLocationGPS?: boolean;
    tunnelUrl?: string;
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
                    const branches = snap.docs
                        .map(doc => ({
                            id: doc.id,
                            ...doc.data()
                        } as Branch))
                        .filter(b => b.showInCustomerApp !== false);
                    set({ branches, loading: false });

                        // Enhanced resolution for pending branch or URL params
                        const current = get();
                        const params = new URLSearchParams(window.location.search);
                        const bid = params.get('bid') || current.pendingBranchId;
                        const bname = params.get('branch')?.trim() || current.pendingBranchName;

                        // Check if currently selected branch still exists and update it
                        if (current.selectedBranch) {
                            const updatedBranch = branches.find(b => b.id === current.selectedBranch?.id);
                            if (!updatedBranch) {
                                set({ selectedBranch: null, isBranchLocked: false });
                            } else {
                                set({ selectedBranch: updatedBranch });
                            }
                        }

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

                        // Auto-select if there is exactly ONE branch available and none is selected
                        if (branches.length === 1 && !get().selectedBranch) {
                            set({ selectedBranch: branches[0] });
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
