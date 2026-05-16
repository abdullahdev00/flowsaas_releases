import { create } from 'zustand';
import { db } from '../firebase';
import {
    collection,
    query,
    onSnapshot,
    orderBy,
    where,
    type Unsubscribe
} from 'firebase/firestore';

interface Branch {
    id: string;
    name: string;
    address: string;
    phone: string;
    phone2?: string;
    ipAddress?: string;
    isActive: boolean;
    isOpen?: boolean;
    showInCustomerApp?: boolean;
    googleMapUrl?: string;
    createdAt?: any;
    updatedAt?: any;
    businessId?: string | null;
    firebaseLegacy?: boolean;
}

interface BranchState {
    branches: Branch[];
    loading: boolean;
    isSynced: boolean;
    _unsub: Unsubscribe | null;
    _activePages: Set<string>;
    _syncKey: string | null;
    
    sync: (pageId: string, businessId?: string | null, isFirebaseLegacy?: boolean) => void;
    unsync: (pageId: string) => void;
}

export const useBranchStore = create<BranchState>((set, get) => ({
    branches: [],
    loading: true,
    isSynced: false,
    _unsub: null,
    _activePages: new Set(),
    _syncKey: null,

    sync: (pageId: string, businessId = null, isFirebaseLegacy = false) => {
        const state = get();

        // 1. Add page to active set
        const newPages = new Set(state._activePages);
        newPages.add(pageId);
        set({ _activePages: newPages });

        const newSyncKey = `${businessId}-${isFirebaseLegacy}`;

        if (state.isSynced && state._syncKey === newSyncKey) {
            return;
        }

        // Clear previous listener if syncKey changed
        if (state._unsub) {
            state._unsub();
        }

        let q;
        console.log(`[useBranchStore] sync called with businessId: ${businessId}, isFirebaseLegacy: ${isFirebaseLegacy}`);
        
        if (!isFirebaseLegacy && businessId) {
            // Strict query: Requires composite index
            console.log(`[useBranchStore] Using strict query with businessId: ${businessId}`);
            q = query(collection(db, 'branches'), where('businessId', '==', businessId), orderBy('name', 'asc'));
        } else {
            // Legacy query: Fetch all, then filter in memory because Firestore cannot query missing fields
            console.log(`[useBranchStore] Using legacy query (fetching all branches)`);
            q = query(collection(db, 'branches'), orderBy('name', 'asc'));
        }

        const unsub = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Branch[];
            
            set({ branches: list, loading: false, isSynced: true, _syncKey: newSyncKey });
        }, (error) => {
            console.error("Error fetching branches:", error);
            set({ loading: false });
        });

        set({ _unsub: unsub, _syncKey: newSyncKey });
    },

    unsync: (pageId: string) => {
        const state = get();
        const newPages = new Set(state._activePages);
        newPages.delete(pageId);
        set({ _activePages: newPages });

        // Unsubscribe if no pages are actively using it
        if (newPages.size === 0 && state._unsub) {
            state._unsub();
            set({ 
                _unsub: null, 
                isSynced: false,
                loading: true 
            });
        }
    }
}));
