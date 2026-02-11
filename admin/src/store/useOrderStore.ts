import { create } from 'zustand';
import { db } from '../firebase';
import {
    collection,
    query,
    where,
    onSnapshot,
    orderBy,
    Timestamp,
    and,
    or,
    limit as firestoreLimit,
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

        const safeCats = [...(categoryAccess || [])].sort().join(',');
        const safeMethods = [...(deliveryMethodAccess || [])].sort().join(',');
        const pulseKey = `${role}-${user?.uid}-${safeCats}-${safeMethods}-${state.pulseHours}`;

        if (state._activePages.has(pageId) && state._currentPulseKey === pulseKey && state._unsubscribe) {
            set({ loading: false, isSynced: true });
            return;
        }

        if (!state._activePages.has(pageId)) {
            set(v => ({ _activePages: new Set(v._activePages).add(pageId) }));
        }

        if (state._unsubscribe) {
            if (state._currentPulseKey === pulseKey) {
                // Same query already running by another page
                set({ loading: false, isSynced: true });
                return;
            } else {
                // Security, Role or pulseHours changed
                console.log("[OrderStore] Pulse dynamic changed. Re-syncing...");
                state._unsubscribe();
                set({ _unsubscribe: null, orders: [], isSynced: false, loading: true });
            }
        }

        if (!user || role === null) return;

        // 0. Safe Defaults for Inputs
        const safePerms = permissions || [];
        const safeCatsList = categoryAccess || [];

        set({ loading: true, _currentPulseKey: pulseKey });

        // 2. Build Airtight Role-Based Query
        const isManagement = role === 'superadmin' ||
            role === 'admin' ||
            role === 'manager' ||
            safePerms.includes('orders') ||
            safePerms.includes('admin') ||
            safePerms.includes('owner');
        const isKitchen = safePerms.includes('kitchen') || role === 'chef' || role === 'kitchen';
        const isDispatch = safePerms.includes('dispatch') || role === 'rider' || role === 'waiter' || role === 'staff';

        const timeLimit = new Date();
        timeLimit.setHours(timeLimit.getHours() - state.pulseHours); // Use configured pulse hours

        const constraints: any[] = [
            where('createdAt', '>=', Timestamp.fromDate(timeLimit)),
            orderBy('createdAt', 'desc')
        ];

        let logicPart: any = null;

        if (isManagement) {
            // Managers see ALL orders in the pulse window (for Log consistency)
            logicPart = null;
        } else if (isKitchen) {
            // Kitchen sees pending/cooking
            const kitchenStatuses = where('status', 'in', ['pending', 'cooking', 'preparing']);
            if (safeCatsList.length > 0 && safeCatsList.length <= 10) {
                logicPart = and(kitchenStatuses, where('categories', 'array-contains-any', safeCatsList));
            } else {
                logicPart = kitchenStatuses;
            }
        } else if (isDispatch) {
            // Dispatch/Riders see Ready orders or orders Assigned to them
            const myUid = user?.uid || 'NONE';
            const myEmail = user?.email?.toLowerCase() || 'NONE';

            logicPart = or(
                where('riderId', '==', myUid),
                where('riderId', '==', myEmail),
                and(where('status', 'in', ['ready', 'out_for_delivery', 'cooking', 'pending']), where('riderId', '==', null))
            );
        } else {
            // Order Taker (Staff) Level: See their own processed orders
            logicPart = where('processedBy.uid', '==', user?.uid);
        }

        // 3. Assemble Query
        const queryConstraints: any[] = [constraints[0]];
        if (logicPart) queryConstraints.push(logicPart);
        queryConstraints.push(constraints[1]);
        queryConstraints.push(firestoreLimit(200));

        const q = query(collection(db, 'orders'), ...queryConstraints);

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const ordersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));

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
            }, 5000);

            set({ _killTimeout: timeout, loading: true });
        }
    },

    updateLocalOrder: (orderId, data) => {
        set(state => ({
            orders: state.orders.map(o => o.id === orderId ? { ...o, ...data } : o)
        }));
    }
}));
