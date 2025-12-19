import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MenuItem } from '../types/menu';

export interface CartItem extends MenuItem {
    quantity: number;
    notes?: string;
}

interface CartStore {
    items: CartItem[];
    addItem: (item: MenuItem, quantity?: number, notes?: string) => void;
    removeItem: (itemId: string) => void;
    updateQuantity: (itemId: string, quantity: number) => void;
    updateNotes: (itemId: string, notes: string) => void;
    clearCart: () => void;
    getTotalPrice: () => number;
    getTotalItems: () => number;
}

export const useCartStore = create<CartStore>()(
    persist(
        (set, get) => ({
            items: [],
            addItem: (item, quantity = 1, notes) => set((state) => {
                const existingItem = state.items.find((i) => i.id === item.id);
                if (existingItem) {
                    return {
                        items: state.items.map((i) =>
                            i.id === item.id
                                ? { ...i, quantity: i.quantity + quantity, notes: notes || i.notes }
                                : i
                        ),
                    };
                }
                return { items: [...state.items, { ...item, quantity, notes }] };
            }),
            removeItem: (itemId) => set((state) => ({
                items: state.items.filter((i) => i.id !== itemId),
            })),
            updateQuantity: (itemId, quantity) => set((state) => {
                if (quantity <= 0) {
                    return {
                        items: state.items.filter((i) => i.id !== itemId),
                    };
                }
                return {
                    items: state.items.map((i) =>
                        i.id === itemId ? { ...i, quantity } : i
                    ),
                };
            }),
            updateNotes: (itemId, notes) => set((state) => ({
                items: state.items.map((i) =>
                    i.id === itemId ? { ...i, notes } : i
                ),
            })),
            clearCart: () => set({ items: [] }),
            getTotalPrice: () => {
                return get().items.reduce((total, item) => total + (item.price * item.quantity), 0);
            },
            getTotalItems: () => {
                return get().items.reduce((total, item) => total + item.quantity, 0);
            }
        }),
        {
            name: 'cart-storage',
        }
    )
);
