import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface OperatingHours {
    isOpen: boolean;
    openingTime: string;
    closingTime: string;
}

export interface Settings {
    restaurantName: string;
    address: string;
    phone: string;
    email: string;
    taxEnabled: boolean;
    taxPercentage: number;
    serviceChargeEnabled: boolean;
    serviceChargePercentage: number;
    serviceChargeAmount?: number;
    deliveryCharges: number;
    packagingCharges: number;
    freeDeliveryMinOrder: number;
    minimumOrderAmount: number;
    requireLocationGPS?: boolean;
    isOpen: boolean;
    orderCutoffMinutes: number;
    operatingDays: Record<string, OperatingHours>;
    openingTime: string;
    closingTime: string;
    orderMethods?: {
        delivery: boolean;
        pickup: boolean;
        dineIn: boolean;
        counter: boolean;
    };
    paymentTiming?: {
        delivery: 'before' | 'after';
        pickup: 'before' | 'after';
        dineIn: 'before' | 'after';
        counter: 'before' | 'after';
    };
    orderVerification?: {
        delivery: boolean;
        pickup: boolean;
        dineIn: boolean;
        counter: boolean;
        staff: boolean;
    };
    promoAttemptsLimit?: number;
    businessDate: string;
}

interface SettingsStore {
    settings: Settings | null;
    isLoading: boolean;
    error: string | null;
    lastFetched: number | null;
    isTableActive: boolean;
    fetchSettings: (force?: boolean) => Promise<void>;
    checkTableStatus: (tableNumber: string | null) => Promise<void>;
}


export const useSettingsStore = create<SettingsStore>()(
    persist(
        (set, get) => ({
            settings: null,
            isLoading: false,
            error: null,
            lastFetched: null,
            isTableActive: true,

            fetchSettings: async (force = false) => {
                const now = Date.now();
                const { lastFetched, isLoading } = get();

                // By default, we want fresh data on every page load/refresh
                // We only skip if force is false AND we have very recent data (less than 10 seconds)
                const STALE_THRESHOLD = 30 * 60 * 1000; // 30 minutes

                if (!force && lastFetched && (now - lastFetched < STALE_THRESHOLD)) {
                    return;
                }

                if (isLoading) return;

                set({ isLoading: true, error: null });

                try {
                    const businessId = import.meta.env.VITE_BUSINESS_ID;
                    let dataToSet: any = null;

                    if (businessId) {
                        const q = query(collection(db, 'restaurantSettings'), where('businessId', '==', businessId), limit(1));
                        const snap = await getDocs(q);
                        if (!snap.empty) {
                            dataToSet = snap.docs[0].data();
                        }
                    }

                    if (!dataToSet) {
                        // Modern fallback: try to load the first available restaurant settings
                        const qFallback = query(collection(db, 'restaurantSettings'), limit(1));
                        const snapFallback = await getDocs(qFallback);
                        if (!snapFallback.empty) {
                            dataToSet = snapFallback.docs[0].data();
                        }
                    }

                    if (dataToSet) {
                        set({
                            settings: dataToSet as Settings,
                            lastFetched: now,
                            isLoading: false
                        });
                    } else {
                        set({ error: 'Settings not found', isLoading: false });
                    }
                } catch (err: any) {
                    console.error('Error fetching settings:', err);
                    set({ error: err.message, isLoading: false });
                }
            },

            checkTableStatus: async (tableNumber: string | null) => {
                if (!tableNumber || tableNumber === 'Counter') {
                    set({ isTableActive: true });
                    return;
                }

                try {
                    const tablesRef = collection(db, 'tables');
                    const q = query(tablesRef, where('number', '==', tableNumber), limit(1));
                    const tableSnap = await getDocs(q);

                    if (!tableSnap.empty) {
                        const tableData = tableSnap.docs[0].data();
                        set({ isTableActive: tableData.isActive !== false });
                    } else {
                        // If table not found, assume inactive to be safe
                        set({ isTableActive: false });
                    }
                } catch (err) {
                    console.error("Error checking table status in store:", err);
                    // Don't change status on error to avoid blocking users unnecessarily
                }
            },
        }),
        {
            name: 'restaurant-settings',
            partialize: (state) => ({
                settings: state.settings,
                lastFetched: state.lastFetched,
                isTableActive: state.isTableActive
            }),
        }
    )
);
