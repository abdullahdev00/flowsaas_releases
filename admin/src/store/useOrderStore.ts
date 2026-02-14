import { create } from 'zustand';
import { db } from '../firebase';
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
    type Unsubscribe
} from 'firebase/firestore';

interface OrderState {
    orders: any[];
    loading: boolean;
    error: string | null;
    isSynced: boolean;

    // Internal listener management
    _unsubscribe: Unsubscribe | null;
    _activePages: Set<string>;
    _currentPulseKey: string | null;
    _killTimeout: any | null;

    // Actions
    sync: (pageId: string, constraints: {
        user: any;
        role: string | null;
        permissions: string[];
        categoryAccess: string[];
        deliveryMethodAccess: string[];
    }) => void;
    unsync: (pageId: string) => void;
    updateLocalOrder: (orderId: string, data: any) => void;
    pulseHours: number;
    setPulseHours: (hours: number) => void;
}

export const useOrderStore = create<OrderState>((set, get) => ({
    orders: [],
    loading: true,
    error: null,
    isSynced: false,
    _unsubscribe: null,
    _activePages: new Set(),
    _currentPulseKey: null,
    _killTimeout: null,
    pulseHours: parseInt(localStorage.getItem('global_pulse_hours') || '12'),

    setPulseHours: (hours) => {
        localStorage.setItem('global_pulse_hours', String(hours));
        set({ pulseHours: hours });
    },

    sync: (pageId, { user, role, permissions, categoryAccess, deliveryMethodAccess }) => {
        const state = get();

        // 0. If there's a pending kill, cancel it
        if (state._killTimeout) {
            clearTimeout(state._killTimeout);
            set({ _killTimeout: null });
        }

        const safePerms = permissions || [];
        const safeCatsList = categoryAccess || [];
        const safeMethodsList = deliveryMethodAccess || [];

        const safeCats = [...safeCatsList].sort().join(',');
        const safeMethods = [...safeMethodsList].sort().join(',');
        const safePermsKey = [...safePerms].sort().join(',');

        const pulseKey = `${role}-${user?.uid}-${safeCats}-${safeMethods}-${safePermsKey}-${state.pulseHours}`;

        // 1. Check if ANY page is already synced with THIS EXACT criteria
        // If the key matches and we have a listener, we don't need a new one!
        if (state._unsubscribe && state._currentPulseKey === pulseKey) {
            // Just register this page as an observer if it's not already
            if (!state._activePages.has(pageId)) {
                set(v => ({ _activePages: new Set(v._activePages).add(pageId) }));
            }
            // Ensure UI is ready
            if (state.loading || !state.isSynced) {
                set({ loading: false, isSynced: true });
            }
            return; // 🚀 STOP HERE! Zero new reads.
        }

        // 2. Manage active pages set for a fresh listener
        if (!state._activePages.has(pageId)) {
            set(v => ({ _activePages: new Set(v._activePages).add(pageId) }));
        }

        // 3. New connection required (or security/pulse changed)
        if (state._unsubscribe) {
            console.log(`[OrderStore] Pulse Scope Shift (${state._currentPulseKey} -> ${pulseKey}). New Listener Required.`);
            state._unsubscribe();
        }

        if (!user || role === null) {
            if (state.loading) set({ loading: false });
            return;
        }

        set({ loading: true, _currentPulseKey: pulseKey, orders: [] });

        // 2. Build Airtight Role-Based Query (Combined Roles Supported)
        const isManagement = role === 'superadmin' ||
            role === 'admin' ||
            role === 'manager' ||
            safePerms.includes('orders') ||
            safePerms.includes('admin') ||
            safePerms.includes('owner');

        const isKitchen = safePerms.includes('kitchen') || role === 'chef' || role === 'kitchen';
        const isDispatch = safePerms.includes('dispatch') || role === 'rider' || role === 'waiter' || role === 'staff';

        const timeLimit = new Date();
        timeLimit.setHours(timeLimit.getHours() - state.pulseHours);

        let logicPart: any = null;

        if (isManagement) {
            // Managers see EVERYTHING in the pulse window
            logicPart = null;
        } else {
            // Staff/Riders might have multiple roles (e.g. Kitchen + Dispatch)
            // We build a list of all applicable filters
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

            // Fallback for simple Order Takers (Staff with no specific Kitchen/Dispatch role)
            if (applicableFilters.length === 0) {
                applicableFilters.push(where('processedBy.uid', '==', user?.uid));
            }

            // Combine all filter branches into a single OR query
            logicPart = applicableFilters.length > 1 ? or(...applicableFilters) : applicableFilters[0];
        }

        // 3. Assemble Query
        const createdAtFilter = where('createdAt', '>=', Timestamp.fromDate(timeLimit));

        const combinedFilter = logicPart ? and(createdAtFilter, logicPart) : createdAtFilter;

        const constraints: any[] = [combinedFilter, orderBy('createdAt', 'desc')];
        const q = query(collection(db, 'orders'), ...constraints);

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const ordersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));

            // Track Reads accurately (Only count server updates as billable reads)
            const isFromCache = snapshot.metadata.fromCache;
            const count = snapshot.docChanges().length || snapshot.docs.length;
            monitor.log(pageId, isFromCache ? 'cache_hit' : 'read', count, 'orders');

            set({
                orders: ordersData,
                loading: false,
                isSynced: true,
                error: null
            });
        }, (err) => {
            console.error("[OrderStore] Pulse Error:", err);
            set({ error: err.message, loading: false });
        });

        set({ _unsubscribe: unsubscribe });
    },

    unsync: (pageId) => {
        const state = get();
        const newPages = new Set(state._activePages);
        newPages.delete(pageId);
        set({ _activePages: newPages });

        // Kill listener only if NO pages are watching
        if (newPages.size === 0 && state._unsubscribe) {
            // Wait 5s before killing (Grace period for navigation)
            const timeout = setTimeout(() => {
                const innerState = get();
                if (innerState._activePages.size === 0 && innerState._unsubscribe) {
                    console.log("[OrderStore] Grace period expired. Killing listener.");
                    innerState._unsubscribe();
                    set({ _unsubscribe: null, isSynced: false, _currentPulseKey: null, orders: [] });
                }
                set({ _killTimeout: null });
            }, 900000); // 15 Minutes

            set({ _killTimeout: timeout, loading: true });
        }
    },

    updateLocalOrder: (orderId, data) => {
        set(state => ({
            orders: state.orders.map(o => o.id === orderId ? { ...o, ...data } : o)
        }));
    }
}));
