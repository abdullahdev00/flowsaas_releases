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

interface OrderState {
    orders: any[];
    loading: boolean;
    error: string | null;
    isSynced: boolean;

    // Internal state for hybrid merging
    _localOrders: any[];
    _cloudOrders: any[];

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
    }) => void;
    unsync: (pageId: string) => void;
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
        const { user, role, permissions, categoryAccess, deliveryMethodAccess, activeBranchId, businessDate } = params;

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

        const pulseKey = `${role}-${user?.uid}-${safeCats}-${safeMethods}-${safePermsKey}-${currentState.pulseHours}-${currentTsMillis}-${localTsMillis}-${activeBranchId}-${businessDateHeader}`;

        // Save for potential automated re-sync (on counter reset)
        set({ _lastSyncParams: params });

        const { isLocalFirst, localServerIp, isServerOnline } = useLocalServerStore.getState();

        const getOrderTime = (o: any) => {
            if (o.updatedAt) return getTsMillis(o.updatedAt);
            if (o.createdAt) return getTsMillis(o.createdAt);
            return 0;
        };

        const mergeOrders = (local: any[], cloud: any[]) => {
            const map = new Map();
            // 1. Add Cloud (Base)
            cloud.forEach(o => map.set(o.id, { ...o, _source: 'cloud' }));
            // 2. Overlay Local (Priority)
            local.forEach(o => {
                if (!map.has(o.id)) {
                    map.set(o.id, { ...o, _source: 'local' });
                } else {
                    const existing = map.get(o.id);
                    const tLocal = getOrderTime(o);
                    const tCloud = getOrderTime(existing);
                    
                    // Prioritize local if it's provisional or newer
                    if (o.isProvisional || tLocal >= tCloud) {
                        map.set(o.id, { ...o, _source: 'both' });
                    }
                }
            });
            return Array.from(map.values()).sort((a, b) => {
                const { sortType, sortDirection } = get();
                
                if (sortType === 'number') {
                    const numA = Number(a.orderNumber) || 0;
                    const numB = Number(b.orderNumber) || 0;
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

        // --- LOCAL FIRST SYNC logic (Hybrid Mode) ---
        if (isLocalFirst && isServerOnline) {
             
             const fetchLocalOrders = async () => {
                 try {
                     const isCurrentSession = get().pulseHours === 0;
                     let sinceTs = '';

                     if (isCurrentSession) {
                         // 🔥 FETCH LOCAL COUNTER to get current reset timestamp (Local Source of Truth)
                         try {
                            const cRes = await fetch(`http://${localServerIp}:3001/api/orders/counter/current?branchId=${activeBranchId || 'all'}`);
                            if (cRes.ok) {
                                const cData = await cRes.json();
                                if (cData.success && cData.updatedAt) {
                                    sinceTs = cData.updatedAt;

                                    // 🔥 SYNC STORE TIMESTAMP: Ensure cloud listener also knows about the new local session 
                                    const localDate = new Date(cData.updatedAt);
                                    const localTs = Timestamp.fromDate(localDate);
                                    const currentTs = get().currentResetTimestamp;
                                    const newNum = cData.orderNumber || 0;
                                    
                                    // 🛡️ SECURITY: Only allow a 'Reset' if:
                                    // 1. Counter is 0 (Fresh Session)
                                    // 2. Counter has DECREASED (Manual Override)
                                    // 3. We don't have a session yet
                                    const isRealReset = newNum === 0 || (!currentTs) || (currentTs && newNum < (get().orders[0]?.orderNumber || 999999));

                                    // If local is newer AND it's a real reset, update store
                                    if (isRealReset && (!currentTs || getTsMillis(localTs) > getTsMillis(currentTs) + 1000)) {
                                        set({ currentResetTimestamp: localTs });

                                        // 🔥 FORCE RE-SYNC: Restart everything with updated session metadata
                                        const lastParams = get()._lastSyncParams;
                                        if (lastParams && get()._activePages.size > 0) {
                                           const pageId = Array.from(get()._activePages)[0];
                                           get().sync(pageId, lastParams);
                                        }
                                    }
                                }
                            }
                         } catch (e) {
                             useNotificationStore.getState().addNotification({
                                 title: 'Sync Warning',
                                 message: 'Local counter fetch failed. Using cloud timestamp fallback.',
                                 type: 'warning'
                             });
                         }

                         if (!sinceTs) {
                            const ts = state.currentResetTimestamp;
                            if (ts) {
                                sinceTs = typeof ts === 'string' ? ts : (typeof ts.toDate === 'function' ? ts.toDate().toISOString() : new Date(ts.seconds * 1000).toISOString());
                            }
                         }
                     } else if (get().pulseHours > 0) {
                        const timeLimit = new Date();
                        timeLimit.setHours(timeLimit.getHours() - (get().pulseHours as number));
                        sinceTs = timeLimit.toISOString();
                     }

                     const url = `http://${localServerIp}:3001/api/orders?branchId=${activeBranchId || 'all'}&businessDate=${businessDate || ''}&since=${sinceTs}&limit=100`;
                     const response = await fetch(url);
                     if (!response.ok) throw new Error("Local API error");
                     const result = await response.json();
                     const newData = (result.data || []).map((o: any) => {
                        // Normalize local dates to look like cloud dates (POJO format) for store consistency
                        const normalize = (val: any) => {
                            if (!val || typeof val !== 'string') return val;
                            const d = new Date(val);
                            if (isNaN(d.getTime())) return val;
                            return { 
                                seconds: Math.floor(d.getTime() / 1000), 
                                nanoseconds: 0,
                                toDate: () => d 
                            };
                        };

                        return {
                            ...o,
                            createdAt: normalize(o.createdAt),
                            updatedAt: normalize(o.updatedAt),
                            sessionStartDate: normalize(o.sessionStartDate),
                            _source: 'local'
                        };
                     });
                     
                     set(s => {
                         // Strictly filter local orders by branch if requested
                         const branchFilteredLocal = (activeBranchId && activeBranchId !== 'all')
                            ? newData.filter((o: any) => o.branchId === activeBranchId)
                            : newData;

                         const merged = mergeOrders(branchFilteredLocal, s._cloudOrders);
                         return { 
                            _localOrders: newData, 
                            orders: merged,
                            loading: false, 
                            isSynced: true, 
                            error: null 
                         };
                     });
                 } catch (err: any) {
                     useNotificationStore.getState().addNotification({
                         id: 'local-poll-fail',
                         title: 'Local Sync Error',
                         message: 'Failed to poll local orders. Check local server connection.',
                         type: 'error',
                         persistent: true
                     });
                 }
             };

             fetchLocalOrders();
             const interval = setInterval(fetchLocalOrders, 3000);
             set({ _pollingInterval: interval, _currentPulseKey: pulseKey, loading: true });
        } else {
            set({ _pollingInterval: null, _localOrders: [] });
        }

        // 1. Counter Listener (Branch-Aware Reset Detection)
        const counterPath = activeBranchId && activeBranchId !== 'all' 
            ? ['branch_counters', activeBranchId] 
            : ['settings', 'counters'];
        
        const counterRef = doc(db, counterPath[0], counterPath[1]);

        // If branch changed, we need a new counter listener
        if (state._counterUnsubscribe && state._lastSyncParams?.activeBranchId !== activeBranchId) {
            state._counterUnsubscribe();
            set({ _counterUnsubscribe: null });
        }

        if (!state._counterUnsubscribe || (state._lastSyncParams?.activeBranchId !== activeBranchId)) {
            // Track last seen counter number for this branch in the store (volatile)
            let lastCounterNum = 0;

            const unsubCounter = onSnapshot(counterRef, (snap) => {
                if (snap.exists()) {
                    const data = snap.data();
                    const state = get();
                    const newNum = data.orderNumber || 0;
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
                loading: true, 
                _currentPulseKey: pulseKey, 
                orders: [] 
            };
        });

        const { deviceRole } = useLocalServerStore.getState();
        const skipCloudListener = isLocalFirst && deviceRole === 'client' && isServerOnline;

        if (skipCloudListener) {
            useNotificationStore.getState().addNotification({
                id: 'local-mode-active',
                title: 'Hybrid Mode',
                message: 'Connected to Local Server. Cloud listener suspended for performance.',
                type: 'info'
            });
            set({ isSynced: true }); 
            return;
        }

        // 4. Kill old listener if exists
        if (state._unsubscribe) {
            state._unsubscribe();
        }

        if (!user || role === null) {
            set({ loading: false });
            return;
        }

        // Logic Part construction...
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

        const allFilters: QueryFilterConstraint[] = [combinedFilter];

        // 6. Add Branch Filter
        if (activeBranchId && activeBranchId !== 'all') {
            allFilters.push(where('branchId', '==', activeBranchId));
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
                const merged = mergeOrders(s._localOrders, ordersData);
                return {
                    _cloudOrders: ordersData,
                    orders: merged,
                    loading: false,
                    isSynced: true,
                    error: null
                };
            });
        }, (err) => {
            useNotificationStore.getState().addNotification({
                title: 'Database Error',
                message: `Order sync lost: ${err.message}`,
                type: 'error',
                persistent: true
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
    }
}));

// Subscribe to Local Server Store changes to trigger reactive re-sync across components
let lastLocalState = { ...useLocalServerStore.getState() };
useLocalServerStore.subscribe(
    (state) => {
        // Only trigger if critical connection states actually changed
        const changed = state.isLocalFirst !== lastLocalState.isLocalFirst || 
                        state.localServerIp !== lastLocalState.localServerIp ||
                        state.isServerOnline !== lastLocalState.isServerOnline;
        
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
