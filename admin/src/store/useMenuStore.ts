import { create } from 'zustand';
import { db } from '../firebase';
import { monitor } from '../utils/firestore_monitor';
import {
    collection,
    query,
    onSnapshot,
    orderBy,
    doc,
    type Unsubscribe
} from 'firebase/firestore';

interface MenuState {
    products: any[];
    categories: any[];
    deals: any[];
    tables: any[];
    inventory: any[];
    inventoryMap: Record<string, number>;
    restaurantSettings: any | null;
    loading: boolean;
    isSynced: boolean;

    // Internal management
    _unsubs: Unsubscribe[];
    _activePages: Set<string>;
    _killTimeout: any | null;

    // Actions
    sync: (pageId: string) => void;
    unsync: (pageId: string) => void;
}

export const useMenuStore = create<MenuState>((set, get) => ({
    products: [],
    categories: [],
    deals: [],
    tables: [],
    inventory: [],
    inventoryMap: {},
    restaurantSettings: null,
    loading: true,
    isSynced: false,

    _unsubs: [],
    _activePages: new Set(),
    _killTimeout: null,

    sync: (pageId) => {
        const state = get();

        // 1. Add page to active set
        const newPages = new Set(state._activePages);
        newPages.add(pageId);
        set({ _activePages: newPages });

        // 2. Clear kill timeout if it exists
        if (state._killTimeout) {
            clearTimeout(state._killTimeout);
            set({ _killTimeout: null });
        }

        // 3. If already synced, don't start new listeners
        if (state.isSynced) {
            console.log(`[MenuStore] Reusing menu data for ${pageId} (0 new reads)`);
            return;
        }

        console.log(`[MenuStore] Initializing menu listeners for ${pageId}...`);

        const qProducts = query(collection(db, 'products'), orderBy('category', 'asc'));
        const qCategories = query(collection(db, 'categories'), orderBy('order', 'asc'));
        const qDeals = query(collection(db, 'deals'), orderBy('createdAt', 'desc'));
        const qTables = query(collection(db, 'tables'), orderBy('number', 'asc'));

        const unsubs: Unsubscribe[] = [];

        // Products Listener
        unsubs.push(onSnapshot(qProducts, (snap) => {
            const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'products');
            set({ products: items });
        }));

        // Deals Listener
        unsubs.push(onSnapshot(qDeals, (snap) => {
            const deals = snap.docs.map(d => ({
                id: d.id,
                ...d.data(),
                category: 'deals'
            }));
            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'deals');
            set({ deals: deals });
        }));

        // Categories Listener
        unsubs.push(onSnapshot(qCategories, (snap) => {
            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'categories');
            set({ categories: snap.docs.map(d => ({ id: d.id, ...d.data() })) });
        }));

        // Tables Listener
        unsubs.push(onSnapshot(qTables, (snap) => {
            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'tables');
            set({ tables: snap.docs.map(d => ({ id: d.id, ...d.data() })) });
        }));

        // Inventory Listener
        unsubs.push(onSnapshot(collection(db, 'inventory'), (snap) => {
            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'inventory');
            const invMap: Record<string, number> = {};
            const invList: any[] = [];
            snap.docs.forEach(d => {
                const data = d.data();
                invMap[d.id] = data.quantity || 0;
                invList.push({ id: d.id, ...data });
            });
            set({ inventory: invList, inventoryMap: invMap });
        }));

        // Restaurant Settings
        unsubs.push(onSnapshot(doc(db, 'settings', 'restaurant'), (snap) => {
            if (snap.exists()) {
                monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', 1, 'settings/restaurant');
                set({ restaurantSettings: snap.data() });
            }
        }));

        set({ _unsubs: unsubs, isSynced: true, loading: false });
    },

    unsync: (pageId) => {
        const state = get();
        const newPages = new Set(state._activePages);
        newPages.delete(pageId);
        set({ _activePages: newPages });

        // Kill listeners only after a long grace period (10 minutes for menu items as they don't change often)
        if (newPages.size === 0 && state._unsubs.length > 0) {
            const timeout = setTimeout(() => {
                const innerState = get();
                if (innerState._activePages.size === 0 && innerState._unsubs.length > 0) {
                    console.log("[MenuStore] Grace period expired. Killing menu listeners.");
                    innerState._unsubs.forEach(unsub => unsub());
                    set({ _unsubs: [], isSynced: false, products: [], deals: [], categories: [], tables: [], inventory: [], inventoryMap: {} });
                }
                set({ _killTimeout: null });
            }, 3600000); // 60 Minutes (1 Hour)

            set({ _killTimeout: timeout });
        }
    }
}));
