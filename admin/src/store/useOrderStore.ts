import { create } from 'zustand';
import { db } from '../firebase';
import { useLocalServerStore } from './useLocalServerStore';
import { monitor } from '../utils/firestore_monitor';
import {
    collection,
    query,
    where,
    onSnapshot,
    orderBy,
    Timestamp,
    and,
    or,
    doc,
    type Unsubscribe,
    type QueryFilterConstraint
} from 'firebase/firestore';
import { useNotificationStore } from './useNotificationStore';
import { BrowserDataService } from '../services/browserDb';
import { isTauriEnvironment } from '../utils/tauriUtils';

const getNumeric = (val: any) => parseInt(String(val).replace(/\D/g, ''), 10) || 0;

interface OrderState {
    orders: any[];
    loading: boolean;
    error: string | null;
    isSynced: boolean;

    // Internal state for hybrid merging
    _localOrders: any[];
    _cloudOrders: any[];
    _browserOrders: any[];

    // Internal listener management
    _unsubscribe: Unsubscribe | null;
    _counterUnsubscribe: Unsubscribe | null;
    _activePages: Set<string>;
    _currentPulseKey: string | null;
    _killTimeout: any | null;
    currentResetTimestamp: any | null;
    localResetTimestamp: any | null;
    _lastSyncParams: any | null;
    _pollingInterval: any | null;

    // Actions
    sync: (pageId: string, constraints: {
        user: any;
        role: string | null;
        permissions: string[];
        categoryAccess: string[];
        deliveryMethodAccess: string[];
        activeBranchId?: string | null;
        businessDate?: string | null;
        businessId?: string | null;
        websiteOrdersOnly?: boolean;
    }) => void;
    unsync: (pageId: string) => void;
    reset: () => void;
    updateLocalOrder: (orderId: string, data: any) => void;
    pulseHours: number;
    setPulseHours: (hours: number | string) => void;
    sourceFilter: 'all' | 'cloud' | 'local';
    setSourceFilter: (filter: 'all' | 'cloud' | 'local') => void;
    sortType: 'time' | 'number';
    setSortType: (type: 'time' | 'number') => void;
    sortDirection: 'asc' | 'desc';
    setSortDirection: (direction: 'asc' | 'desc') => void;
}

