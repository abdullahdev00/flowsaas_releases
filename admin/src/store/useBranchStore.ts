import { create } from 'zustand';
import { db } from '../firebase';
import {
    collection,
    query,
    onSnapshot,
    orderBy,
    type Unsubscribe
} from 'firebase/firestore';
import axios from 'axios';
import { useLocalServerStore } from './useLocalServerStore';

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
    tunnelUrl?: string;
}

interface BranchState {
    branches: Branch[];
    loading: boolean;
    isSynced: boolean;
    _unsub: Unsubscribe | null;
    _pollingInterval: ReturnType<typeof setInterval> | null;
    _activePages: Set<string>;
    _syncKey: string | null;
    
    sync: (pageId: string, businessId?: string | null, isFirebaseLegacy?: boolean) => void;
    unsync: (pageId: string) => void;
    refresh: (businessId?: string | null, isFirebaseLegacy?: boolean) => Promise<void>;
}

export const useBranchStore = create<BranchState>((set, get) => ({
    branches: [],
    loading: true,
    isSynced: false,
    _unsub: null,
    _pollingInterval: null,
    _activePages: new Set(),
    _syncKey: null,

    sync: (pageId: string, businessId = null, isFirebaseLegacy = false) => {
        const state = get();

        // 1. Add page to active set
        const newPages = new Set(state._activePages);
        newPages.add(pageId);
        set({ _activePages: newPages });

        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isTauriSqliteEnabled } = useLocalServerStore.getState();
        const newSyncKey = `${businessId}-${isFirebaseLegacy}-${isMongoLocalEnabled}-${isSqliteLocalEnabled}-${isTauriSqliteEnabled}`;

        if (state.isSynced && state._syncKey === newSyncKey) {
            return;
        }

        // Clear previous listeners/intervals
        if (state._unsub) {
            state._unsub();
            set({ _unsub: null });
        }
        if (state._pollingInterval) {
            clearInterval(state._pollingInterval);
            set({ _pollingInterval: null });
        }

        if (isSqliteLocalEnabled || isTauriSqliteEnabled) {
            // --- SQLite MODE: Poll local SQLite, NO Firebase fallback ---
            const fetchFromSqlite = async () => {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT id, data FROM branches');
                    let data = rows.map(r => ({
                        ...JSON.parse(r.data),
                        id: r.id
                    })) as Branch[];
                    // Business filter for non-legacy mode
                    if (!isFirebaseLegacy && businessId) {
                        data = data.filter((b: Branch) => !b.businessId || b.businessId === businessId);
                    }
                    set({ branches: data, loading: false, isSynced: true, _syncKey: newSyncKey });
                } catch (err) {
                    console.error('[useBranchStore] SQLite fetch failed:', err);
                    set({ loading: false });
                }
            };

            fetchFromSqlite();
            const interval = setInterval(fetchFromSqlite, 10000);
            set({ _pollingInterval: interval, _syncKey: newSyncKey });
        } else if (isMongoLocalEnabled && mongoIp) {
            // --- MONGO MODE: Poll local MongoDB, NO Firebase fallback ---
            const fetchFromMongo = async () => {
                try {
                    const resp = await axios.get(`http://${mongoIp}:3001/api/branches`, { timeout: 5000 });
                    if (resp.data.success) {
                        let data = resp.data.data as Branch[];
                        // Business filter for non-legacy mode
                        if (!isFirebaseLegacy && businessId) {
                            data = data.filter((b: Branch) => !b.businessId || b.businessId === businessId);
                        }
                        set({ branches: data, loading: false, isSynced: true, _syncKey: newSyncKey });

                        // Sync branch tunnelUrl to Firestore dynamically from client side
                        for (const b of data) {
                            if (b.tunnelUrl) {
                                try {
                                    const { doc, updateDoc } = await import('firebase/firestore');
                                    await updateDoc(doc(db, 'branches', b.id), { 
                                        tunnelUrl: b.tunnelUrl 
                                    });
                                } catch (e) {
                                    // Ignore offline or permission errors
                                }
                            }
                        }
                    }
                } catch (err) {
                    console.error('[useBranchStore] MongoDB fetch failed:', err);
                    set({ loading: false });
                }
            };

            fetchFromMongo();
            const interval = setInterval(fetchFromMongo, 5000);
            set({ _pollingInterval: interval, _syncKey: newSyncKey });
        } else {
            // --- CLOUD MODE: Firestore Listener ---
            console.log(`[useBranchStore] sync called with businessId: ${businessId}, isFirebaseLegacy: ${isFirebaseLegacy}`);
            
            // Fetch all branches to support both legacy and multi-tenant setups and handle missing fields
            const q = query(collection(db, 'branches'), orderBy('name', 'asc'));

            const unsub = onSnapshot(q, (snapshot) => {
                let list = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as Branch[];
                
                // Filter in memory for businessId if not in legacy mode (keeping legacy branches that have no businessId)
                if (!isFirebaseLegacy && businessId) {
                    list = list.filter(b => !b.businessId || b.businessId === businessId);
                }
                
                set({ branches: list, loading: false, isSynced: true, _syncKey: newSyncKey });
            }, (error) => {
                console.error("Error fetching branches:", error);
                set({ loading: false });
            });

            set({ _unsub: unsub, _syncKey: newSyncKey });
        }
    },

    unsync: (pageId: string) => {
        const state = get();
        const newPages = new Set(state._activePages);
        newPages.delete(pageId);
        set({ _activePages: newPages });

        // Unsubscribe if no pages are actively using it
        if (newPages.size === 0) {
            if (state._unsub) {
                state._unsub();
            }
            if (state._pollingInterval) {
                clearInterval(state._pollingInterval);
            }
            set({ 
                _unsub: null,
                _pollingInterval: null,
                isSynced: false,
                loading: true 
            });
        }
    },

    refresh: async (businessId = null, isFirebaseLegacy = false) => {
        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isTauriSqliteEnabled } = useLocalServerStore.getState();
        if (isSqliteLocalEnabled || isTauriSqliteEnabled) {
            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();
                const rows = await sqliteService.query('SELECT id, data FROM branches');
                let data = rows.map(r => ({
                    ...JSON.parse(r.data),
                    id: r.id
                })) as Branch[];
                if (!isFirebaseLegacy && businessId) {
                    data = data.filter((b: Branch) => !b.businessId || b.businessId === businessId);
                }
                set({ branches: data, loading: false });
            } catch (err) {
                console.error('[useBranchStore] SQLite refresh failed:', err);
            }
        } else if (isMongoLocalEnabled && mongoIp) {
            try {
                const resp = await axios.get(`http://${mongoIp}:3001/api/branches`, { timeout: 5000 });
                if (resp.data.success) {
                    let data = resp.data.data as Branch[];
                    if (!isFirebaseLegacy && businessId) {
                        data = data.filter((b: Branch) => !b.businessId || b.businessId === businessId);
                    }
                    set({ branches: data, loading: false });
                }
            } catch (err) {
                console.error('[useBranchStore] MongoDB refresh failed:', err);
            }
        }
    }
}));
