import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MenuItem, Variant } from '../types/menu';

export interface CartItem extends MenuItem {
    quantity: number;
    notes?: string;
    selectedVariant?: Variant;
    dealItems?: {
        productId: string;
        productTitle: string;
        quantity: number;
        price: number;
        isFree?: boolean;
        variantLabel?: string;
        variantId?: string;
    }[];
}

interface CartStore {
    items: CartItem[];
    kitchenInstructions: string;
    appliedCoupon: any | null;
    tableNumber: string | null;
    tableTimestamp: number | null;
    addItem: (item: MenuItem, quantity?: number, variant?: Variant, notes?: string) => void;
    removeItem: (cartItemId: string) => void;
    updateQuantity: (cartItemId: string, quantity: number) => void;
    updateNotes: (cartItemId: string, notes: string) => void;
    setKitchenInstructions: (text: string) => void;
    setTableNumber: (number: string | null) => void;
    setIsCounterOrder: (active: boolean) => void;
    isCounterOrder: boolean;
    applyCoupon: (coupon: any) => void;
    removeCoupon: () => void;
    clearCart: () => void;
    getTotalPrice: () => number;
    getDiscountAmount: () => number;
    getTotalItems: () => number;
}

export const useCartStore = create<CartStore>()(
    persist(
        (set, get) => ({
            items: [],
            kitchenInstructions: '',
            appliedCoupon: null,
            tableNumber: null,
            tableTimestamp: null,
            isCounterOrder: false,
            addItem: (item, quantity = 1, variant, notes) => set((state) => {
                const cartItemId = variant ? `${item.id}-${variant.id}` : item.id;
                const existingItem = state.items.find((i) => {
                    const id = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                    return id === cartItemId;
                });

                const targetConfig = variant?.inventoryConfig || item.inventoryConfig;
                const isStockTracked = targetConfig?.mode === 'stock' || targetConfig?.mode === 'ready';
                const maxStock = targetConfig?.currentStock ?? 999;

                if (existingItem) {
                    const newQuantity = existingItem.quantity + quantity;
                    if (isStockTracked && newQuantity > maxStock) {
                        alert(`Only ${maxStock} units of ${item.title}${variant ? ` (${variant.label})` : ''} available in stock!`);
                        return state;
                    }

                    return {
                        items: state.items.map((i) => {
                            const id = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                            return id === cartItemId
                                ? { ...i, quantity: newQuantity, notes: notes || i.notes }
                                : i;
                        }),
                    };
                }

                if (isStockTracked && quantity > maxStock) {
                    alert(`Sorry, only ${maxStock} units of ${item.title}${variant ? ` (${variant.label})` : ''} available!`);
                    return state;
                }

                return {
                    items: [...state.items, {
                        ...item,
                        quantity,
                        notes,
                        selectedVariant: variant,
                        price: variant ? variant.price : item.price
                    }]
                };
            }),
            removeItem: (cartItemId) => set((state) => ({
                items: state.items.filter((i) => {
                    const id = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                    return id !== cartItemId;
                }),
            })),
            updateQuantity: (cartItemId, quantity) => set((state) => {
                if (quantity <= 0) {
                    return {
                        items: state.items.filter((i) => {
                            const id = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                            return id !== cartItemId;
                        }),
                    };
                }

                const itemToUpdate = state.items.find((i) => {
                    const id = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                    return id === cartItemId;
                });

                if (itemToUpdate) {
                    const targetConfig = itemToUpdate.selectedVariant?.inventoryConfig || itemToUpdate.inventoryConfig;
                    const isStockTracked = targetConfig?.mode === 'stock' || targetConfig?.mode === 'ready';
                    const maxStock = targetConfig?.currentStock ?? 999;

                    if (isStockTracked && quantity > maxStock) {
                        alert(`Maximum units available: ${maxStock}`);
                        return state;
                    }
                }

                return {
                    items: state.items.map((i) => {
                        const id = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                        return id === cartItemId ? { ...i, quantity } : i;
                    }),
                };
            }),
            updateNotes: (cartItemId, notes) => set((state) => ({
                items: state.items.map((i) => {
                    const id = i.selectedVariant ? `${i.id}-${i.selectedVariant.id}` : i.id;
                    return id === cartItemId ? { ...i, notes } : i;
                }),
            })),
            setKitchenInstructions: (text: string) => set({ kitchenInstructions: text }),
            setTableNumber: (number) => set({
                tableNumber: number,
                tableTimestamp: number ? Date.now() : null
            }),
            setIsCounterOrder: (active) => set({ isCounterOrder: active }),
            applyCoupon: (coupon) => set({ appliedCoupon: coupon }),
            removeCoupon: () => set({ appliedCoupon: null }),
            clearCart: () => set({
                items: [],
                kitchenInstructions: '',
                appliedCoupon: null,
                tableNumber: null,
                tableTimestamp: null,
                isCounterOrder: false
            }),
            getTotalPrice: () => {
                return get().items.reduce((total, item) => total + (item.price * item.quantity), 0);
            },
            getDiscountAmount: () => {
                const { items, appliedCoupon } = get();
                if (!appliedCoupon) return 0;

                const subtotal = items.reduce((total, item) => total + (item.price * item.quantity), 0);

                if (appliedCoupon.type === 'percentage') {
                    return (subtotal * appliedCoupon.value) / 100;
                } else if (appliedCoupon.type === 'fixed') {
                    return Math.min(appliedCoupon.value, subtotal);
                }

                return 0;
            },
            getTotalItems: () => {
                let count = get().items.reduce((total, item) => total + item.quantity, 0);
                return count;
            }
        }),
        {
            name: 'cart-storage',
        }
    )
);
