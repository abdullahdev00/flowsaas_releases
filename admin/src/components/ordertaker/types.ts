export interface Variant {
    id: string;
    label: string;
    price: number;
    isAvailable: boolean;
    costPrice?: number;
    inventoryConfig?: {
        mode: 'none' | 'stock' | 'recipe' | 'ready';
        currentStock?: number;
    };
}

export interface Flavor {
    id: string;
    label: string;
    isAvailable: boolean;
}

export interface MenuItem {
    id: string;
    title: string;
    description: string;
    price: number;
    imageUrl: string;
    category: string;
    isAvailable: boolean;
    costPrice?: number;
    items?: any[];
    variants?: Variant[];
    flavors?: Flavor[];
    inventoryConfig?: {
        mode: 'none' | 'stock' | 'recipe' | 'ready';
        currentStock?: number;
    };
    order?: number;
}

export interface Category {
    id: string;
    label: string;
    order: number;
}

export interface Customer {
    id: string;
    displayName: string;
    phoneNumber: string;
    whatsappNumber: string;
    addresses?: any[];
    isBlocked?: boolean;
    isLedgerEnabled?: boolean;
    ledgerBalance?: number;
}

export interface Table {
    id: string;
    number: string;
    status: string;
    isActive: boolean;
}

export interface CartItem extends MenuItem {
    quantity: number;
    notes?: string;
    selectedVariant?: Variant;
    selectedFlavor?: Flavor;
    isReady?: boolean;
    readyQuantity?: number; // Internal counter for partial readiness
    readyAt?: any;
    readyBy?: any;
    inventoryDeducted?: boolean;
    inventoryDeductedAt?: any;
    deductedQuantity?: number; // Internal counter for stock deduction
    isServed?: boolean;
    servedQuantity?: number; // Internal counter for partial serving
    servedAt?: any;
    servedBy?: any;
}

export type OrderType = 'dine_in' | 'pickup' | 'delivery' | 'kiosk';
