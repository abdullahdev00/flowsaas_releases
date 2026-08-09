import { create } from 'zustand';
import { db } from '../firebase';
import { monitor } from '../utils/firestore_monitor';
import {
    collection,
    query,
    onSnapshot,
    orderBy,
    doc,
    type Unsubscribe,
    where,
    limit
} from 'firebase/firestore';
import { useNotificationStore } from './useNotificationStore';
import { useLocalServerStore } from './useLocalServerStore';

interface MenuState {
    products: any[];
    categories: any[];
    companies: any[];
    deals: any[];
    tables: any[];
    inventory: any[];
    branches: any[];
    inventoryMap: Record<string, number>;
    restaurantSettings: any | null;
    loading: boolean;
    isSynced: boolean;
    activeBranchId: string | null;

    // Internal management
    _unsubs: Unsubscribe[];
    _activePages: Set<string>;
    _killTimeout: any | null;
    _pollingInterval: any | null;
    _currentPulseKey: string | null;

    // Actions
    sync: (pageId: string, branchId?: string | null, businessId?: string | null, isFirebaseLegacy?: boolean, force?: boolean) => void;
    unsync: (pageId: string) => void;
}

export const useMenuStore = create<MenuState>((set, get) => ({
    products: [],
    categories: [],
    companies: [],
    deals: [],
    tables: [],
    inventory: [],
    branches: [],
    inventoryMap: {},
    restaurantSettings: null,
    loading: true,
    isSynced: false,
    activeBranchId: null,

    _unsubs: [],
    _activePages: new Set(),
    _killTimeout: null,
    _pollingInterval: null,
    _currentPulseKey: null,

    sync: (pageId, branchId = null, businessId = null, _isFirebaseLegacy = false, force = false) => {
        if (!branchId) return;
        const state = get();
        const { isLocalFirst, isMongoLocalEnabled, isSqliteLocalEnabled } = useLocalServerStore.getState();
        const isLocal = isLocalFirst || isMongoLocalEnabled || isSqliteLocalEnabled;
        const pulseKey = `${branchId}-${isLocal}`;

        // If branch changed, we must restart everything
        if (state.activeBranchId !== branchId && state.isSynced) {
            state._unsubs.forEach(unsub => unsub());
            
            if (isLocal) {
                // In local mode, do not wipe the current products/deals to prevent UI blankout/skeleton flash.
                // Just update branch and key, and unsubscribe any old Firestore listeners.
                set({
                    _unsubs: [],
                    activeBranchId: branchId,
                    _currentPulseKey: pulseKey
                });
            } else {
                // Cloud mode: clear states and show skeleton loading
                set({
                    _unsubs: [],
                    isSynced: false,
                    products: [],
                    deals: [],
                    categories: [],
                    companies: [],
                    tables: [],
                    inventory: [],
                    inventoryMap: {},
                    activeBranchId: branchId,
                    loading: true // Show skeleton when switching branch
                });
            }

            useNotificationStore.getState().addNotification({
                title: 'Updating Menu',
                message: branchId === 'all' ? 'Loading data for all branches...' : `Switching to branch menu...`,
                type: 'info'
            });
        }

        // 1. Add page to active set
        const newPages = new Set(state._activePages);
        newPages.add(pageId);
        set({ _activePages: newPages });

        // 2. Clear kill timeout if it exists
        if (state._killTimeout) {
            clearTimeout(state._killTimeout);
            set({ _killTimeout: null });
        }

        if (get().isSynced && state._currentPulseKey === pulseKey && !force) {
            return;
        }

        const currentActiveBranchId = branchId;
        set({ activeBranchId: currentActiveBranchId, _currentPulseKey: pulseKey });

        // --- LOCAL DATA POLLING ---
        const pollLocalMenu = async () => {
            const { isLocalFirst, localServerIp, isServerOnline, isMongoLocalEnabled, isMongoOnline, mongoIp, isSqliteLocalEnabled } = useLocalServerStore.getState();
            
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    const [pRows, cRows, coRows, dRows, tRows, iRows, bRows, sRows] = await Promise.all([
                        sqliteService.query('SELECT data FROM products'),
                        sqliteService.query('SELECT data FROM categories'),
                        sqliteService.query('SELECT data FROM companies'),
                        sqliteService.query('SELECT data FROM deals'),
                        sqliteService.query('SELECT data FROM tables'),
                        sqliteService.query('SELECT data FROM inventories'),
                        sqliteService.query('SELECT id, data FROM branches'),
                        sqliteService.query('SELECT data FROM restaurantsettings')
                    ]);

                    const pData = { data: pRows.map(r => JSON.parse(r.data)) };
                    const cData = { data: cRows.map(r => JSON.parse(r.data)) };
                    const coData = { data: coRows.map(r => JSON.parse(r.data)) };
                    const dData = { data: dRows.map(r => JSON.parse(r.data)) };
                    const tData = { data: tRows.map(r => JSON.parse(r.data)) };
                    const iData = { data: iRows.map(r => JSON.parse(r.data)) };
                    const bData = { data: bRows.map(r => ({ id: r.id, ...JSON.parse(r.data) })) };
                    let sData = null;
                    if (sRows.length > 0) {
                        const allSettings = sRows.map(r => JSON.parse(r.data));
                        sData = businessId
                            ? allSettings.find((s: any) => s.id === businessId || s.businessId === businessId) || allSettings[0]
                            : allSettings[0];
                    }

                    set(() => {
                        const filterByBranchAndBusiness = (list: any[]) => {
                            let filtered = list;
                            if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                                filtered = filtered.filter((item: any) => 
                                    item.branchId === currentActiveBranchId || 
                                    item.branchId === 'all' ||
                                    (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(currentActiveBranchId) || item.branchIds.includes('all')))
                                );
                            }
                            
                            // Business Filter
                            if (businessId) {
                                filtered = filtered.filter((item: any) => !item.businessId || item.businessId === businessId);
                            }
                            
                            return filtered;
                        };

                        // Map products to apply branch overrides exactly like Firestore listener
                        const mappedProducts = filterByBranchAndBusiness(pData.data || []).map((item: any) => {
                            const overrides = item.branchOverrides?.[currentActiveBranchId || ''];
                            
                            // 1. Start with the base item, applying top-level overrides if they exist
                            const mergedItem = overrides ? {
                                ...item,
                                price: overrides.price ?? item.price,
                                costPrice: overrides.costPrice ?? item.costPrice,
                                isAvailable: overrides.isAvailable ?? item.isAvailable,
                            } : item;

                            // 2. Always apply variant overrides if variants exist
                            return {
                                ...mergedItem,
                                variants: item.variants?.map((v: any) => {
                                    const vOverrides = v.branchOverrides?.[currentActiveBranchId || ''];
                                    if (vOverrides) {
                                        return {
                                            ...v,
                                            price: vOverrides.price ?? v.price,
                                            costPrice: vOverrides.costPrice ?? v.costPrice,
                                            isAvailable: vOverrides.isAvailable ?? v.isAvailable,
                                        };
                                    }
                                    return v;
                                })
                            };
                        });

                        // Map deals to apply branch overrides, set category: 'deals', and default isActive: true
                        const mappedDeals = filterByBranchAndBusiness(dData.data || []).map((deal: any) => {
                            const baseDeal = {
                                ...deal,
                                category: 'deals',
                                isActive: deal.isActive !== false // safe fallback to true
                            };
                            
                            const overrides = deal.branchOverrides?.[currentActiveBranchId || ''];
                            if (overrides) {
                                return {
                                    ...baseDeal,
                                    price: overrides.price ?? deal.price,
                                    costPrice: overrides.costPrice ?? deal.costPrice,
                                    isAvailable: overrides.isAvailable ?? deal.isAvailable,
                                };
                            }
                            return baseDeal;
                        });

                        // For Menu items, we strictly replace if in local mode to ensure price/availability consistency
                        return {
                            products: mappedProducts,
                            categories: filterByBranchAndBusiness(cData.data || []),
                            companies: filterByBranchAndBusiness(coData.data || []),
                            deals: mappedDeals,
                            tables: (tData.data || []).filter((t: any) => {
                                const branchMatch = currentActiveBranchId === 'all' || 
                                    t.branchId === currentActiveBranchId || 
                                    t.branchId === 'all' ||
                                    (t.branchIds && Array.isArray(t.branchIds) && (t.branchIds.includes(currentActiveBranchId) || t.branchIds.includes('all')));
                                
                                if (!branchMatch) return false;
                                if (businessId) return !t.businessId || t.businessId === businessId;
                                return true;
                            }),
                            inventory: filterByBranchAndBusiness(iData.data || []),
                            branches: bData.data || [],
                            restaurantSettings: sData,
                            loading: false,
                            isSynced: true
                        };
                    });
                } catch (err) {
                    console.warn("[MenuStore] SQLite polling failed:", err);
                }
            } else if (isLocalFirst || isMongoLocalEnabled) {
                try {
                    let pData = { data: [] as any[] };
                    let cData = { data: [] as any[] };
                    let coData = { data: [] as any[] };
                    let dData = { data: [] as any[] };
                    let tData = { data: [] as any[] };
                    let iData = { data: [] as any[] };
                    let bData = { data: [] as any[] };

                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri && isMongoLocalEnabled) {
                        const { mongoService } = await import('../services/mongoService');
                        const [pRows, cRows, coRows, dRows, tRows, iRows, bRows] = await Promise.all([
                            mongoService.find('products', {}).catch(() => []),
                            mongoService.find('categories', {}).catch(() => []),
                            mongoService.find('companies', {}).catch(() => []),
                            mongoService.find('deals', {}).catch(() => []),
                            mongoService.find('tables', {}).catch(() => []),
                            mongoService.find('inventory', {}).catch(() => []),
                            mongoService.find('branches', {}).catch(() => [])
                        ]);

                        pData = { data: pRows || [] };
                        cData = { data: (cRows || []).map((c: any) => ({ ...c, label: c.label || c.name, name: c.name || c.label })) };
                        coData = { data: coRows || [] };
                        dData = { data: dRows || [] };
                        tData = { data: tRows || [] };
                        iData = { data: iRows || [] };
                        bData = { data: bRows || [] };
                    } else {
                        const { mongoIp, localServerIp, isMongoLocalEnabled } = useLocalServerStore.getState();
                        const targetIp = isMongoLocalEnabled ? (mongoIp || localServerIp || '127.0.0.1') : (localServerIp || '127.0.0.1');
                        
                        // Fetch all in parallel
                        const [pRes, cRes, coRes, dRes, tRes, iRes, bRes] = await Promise.all([
                            fetch(`http://${targetIp}:3001/api/products`),
                            fetch(`http://${targetIp}:3001/api/categories`),
                            fetch(`http://${targetIp}:3001/api/companies`).catch(() => ({ ok: false, json: async () => ({ data: [] }) })),
                            fetch(`http://${targetIp}:3001/api/deals`),
                            fetch(`http://${targetIp}:3001/api/tables`),
                            fetch(`http://${targetIp}:3001/api/inventory`),
                            fetch(`http://${targetIp}:3001/api/branches`)
                        ]);

                        const [pD, cD, coD, dD, tD, iD, bD] = await Promise.all([
                            pRes.ok ? pRes.json() : { data: [] },
                            cRes.ok ? cRes.json() : { data: [] },
                            coRes && coRes.ok ? coRes.json() : { data: [] },
                            dRes.ok ? dRes.json() : { data: [] },
                            tRes.ok ? tRes.json() : { data: [] },
                            iRes.ok ? iRes.json() : { data: [] },
                            bRes.ok ? bRes.json() : { data: [] }
                        ]);

                        pData = pD;
                        cData = cD;
                        coData = coD;
                        dData = dD;
                        tData = tD;
                        iData = iD;
                        bData = bD;
                    }

                    set(() => {
                        const filterByBranchAndBusiness = (list: any[]) => {
                            let filtered = list;
                            if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                                filtered = filtered.filter((item: any) => 
                                    item.branchId === currentActiveBranchId || 
                                    item.branchId === 'all' ||
                                    (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(currentActiveBranchId) || item.branchIds.includes('all')))
                                );
                            }
                            
                            // Business Filter
                            if (businessId) {
                                filtered = filtered.filter((item: any) => !item.businessId || item.businessId === businessId);
                            }
                            
                            return filtered;
                        };

                        // Map products to apply branch overrides exactly like Firestore listener
                        const mappedProducts = filterByBranchAndBusiness(pData.data || []).map((item: any) => {
                            const overrides = item.branchOverrides?.[currentActiveBranchId || ''];
                            
                            // 1. Start with the base item, applying top-level overrides if they exist
                            const mergedItem = overrides ? {
                                ...item,
                                price: overrides.price ?? item.price,
                                costPrice: overrides.costPrice ?? item.costPrice,
                                isAvailable: overrides.isAvailable ?? item.isAvailable,
                            } : item;

                            // 2. Always apply variant overrides if variants exist
                            return {
                                ...mergedItem,
                                variants: item.variants?.map((v: any) => {
                                    const vOverrides = v.branchOverrides?.[currentActiveBranchId || ''];
                                    if (vOverrides) {
                                        return {
                                            ...v,
                                            price: vOverrides.price ?? v.price,
                                            costPrice: vOverrides.costPrice ?? v.costPrice,
                                            isAvailable: vOverrides.isAvailable ?? v.isAvailable,
                                        };
                                    }
                                    return v;
                                })
                            };
                        });

                        // Map deals to apply branch overrides, set category: 'deals', and default isActive: true
                        const mappedDeals = filterByBranchAndBusiness(dData.data || []).map((deal: any) => {
                            const baseDeal = {
                                ...deal,
                                category: 'deals',
                                isActive: deal.isActive !== false // safe fallback to true
                            };
                            
                            const overrides = deal.branchOverrides?.[currentActiveBranchId || ''];
                            if (overrides) {
                                return {
                                    ...baseDeal,
                                    price: overrides.price ?? deal.price,
                                    costPrice: overrides.costPrice ?? deal.costPrice,
                                    isAvailable: overrides.isAvailable ?? deal.isAvailable,
                                };
                            }
                            return baseDeal;
                        });

                        // For Menu items, we strictly replace if in local mode to ensure price/availability consistency
                        return {
                            products: mappedProducts,
                            categories: filterByBranchAndBusiness(cData.data || []),
                            companies: filterByBranchAndBusiness(coData.data || []),
                            deals: mappedDeals,
                            tables: (tData.data || []).filter((t: any) => {
                                const branchMatch = currentActiveBranchId === 'all' || 
                                    t.branchId === currentActiveBranchId || 
                                    t.branchId === 'all' ||
                                    (t.branchIds && Array.isArray(t.branchIds) && (t.branchIds.includes(currentActiveBranchId) || t.branchIds.includes('all')));
                                
                                if (!branchMatch) return false;
                                if (businessId) return !t.businessId || t.businessId === businessId;
                                return true;
                            }),
                            inventory: filterByBranchAndBusiness(iData.data || []),
                            branches: bData.data || [],
                            loading: false,
                            isSynced: true
                        };
                    });
                } catch (err) {
                    console.warn("[MenuStore] Local polling failed:", err);
                }
            }
        };

        if (isLocal) {
            // Start Polling and do NOT register Firestore listeners!
            if (state._pollingInterval) clearInterval(state._pollingInterval);
            const interval = setInterval(pollLocalMenu, 10000); // 10 seconds for menu
            set({ _pollingInterval: interval });
            pollLocalMenu();
            return;
        }

        // Otherwise (Cloud mode):
        // Clear any local polling interval
        if (state._pollingInterval) {
            clearInterval(state._pollingInterval);
            set({ _pollingInterval: null });
        }

        let qProducts = query(collection(db, 'products'), orderBy('category', 'asc'));
        let qCategories = query(collection(db, 'categories'), orderBy('order', 'asc'));
        let qCompanies = query(collection(db, 'companies'), orderBy('name', 'asc'));
        let qDeals = query(collection(db, 'deals'), orderBy('createdAt', 'desc'));
        let qTables = query(collection(db, 'tables'), orderBy('number', 'asc'));
        let qInventory = query(collection(db, 'inventory'));

        // Remove query-level filtering for products, categories, deals and tables to support backward compatibility
        // Filters will be applied in memory below to support 'all' fallback
        const unsubs: Unsubscribe[] = [];

        // Products Listener
        unsubs.push(onSnapshot(qProducts, (snap) => {
            const allItems = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            const filtered = allItems.filter((item: any) => {
                // Branch Filter
                if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                    const branchMatch = item.branchId === currentActiveBranchId ||
                        item.branchId === 'all' ||
                        (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(currentActiveBranchId) || item.branchIds.includes('all')));
                    if (!branchMatch) return false;
                }

                // Business Filter
                if (businessId) {
                    if (item.businessId && item.businessId !== businessId) return false;
                }

                return true;
            }).map((item: any) => {
                const overrides = item.branchOverrides?.[currentActiveBranchId || ''];
                
                // 1. Start with the base item, applying top-level overrides if they exist
                const mergedItem = overrides ? {
                    ...item,
                    price: overrides.price ?? item.price,
                    costPrice: overrides.costPrice ?? item.costPrice,
                    isAvailable: overrides.isAvailable ?? item.isAvailable,
                } : item;

                // 2. Always apply variant overrides if variants exist
                return {
                    ...mergedItem,
                    variants: item.variants?.map((v: any) => {
                        const vOverrides = v.branchOverrides?.[currentActiveBranchId || ''];
                        if (vOverrides) {
                            return {
                                ...v,
                                price: vOverrides.price ?? v.price,
                                costPrice: vOverrides.costPrice ?? v.costPrice,
                                isAvailable: vOverrides.isAvailable ?? v.isAvailable,
                            };
                        }
                        return v;
                    })
                };
            });

            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'products');
            set({ products: filtered });
        }));

        // Deals Listener
        unsubs.push(onSnapshot(qDeals, (snap) => {
            const allDeals = snap.docs.map(d => ({
                id: d.id,
                ...d.data(),
                category: 'deals'
            }));
            const filtered = allDeals.filter((deal: any) => {
                // Branch Filter
                if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                    const branchMatch = deal.branchId === currentActiveBranchId ||
                        deal.branchId === 'all' ||
                        (deal.branchIds && Array.isArray(deal.branchIds) && (deal.branchIds.includes(currentActiveBranchId) || deal.branchIds.includes('all')));
                    if (!branchMatch) return false;
                }

                // Business Filter
                if (businessId) {
                    if (deal.businessId && deal.businessId !== businessId) return false;
                }

                return true;
            }).map((deal: any) => {
                const overrides = deal.branchOverrides?.[currentActiveBranchId || ''];
                if (overrides) {
                    return {
                        ...deal,
                        price: overrides.price ?? deal.price,
                        costPrice: overrides.costPrice ?? deal.costPrice,
                        isAvailable: overrides.isAvailable ?? deal.isAvailable,
                    };
                }
                return deal;
            });

            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'deals');
            set({ deals: filtered });
        }));

        // Categories Listener
        unsubs.push(onSnapshot(qCategories, (snap) => {
            const allCats = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            const filtered = allCats.filter((cat: any) => {
                // Branch Filter
                if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                    const branchMatch = cat.branchId === currentActiveBranchId ||
                        cat.branchId === 'all' ||
                        (cat.branchIds && Array.isArray(cat.branchIds) && (cat.branchIds.includes(currentActiveBranchId) || cat.branchIds.includes('all')));
                    if (!branchMatch) return false;
                }

                // Business Filter
                if (businessId) {
                    if (cat.businessId && cat.businessId !== businessId) return false;
                }

                return true;
            });

            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'categories');
            set({ categories: filtered });
        }));

        // Companies Listener
        unsubs.push(onSnapshot(qCompanies, (snap) => {
            const allComps = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            const filtered = allComps.filter((comp: any) => {
                // Branch Filter
                if (currentActiveBranchId && currentActiveBranchId !== 'all') {
                    const branchMatch = !comp.branchId || comp.branchId === 'all' || comp.branchId === currentActiveBranchId ||
                        (comp.branchIds && Array.isArray(comp.branchIds) && (comp.branchIds.includes(currentActiveBranchId) || comp.branchIds.includes('all')));
                    if (!branchMatch) return false;
                }

                // Business Filter
                if (businessId) {
                    if (comp.businessId && comp.businessId !== businessId) return false;
                }

                return true;
            });

            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'companies');
            set({ companies: filtered });
        }));

        // Tables Listener
        unsubs.push(onSnapshot(qTables, (snap) => {
            const allTables = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            const filtered = currentActiveBranchId && currentActiveBranchId !== 'all'
                ? allTables.filter((table: any) =>
                    table.branchId === currentActiveBranchId ||
                    table.branchId === 'all' ||
                    (table.branchIds && Array.isArray(table.branchIds) && (table.branchIds.includes(currentActiveBranchId) || table.branchIds.includes('all')))
                )
                : allTables;

            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'tables');
            set({ tables: filtered });
        }));

        // Inventory Listener
        unsubs.push(onSnapshot(qInventory, (snap) => {
            const allItems = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            const filtered = currentActiveBranchId && currentActiveBranchId !== 'all'
                ? allItems.filter((item: any) =>
                    item.branchId === currentActiveBranchId ||
                    item.branchId === 'all' ||
                    (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(currentActiveBranchId) || item.branchIds.includes('all')))
                )
                : allItems;

            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'inventory');
            const invMap: Record<string, number> = {};
            const invList: any[] = [];
            filtered.forEach((item: any) => {
                invMap[item.id] = item.quantity || 0;
                invList.push(item);
            });
            set({ inventory: invList, inventoryMap: invMap });
        }));

        // Restaurant Settings
        if (businessId) {
            const settingsQuery = query(
                collection(db, 'restaurantSettings'),
                where('businessId', '==', businessId),
                limit(1)
            );
            unsubs.push(onSnapshot(settingsQuery, async (snapshot) => {
                if (!snapshot.empty) {
                    monitor.log('menu-store', snapshot.metadata.fromCache ? 'cache_hit' : 'read', 1, 'restaurantSettings');
                    set({ restaurantSettings: snapshot.docs[0].data() });
                } else {
                    // Legacy fallback
                    try {
                        const { getDoc } = await import('firebase/firestore');
                        const legacySnap = await getDoc(doc(db, 'settings', 'restaurant'));
                        if (legacySnap.exists()) {
                            set({ restaurantSettings: legacySnap.data() });
                        }
                    } catch (_e) {}
                }
            }));
        } else {
            unsubs.push(onSnapshot(doc(db, 'settings', 'restaurant'), (snap) => {
                if (snap.exists()) {
                    monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', 1, 'settings/restaurant');
                    set({ restaurantSettings: snap.data() });
                }
            }));
        }

        // Branches Listener
        unsubs.push(onSnapshot(query(collection(db, 'branches'), orderBy('name', 'asc')), (snap) => {
            monitor.log('menu-store', snap.metadata.fromCache ? 'cache_hit' : 'read', snap.docChanges().length || snap.docs.length, 'branches');
            set({ branches: snap.docs.map(d => ({ id: d.id, ...d.data() })) });
        }));

        set({ _unsubs: unsubs, isSynced: true, loading: false });
    },

    unsync: (pageId) => {
        const state = get();
        const newPages = new Set(state._activePages);
        newPages.delete(pageId);
        set({ _activePages: newPages });

        if (newPages.size === 0) {
            if (state._pollingInterval) {
                clearInterval(state._pollingInterval);
                set({ _pollingInterval: null });
            }
        }

        // Kill listeners only after a long grace period (10 minutes for menu items as they don't change often)
        if (newPages.size === 0 && state._unsubs.length > 0) {
            const timeout = setTimeout(() => {
                const innerState = get();
                if (innerState._activePages.size === 0 && innerState._unsubs.length > 0) {
                    innerState._unsubs.forEach(unsub => unsub());
                    set({ 
                        _unsubs: [], 
                        isSynced: false, 
                        products: [], 
                        deals: [], 
                        categories: [], 
                        companies: [],
                        tables: [], 
                        inventory: [], 
                        inventoryMap: {}, 
                        activeBranchId: null,
                        loading: true // Reset to true for next cold start
                    });
                }
                set({ _killTimeout: null });
            }, 3600000); // 60 Minutes (1 Hour)

            set({ _killTimeout: timeout });
        }
    }
}));