export const useOrderStore = create<OrderState>((set, get) => ({
    orders: [],
    loading: true,
    error: null,
    isSynced: false,
    _unsubscribe: null,
    _counterUnsubscribe: null,
    _activePages: new Set(),
    _currentPulseKey: null,
    _killTimeout: null,
    currentResetTimestamp: null,
    localResetTimestamp: null,
    _lastSyncParams: null,
    _pollingInterval: null,
    _localOrders: [],
    _cloudOrders: [],
    _browserOrders: [],
    pulseHours: parseInt(localStorage.getItem('global_pulse_hours') || '-1'),
    sourceFilter: (localStorage.getItem('orders_source_filter') as 'all' | 'cloud' | 'local') || 'all',
    sortType: (localStorage.getItem('orders_sort_type') as 'time' | 'number') || 'time',
    sortDirection: (localStorage.getItem('orders_sort_direction') as 'asc' | 'desc') || 'desc',

    setSourceFilter: (filter) => {
        localStorage.setItem('orders_source_filter', filter);
        set({ sourceFilter: filter });
    },

    setSortType: (type) => {
        localStorage.setItem('orders_sort_type', type);
        set({ sortType: type });
    },

    setSortDirection: (direction) => {
        localStorage.setItem('orders_sort_direction', direction);
        set({ sortDirection: direction });
    },

    setPulseHours: (hours) => {
        const val = typeof hours === 'string' ? parseInt(hours) : hours;
        localStorage.setItem('global_pulse_hours', String(val || 0));
        set({ pulseHours: val || 0 });
    },

    sync: (pageId, params) => {
        const state = get();
        const { user, role, permissions, categoryAccess, deliveryMethodAccess, activeBranchId, businessDate, businessId, websiteOrdersOnly } = params;

        // 0. If there's a pending kill, cancel it
        if (state._killTimeout) {
            clearTimeout(state._killTimeout);
            set({ _killTimeout: null });
        }

        // Clean arrays for consistent key generation
        const safeCats = [...(categoryAccess || [])].sort().join(',');
        const safeMethods = [...(deliveryMethodAccess || [])].sort().join(',');
        const safeCatsList = categoryAccess || [];
        const safePerms = permissions || [];
        const safePermsKey = [...safePerms].sort().join(',');

        const currentState = get();
        const getTsMillis = (o: any) => {
            if (!o) return 0;
            if (o.toMillis) return o.toMillis();
            if (o.seconds) return o.seconds * 1000;
            if (typeof o === 'string') return new Date(o).getTime();
            return new Date(o).getTime() || 0;
        };

        const currentTsMillis = (currentState.pulseHours === 0) ? getTsMillis(currentState.currentResetTimestamp) : 0;
        const localTsMillis = (currentState.pulseHours === 0) ? getTsMillis(currentState.localResetTimestamp) : 0;
        const businessDateHeader = businessDate || 'none';
        const businessIdHeader = businessId || 'none';
        const websiteOnlyHeader = websiteOrdersOnly ? 'yes' : 'no';

        const pulseKey = `${role}-${user?.uid}-${safeCats}-${safeMethods}-${safePermsKey}-${currentState.pulseHours}-${currentTsMillis}-${localTsMillis}-${activeBranchId}-${businessDateHeader}-${businessIdHeader}-${websiteOnlyHeader}`;

        // Save for potential automated re-sync (on counter reset)
        set({ _lastSyncParams: params });

        const getOrderTime = (o: any) => {
            if (o.updatedAt) return getTsMillis(o.updatedAt);
            if (o.createdAt) return getTsMillis(o.createdAt);
            return 0;
        };

        const mergeOrders = (local: any[], cloud: any[], browser: any[] = []) => {
            const map = new Map();
            
            // 1. Add Cloud (Base)
            cloud.forEach(o => map.set(o.id, { ...o, _source: 'cloud' }));
            
            // 2. Overlay Local Server (Priority over cloud)
            local.forEach(o => {
                if (!map.has(o.id)) {
                    map.set(o.id, { ...o, _source: o._source || 'local_server' });
                } else {
                    const existing = map.get(o.id);
                    const tLocal = getOrderTime(o);
                    const tCloud = getOrderTime(existing);
                    
                    // Prioritize local if it's provisional or newer
                    if (o.isProvisional || tLocal >= tCloud) {
                        map.set(o.id, { ...o, _source: o._source || 'both' });
                    }
                }
            });

            // 3. Overlay Browser Fallback (Highest priority for local visibility)
            browser.forEach(o => {
                // If it's already in the map (from local server or cloud), the browser version might be the most "provisional"
                // but usually, browser orders are unique until synced.
                if (!map.has(o.id) || o.isProvisional) {
                    map.set(o.id, { ...o, _source: 'browser_fallback' });
                }
            });

            return Array.from(map.values()).sort((a, b) => {
                const { sortType, sortDirection } = get();
                
                if (sortType === 'number') {
                    const numA = getNumeric(a.orderNumber);
                    const numB = getNumeric(b.orderNumber);
                    if (numA !== numB) {
                        return sortDirection === 'asc' ? numA - numB : numB - numA;
                    }
                }

                // Default or fallback to time
                const tA = getOrderTime(a);
                const tB = getOrderTime(b);
                return sortDirection === 'asc' ? tA - tB : tB - tA;
            });
        };

        // --- Cleanup Previous Resources ---
        if (state._pollingInterval) {
            clearInterval(state._pollingInterval);
        }

        // --- LOCAL DATA POLLING (Local Server + Browser Fallback) ---
        // We always poll browser storage for unsynced fallback orders, regardless of mode.
        // We poll Local Server only if isLocalFirst is active.
        const pollLocalSources = async () => {
            const state = get();
            const { isLocalFirst, localServerIp, isServerOnline, isMongoLocalEnabled, isMongoOnline, mongoIp, isSqliteLocalEnabled } = useLocalServerStore.getState();
            
            let serverOrders: any[] = [];
            let browserOrders: any[] = [];

            // A0. Fetch from local SQLite Database
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    
                    // Track SQLite Counter for active session reset date
                    const branchKey = activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'default';
                    const counterRows = await sqliteService.query('SELECT data FROM counters WHERE id = ?', [branchKey]);
                    let sqliteResetTs: any = null;
                    
                    if (counterRows.length > 0) {
                        const cData = JSON.parse(counterRows[0].data);
                        const rawReset = cData.lastResetAt || cData.updatedAt;
                        if (rawReset) {
                            const cDate = new Date(getTsMillis(rawReset));
                            
                            sqliteResetTs = {
                                seconds: Math.floor(cDate.getTime() / 1000),
                                nanoseconds: 0,
                                toDate: () => cDate,
                                toMillis: () => cDate.getTime()
                            };
                            
                            const existingTs = state.currentResetTimestamp;
                            if (!existingTs || cDate.getTime() > getTsMillis(existingTs)) {
                                set({ currentResetTimestamp: sqliteResetTs, localResetTimestamp: sqliteResetTs });
                            }
                        }
                    }
                    
                    const rows = await sqliteService.query('SELECT data FROM orders');
                    const rawOrders = rows.map((r: any) => {
                        const o = JSON.parse(r.data);
                        return {
                            ...o,
                            id: o.id || r.id,
                            _source: 'sqlite_local'
                        };
                    });

                    // Filter SQLite orders by time and branch locally
                    const now = new Date().getTime();
                    serverOrders = rawOrders.filter((o: any) => {
                        // Time Filter
                        if (state.pulseHours === -1) {
                            return o.businessDate === (businessDate || new Date().toISOString().split('T')[0]);
                        } else if (state.pulseHours === 0) {
                            const globalTs = state.currentResetTimestamp;
                            const localTs = state.localResetTimestamp;
                            const globalResetTime = globalTs ? (globalTs.toMillis ? globalTs.toMillis() : new Date(globalTs).getTime()) : 0;
                            const localResetTime = localTs ? (localTs.toMillis ? localTs.toMillis() : new Date(localTs).getTime()) : 0;
                            const resetTime = Math.max(globalResetTime, localResetTime);
                            
                            const oTime = o.createdAt ? new Date(o.createdAt).getTime() : 0;
                            if (resetTime > 0) {
                                return oTime >= resetTime || o.isProvisional;
                            }
                            return oTime >= (now - 12 * 60 * 60 * 1000) || o.isProvisional;
                        } else {
                            const timeLimit = now - (state.pulseHours as number) * 60 * 60 * 1000;
                            const oTime = o.createdAt ? new Date(o.createdAt).getTime() : 0;
                            return oTime >= timeLimit || o.isProvisional;
                        }
                    });
                } catch (err) {
                    console.error("SQLite order polling failed:", err);
                }
            }

            // A. Fetch from Local Server (Hybrid Mode Only)
            if (isLocalFirst && isServerOnline && !isSqliteLocalEnabled) {
                try {
                    const isCurrentSession = state.pulseHours === 0;
                    let sinceTs = '';

                    if (isCurrentSession) {
                        try {
                            const cRes = await fetch(`http://${localServerIp}:3001/api/orders/counter/current?branchId=${activeBranchId || 'all'}`);
                            if (cRes.ok) {
                                const cData = await cRes.json();
                                if (cData.success && cData.updatedAt) {
                                    sinceTs = cData.updatedAt;
                                    const localDate = new Date(cData.updatedAt);
                                    const localTs = Timestamp.fromDate(localDate);
                                    const currentTs = state.currentResetTimestamp;
                                    const newNum = cData.orderNumber || 0;
                                    
                                    const isRealReset = newNum === 0 || (currentTs && newNum < (state.orders[0]?.orderNumber || 999999));

                                    if (isRealReset && currentTs && getTsMillis(localTs) > getTsMillis(currentTs) + 1000) {
                                        set({ currentResetTimestamp: localTs });
                                    } else if (!currentTs && localTs) {
                                        set({ currentResetTimestamp: localTs });
                                    }
                                }
                            }
                        } catch (e) { }

                        if (!sinceTs && state.currentResetTimestamp) {
                            const ts = state.currentResetTimestamp;
                            sinceTs = typeof ts === 'string' ? ts : (typeof ts.toDate === 'function' ? ts.toDate().toISOString() : new Date(ts.seconds * 1000).toISOString());
                        }
                    } else if (state.pulseHours > 0) {
                        const timeLimit = new Date();
                        timeLimit.setHours(timeLimit.getHours() - (state.pulseHours as number));
                        sinceTs = timeLimit.toISOString();
                    }

                    const url = `http://${localServerIp}:3001/api/orders?branchId=${activeBranchId || 'all'}&businessDate=${businessDate || ''}&since=${sinceTs}`;
                    const response = await Promise.race([
                        fetch(url),
                        new Promise<Response>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 5000))
                    ]);
                    if (response.ok) {
                        const result = await response.json();
                        serverOrders = (result.data || []).map((o: any) => ({
                            ...o,
                            id: o.id || o._id, // Normalize ID
                            _source: 'local_server'
                        }));
                    }
                } catch (err) {
                    console.warn("Local server polling failed, falling back to browser storage only.");
                }
            }

            // A2. Fetch from Mongoose Server (Mongo Mode — sole source of truth)
            // When Mongo mode is active, Firebase listener is OFF.
            // If Mongo is offline, serverOrders stays empty — NO Firebase fallback.
            if (isMongoLocalEnabled) {
                try {
                    if (isTauriEnvironment()) {
                        const { mongoService } = await import('../services/mongoService');
                        const filter: any = {};
                        if (activeBranchId && activeBranchId !== 'all') {
                            filter.branchId = activeBranchId;
                        }
                        if (businessDate) {
                            filter.businessDate = businessDate;
                        }
                        const mOrders = await mongoService.find('orders', filter).catch(() => []);
                        serverOrders = mOrders.map((o: any) => ({
                            ...o,
                            id: o.id || o._id,
                            _source: 'mongo_local'
                        }));
                    } else if (isMongoOnline || mongoIp || localServerIp) {
                        const mIp = mongoIp || localServerIp || '127.0.0.1';
                        const url = `http://${mIp}:3001/api/orders?branchId=${activeBranchId || 'all'}&businessDate=${businessDate || ''}`;
                        const response = await Promise.race([
                            fetch(url),
                            new Promise<Response>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 5000))
                        ]);
                        if (response.ok) {
                            const result = await response.json();
                            // In Mongo mode, Mongo orders ARE the server orders (replace, don't append)
                            serverOrders = (result.data || []).map((o: any) => ({
                                ...o,
                                id: o.id || o._id,
                                _source: 'mongo_local'
                            }));
                        }
                    }
                } catch (err) {
                    console.warn('[Mongo Poll] Server unreachable. Orders go stale. No Firebase fallback.', err);
                }
            }

            // B. Fetch from Browser Fallback Storage (PouchDB) - Always active for unsynced orders
            try {
                const unsynced = await BrowserDataService.getUnsyncedOrders();
                browserOrders = unsynced.map((o: any) => ({
                    ...o,
                    _source: 'browser_fallback'
                }));
            } catch (err) {
                console.error("Browser storage polling failed:", err);
            }

            // C. Merge and Update Global State
            set(s => {
                // Strictly filter local orders by branch if requested
                const filterByBranch = (list: any[]) => (activeBranchId && activeBranchId !== 'all')
                    ? list.filter((o: any) => o.branchId === activeBranchId)
                    : list;

                const branchFilteredServer = filterByBranch(serverOrders);
                const branchFilteredBrowser = filterByBranch(browserOrders);

                const merged = mergeOrders(branchFilteredServer, s._cloudOrders, branchFilteredBrowser);
                
                return { 
                    _localOrders: serverOrders, // Store raw server orders
                    _browserOrders: browserOrders, // Store raw browser orders for persistent merging
                    orders: merged,
                    loading: false, 
                    isSynced: true, 
                    error: null 
                };
            });
        };

        // Start or update polling
        if (state._pollingInterval) {
            clearInterval(state._pollingInterval);
        }
        
        // We poll every 3 seconds if we are in local mode OR if we just want to keep browser orders synced
        const interval = setInterval(pollLocalSources, 3000);
        pollLocalSources(); // Initial run
        set({ _pollingInterval: interval, _currentPulseKey: pulseKey });

        // 1. Counter Listener (Branch-Aware Reset Detection)
        // If branch changed or went global, unsubscribe the old listener
        if (state._counterUnsubscribe && (state._lastSyncParams?.activeBranchId !== activeBranchId || !activeBranchId || activeBranchId === 'all')) {
            state._counterUnsubscribe();
            set({ _counterUnsubscribe: null });
        }

        const { deviceRole, isLocalFirst, isMongoLocalEnabled, isSqliteLocalEnabled, isTauriSqliteEnabled, isServerOnline } = useLocalServerStore.getState();
        const isMongoModeActive = isMongoLocalEnabled;
        const isSqliteModeActive = isSqliteLocalEnabled || isTauriSqliteEnabled;
        const isHybridModeActive = isLocalFirst && deviceRole === 'client' && isServerOnline;
        const isLocalModeActive = isMongoModeActive || isSqliteModeActive || isHybridModeActive || isLocalFirst;

        if (!isLocalModeActive && activeBranchId && activeBranchId !== 'all') {
            const counterRef = doc(db, 'branch_counters', activeBranchId);

            if (!state._counterUnsubscribe || (state._lastSyncParams?.activeBranchId !== activeBranchId)) {
                // Track last seen counter number for this branch in the store (volatile)
                let lastCounterNum = 0;

                const unsubCounter = onSnapshot(counterRef, (snap) => {
                    if (snap.exists()) {
                        const data = snap.data();
                        const state = get();
                        const newNum = data.lastOrderNumber || 0;
                        const newTs = data.lastResetAt || null;
                        const newLocalTs = data.localSessionStartDate || null;
                        const oldTs = state.currentResetTimestamp;
                        const oldLocalTs = state.localResetTimestamp;

                        // 1. Update metadata in EVERY snapshot to keep filters accurate
                        const newMillis = getTsMillis(newTs);
                        const oldMillis = getTsMillis(oldTs);
                        const newLocalMillis = getTsMillis(newLocalTs);
                        const oldLocalMillis = getTsMillis(oldLocalTs);

                        const tsChanged = (newMillis !== oldMillis) || (newLocalMillis !== oldLocalMillis);
                        
                        if (tsChanged) {
                            set({ 
                                currentResetTimestamp: newTs, 
                                localResetTimestamp: newLocalTs 
                            });
                        }

                        // 2. 🛡️ RESET DETECTION: Trigger re-sync only on actual sequence resets
                        // A reset is: Counter is 0, OR counter decreased, OR it's our first time seeing it.
                        const isRealReset = newNum === 0 || newNum < lastCounterNum || !oldTs;

                        if (isRealReset && tsChanged) {
                            // If in 'Current' mode, trigger a re-sync
                            if (state.pulseHours === 0 && state._activePages.size > 0 && state._lastSyncParams) {
                                const firstPage = Array.from(state._activePages)[0];
                                get().sync(firstPage, state._lastSyncParams);
                            }
                        }
                        
                        lastCounterNum = newNum;
                    }
                });
                set({ _counterUnsubscribe: unsubCounter });
            }
        }

        // 2. Check if ANY page is already synced with THIS EXACT criteria
        if (state._unsubscribe && state._currentPulseKey === pulseKey) {
            // Optimization: Only update activePages if this page wasn't already registered
            if (!state._activePages.has(pageId)) {
                set(v => {
                    const next = new Set(v._activePages);
                    next.add(pageId);
                    return { _activePages: next };
                });
            }
            // Ensure UI is ready WITHOUT redundant state updates
            if (state.loading || !state.isSynced) {
                set({ loading: false, isSynced: true });
            }
            return; // 🚀 STOP HERE! Zero new reads.
        }

        // 3. Fresh listener required (or security/pulse changed)
        set(v => {
            const next = new Set(v._activePages);
            next.add(pageId);
            return { 
                _activePages: next,
                loading: v.orders.length === 0, 
                _currentPulseKey: pulseKey, 
                orders: v.orders 
            };
        });

        // Skip the cloud listener completely in local modes
        const skipCloudListener = isLocalModeActive;

        if (skipCloudListener) {
            if (isMongoModeActive) {
                useNotificationStore.getState().addNotification({
                    id: 'mongo-mode-active',
                    title: 'Mongo Mode',
                    message: 'Mongoose server is the active database. Cloud listener is offline.',
                    type: 'info'
                });
            } else if (isSqliteModeActive) {
                useNotificationStore.getState().addNotification({
                    id: 'sqlite-mode-active',
                    title: 'SQLite Mode',
                    message: 'SQLite database is the active database. Cloud listener is offline.',
                    type: 'info'
                });
            } else {
                useNotificationStore.getState().addNotification({
                    id: 'local-mode-active',
                    title: 'Hybrid Mode',
                    message: 'Connected to Local Server. Cloud listener suspended for performance.',
                    type: 'info'
                });
            }
            set({ isSynced: true });
            return;
        }

        // Add notification for Order Taker page in local mode
        if (isLocalModeActive && pageId === 'order-taker') {
            if (isMongoModeActive) {
                useNotificationStore.getState().addNotification({
                    id: 'mongo-mode-active-ot',
                    title: 'Mongo Mode',
                    message: 'Mongoose server is active. Cloud listener is active ONLY for website orders.',
                    type: 'info'
                });
            } else if (isSqliteModeActive) {
                useNotificationStore.getState().addNotification({
                    id: 'sqlite-mode-active-ot',
                    title: 'SQLite Mode',
                    message: 'SQLite database is active. Cloud listener is active ONLY for website orders.',
                    type: 'info'
                });
            } else {
                useNotificationStore.getState().addNotification({
                    id: 'local-mode-active-ot',
                    title: 'Hybrid Mode',
                    message: 'Connected to Local Server. Cloud listener is active ONLY for website orders.',
                    type: 'info'
                });
            }
        }

        // 4. Kill old listener if exists
        if (state._unsubscribe) {
            state._unsubscribe();
        }

        if (!user || role === null) {
            set({ loading: false });
            return;
        }

        let allFilters: QueryFilterConstraint[] = [];
        const fetchOnlyWebsite = isLocalModeActive || websiteOrdersOnly;

        if (fetchOnlyWebsite) {
            allFilters.push(where('source', '==', 'website'));
            if (businessId) {
                allFilters.push(where('businessId', '==', businessId));
            }
            if (businessDate) {
                allFilters.push(where('businessDate', '==', businessDate));
            }
            if (activeBranchId && activeBranchId !== 'all') {
                allFilters.push(where('branchId', '==', activeBranchId));
            }
        } else {
            // Standard query construction (all filters)
            const isManagement = role === 'superadmin' ||
                role === 'admin' ||
                role === 'manager' ||
                safePerms.includes('orders') ||
                safePerms.includes('admin') ||
                safePerms.includes('owner');

            const isKitchen = safePerms.includes('kitchen') || role === 'chef' || role === 'kitchen';
            const isDispatch = safePerms.includes('dispatch') || role === 'rider' || role === 'waiter' || role === 'staff';

            let logicPart: any = null;

            if (isManagement) {
                // New Security: If restricted by delivery methods (and not full admin), apply filter
                if (role !== 'superadmin' && role !== 'admin' && deliveryMethodAccess?.length > 0) {
                    logicPart = where('deliveryMethod', 'in', deliveryMethodAccess);
                } else {
                    logicPart = null;
                }
            } else {
                const applicableFilters: any[] = [];
                if (isKitchen) {
                    const kitchenStatuses = where('status', 'in', ['pending', 'cooking', 'preparing']);
                    if (safeCatsList.length > 0 && safeCatsList.length <= 10) {
                        applicableFilters.push(and(kitchenStatuses, where('categories', 'array-contains-any', safeCatsList)));
                    } else {
                        applicableFilters.push(kitchenStatuses);
                    }
                }
                if (isDispatch) {
                    const myUid = user?.uid || 'NONE';
                    const myEmail = user?.email?.toLowerCase() || 'NONE';
                    applicableFilters.push(or(
                        where('riderId', '==', myUid),
                        where('riderId', '==', myEmail),
                        and(where('status', 'in', ['ready', 'out_for_delivery', 'cooking', 'pending']), where('riderId', '==', null))
                    ));
                }
                if (applicableFilters.length === 0) {
                    applicableFilters.push(or(
                        where('processedBy.uid', '==', user?.uid),
                        where('processedBy.uid', '==', user?.email?.toLowerCase())
                    ));
                }
                logicPart = applicableFilters.length > 1 ? or(...applicableFilters) : applicableFilters[0];
            }

            let timeFilter;
            if (state.pulseHours === -1) {
                // Strict Business Date Mode
                timeFilter = where('businessDate', '==', businessDate || 'NONE');
            } else if (get().pulseHours === 0) {
                // Strict Current Session (Rolling since last reset)
                const globalTs = get().currentResetTimestamp;
                const localTs = get().localResetTimestamp;
                
                // 🔥 SESSION FILTERING (Multi-Session Safety)
                // Match either the traditional global timestamp OR the exact local session ISO string
                const conditions = [];

                if (globalTs) {
                    const gTs = typeof globalTs === 'string' ? Timestamp.fromDate(new Date(globalTs)) : globalTs;
                    conditions.push(where('createdAt', '>=', gTs));
                }

                if (localTs) {
                    // Ensure we use the exact ISO string format for matching
                    const localSessionString = typeof localTs === 'string' 
                        ? localTs 
                        : (localTs.toDate ? localTs.toDate().toISOString() : new Date((localTs as any).seconds * 1000).toISOString());
                    
                    conditions.push(where('sessionStartDate', '==', localSessionString));
                }

                if (conditions.length > 1) {
                    timeFilter = or(...conditions);
                } else if (conditions.length === 1) {
                    timeFilter = conditions[0];
                } else {
                    const ts = Timestamp.fromDate(new Date(Date.now() - 12 * 60 * 60 * 1000));
                    timeFilter = where('createdAt', '>=', ts);
                }
            } else {
                const timeLimit = new Date();
                timeLimit.setHours(timeLimit.getHours() - (get().pulseHours as number));
                timeFilter = where('createdAt', '>=', Timestamp.fromDate(timeLimit));
            }

            // Include provisional (offline) orders regardless of time filter
            const timeOrProvisional = or(timeFilter, where('isProvisional', '==', true));
            const combinedFilter = logicPart ? and(timeOrProvisional, logicPart) : timeOrProvisional;

            allFilters.push(combinedFilter);

            // Add Branch Filter
            if (activeBranchId && activeBranchId !== 'all') {
                allFilters.push(where('branchId', '==', activeBranchId));
            }
        }

        const finalFilter = and(...allFilters);
        const q = query(collection(db, 'orders'), finalFilter, orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const ordersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));

            const isFromCache = snapshot.metadata.fromCache;
            const count = snapshot.docChanges().length || snapshot.docs.length;
            monitor.log(pageId, isFromCache ? 'cache_hit' : 'read', count, 'orders');

            set(s => {
                const merged = mergeOrders(s._localOrders, ordersData, s._browserOrders || []);
                return {
                    _cloudOrders: ordersData,
                    orders: merged,
                    loading: false,
                    isSynced: true,
                    error: null
                };
            });
        }, (err) => {
            console.error("Firestore sync error:", err);
            
            // Extract Firestore index URL
            const match = err.message.match(/https:\/\/console\.firebase\.google\.com[^\s]*/);
            const indexUrl = match ? match[0] : null;
            const actions = indexUrl ? [{
                type: 'link' as any,
                label: 'Create Index',
                payload: { url: indexUrl }
            }] : undefined;

            useNotificationStore.getState().addNotification({
                title: 'Database Error',
                message: `Order sync lost: ${err.message}`,
                type: 'error',
                persistent: true,
                actions: actions
            });
            set({ error: err.message, loading: false });
        });

        set({ _unsubscribe: unsubscribe });
    },

    unsync: (pageId) => {
        const state = get();
        if (!state._activePages.has(pageId)) return;

        const newPages = new Set(state._activePages);
        newPages.delete(pageId);
        set({ _activePages: newPages });

        // Kill listener only if NO pages are watching
        if (newPages.size === 0 && state._unsubscribe) {
            const timeout = setTimeout(() => {
                const innerState = get();
                if (innerState._activePages.size === 0) {
                    if (innerState._unsubscribe) {
                        innerState._unsubscribe();
                    }
                    if (innerState._pollingInterval) {
                        clearInterval(innerState._pollingInterval);
                    }
                    set({ _unsubscribe: null, _pollingInterval: null, isSynced: false, _currentPulseKey: null, orders: [] });
                }
                set({ _killTimeout: null });
            }, 300000); // 5 Minutes

            set({ _killTimeout: timeout });
        }
    },

    updateLocalOrder: (orderId, data) => {
        set(state => ({
            orders: state.orders.map(o => o.id === orderId ? { ...o, ...data } : o)
        }));
    },

    reset: () => {
        const state = get();
        if (state._unsubscribe) {
            try { state._unsubscribe(); } catch (e) {}
        }
        if (state._counterUnsubscribe) {
            try { state._counterUnsubscribe(); } catch (e) {}
        }
        if (state._pollingInterval) {
            clearInterval(state._pollingInterval);
        }
        if (state._killTimeout) {
            clearTimeout(state._killTimeout);
        }
        set({
            orders: [],
            _localOrders: [],
            _cloudOrders: [],
            _browserOrders: [],
            _unsubscribe: null,
            _counterUnsubscribe: null,
            _activePages: new Set(),
            _currentPulseKey: null,
            _killTimeout: null,
            _pollingInterval: null,
            isSynced: false,
            loading: false,
            error: null
        });
    }
}));

// Subscribe to Local Server Store changes to trigger reactive re-sync across components
let lastLocalState = { ...useLocalServerStore.getState() };
useLocalServerStore.subscribe(
    (state) => {
        // Only trigger if critical connection states actually changed
        const changed = state.isLocalFirst !== lastLocalState.isLocalFirst || 
                        state.localServerIp !== lastLocalState.localServerIp ||
                        state.isServerOnline !== lastLocalState.isServerOnline ||
                        state.isMongoLocalEnabled !== lastLocalState.isMongoLocalEnabled ||
                        state.isMongoOnline !== lastLocalState.isMongoOnline ||
                        state.isSqliteLocalEnabled !== lastLocalState.isSqliteLocalEnabled;
        
        if (changed) {
            lastLocalState = { ...state };
            const orderStore = useOrderStore.getState();
            const lastParams = orderStore._lastSyncParams;
            const activePages = orderStore._activePages;
            
            if (activePages.size > 0 && lastParams) {
                // Pick a random active page key to trigger sync
                const pageId = Array.from(activePages)[0];
                orderStore.sync(pageId, lastParams);
            }
        }
    }
);
