import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface OrderItem {
    id: string;
    title: string;
    price: number;
    quantity: number;
    imageUrl: string;
    notes?: string;
    isGift?: boolean;
}

export interface Order {
    id: string;
    orderNumber?: string;
    items: OrderItem[];
    subtotal: number;
    discount?: number;
    appliedCoupon?: {
        code: string;
        type: string;
        value: number;
        freeItems?: {
            id: string;
            title: string;
            imageUrl: string;
        }[];
    };
    deliveryFee: number;
    tax: number;
    total: number;
    status: string;
    deliveryMethod: string;
    shippingAddress?: string;
    serviceCharges?: number;
    packingFee?: number;
    tableNumber?: string | null;
    createdAt: number; // Storing as timestamp for persistence
}

interface OrderStore {
    activeOrders: Order[];
    lastFetched: number | null;
    isLoading: boolean;
    error: string | null;

    // Actions
    setOrders: (orders: Order[]) => void;
    addOrder: (order: Order) => void;
    fetchOrders: (uid: string, force?: boolean) => Promise<void>;
    clearOrders: () => void;
}

const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

export const useOrderStore = create<OrderStore>()(
    persist(
        (set, get) => ({
            activeOrders: [],
            lastFetched: null,
            isLoading: false,
            error: null,

            setOrders: (orders) => set({
                activeOrders: orders,
                lastFetched: Date.now(),
                error: null
            }),

            addOrder: (order) => set((state) => ({
                activeOrders: [order, ...state.activeOrders],
                lastFetched: Date.now() // Treat manual add as a fresh state
            })),

            fetchOrders: async (uid, force = false) => {
                const { lastFetched, isLoading } = get();
                const now = Date.now();

                // Cache logic: return if already loading or if data is fresh (unless forced)
                if (isLoading) return;
                if (!force && lastFetched && (now - lastFetched < CACHE_DURATION)) {
                    return;
                }

                set({ isLoading: true, error: null });

                try {
                    const ordersRef = collection(db, 'orders');
                    const q = query(ordersRef, where('uid', '==', uid));
                    const querySnapshot = await getDocs(q);

                    const fetchedOrders: Order[] = [];
                    const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);

                    querySnapshot.forEach((doc) => {
                        const data = doc.data();
                        const createdAtDate = data.createdAt?.toDate?.() || data.createdAt?.seconds ? new Date(data.createdAt.seconds * 1000) : new Date();
                        const createdAt = createdAtDate.getTime();

                        // Filtering
                        if (data.status === 'completed') return;
                        if (data.status === 'rejected' && createdAt < twentyFourHoursAgo) return;

                        fetchedOrders.push({
                            id: doc.id,
                            ...data,
                            createdAt
                        } as Order);
                    });

                    // Sort: newest first
                    fetchedOrders.sort((a, b) => b.createdAt - a.createdAt);

                    set({
                        activeOrders: fetchedOrders,
                        lastFetched: Date.now(),
                        isLoading: false
                    });
                } catch (err) {
                    console.error("OrderStore fetch error:", err);
                    set({ error: "Failed to fetch orders", isLoading: false });
                }
            },

            clearOrders: () => set({ activeOrders: [], lastFetched: null, error: null })
        }),
        {
            name: 'order-storage',
            // Only persist orders and timestamp
            partialize: (state) => ({
                activeOrders: state.activeOrders,
                lastFetched: state.lastFetched
            }),
        }
    )
);
