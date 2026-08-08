export interface Variant {
    id: string;
    label: string;
    labelUrdu?: string;
    nameUrdu?: string;
    price: number;
    wholesalePrice?: number;
    companyPrice?: number;
    isAvailable: boolean;
    isOpenPrice?: boolean;
    costPrice?: number;
    inventoryConfig?: {
        mode: 'none' | 'stock' | 'recipe' | 'ready';
        currentStock?: number;
    };
    branchOverrides?: Record<string, {
        price?: number;
        costPrice?: number;
        isAvailable?: boolean;
    }>;
    platformPrices?: Record<string, number | string>;
}

export interface Flavor {
    id: string;
    label: string;
    isAvailable: boolean;
}

export interface MenuItem {
    id: string;
    title: string;
    titleUrdu?: string;
    nameUrdu?: string;
    description: string;
    price: number;
    wholesalePrice?: number;
    companyPrice?: number;
    imageUrl: string;
    category: string;
    isAvailable: boolean;
    isOpenPrice?: boolean;
    isCustomizable?: boolean;
    maxItems?: number;
    costPrice?: number;
    barcode?: string;
    barcodes?: string[];
    qrcode?: string;
    qrcodes?: string[];
    models?: string[];
    formulas?: string[];
    batches?: string[];
    items?: {
        productId?: string;
        productTitle?: string;
        quantity: number;
        price: number;
        costPrice: number;
        isFree?: boolean;
        variantLabel?: string;
        variantId?: string;
        flavorLabel?: string;
        flavorId?: string;
        // Dynamic Fields
        selectionType?: 'fixed' | 'category';
        categoryId?: string;
        categoryName?: string;
        isFlavorDynamic?: boolean;
        isEditable?: boolean;
    }[];
    variants?: Variant[];
    flavors?: Flavor[];
    inventoryConfig?: {
        mode: 'none' | 'stock' | 'recipe' | 'ready';
        currentStock?: number;
    };
    branchOverrides?: Record<string, {
        price?: number;
        costPrice?: number;
        isAvailable?: boolean;
    }>;
    platformPrices?: Record<string, number | string>;
    order?: number;
    discountType?: 'percentage' | 'fixed';
    discountValue?: number;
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

export interface DeliveryPartner {
    id: string;
    name: string;
    isActive: boolean;
}

export interface SubItem {
    id: string;
    title: string;
    price: number;
    basePrice?: number;
    platformPrices?: Record<string, number | string>;
    costPrice: number;
    category?: string;
}

export interface CartItem extends MenuItem {
    quantity: number;
    notes?: string;
    instructions?: string;
    selectedVariant?: Variant;
    selectedFlavor?: Flavor;
    originalPrice?: number;
    menuPrice?: number;
    priceMode?: 'retail' | 'wholesale' | 'cost' | 'company';
    cartDiscountType?: 'percentage' | 'fixed' | null;
    cartDiscountValue?: number;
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
    subItems?: SubItem[];
    basePrice?: number;
    selectedSelections?: {
        itemIndex: number;
        productId: string;
        productTitle: string;
        price: number;
        costPrice: number;
        variantLabel?: string;
        variantId?: string;
        flavorLabel?: string;
        flavorId?: string;
        isSwapped?: boolean;
    }[];
}

export type OrderType = 'dine_in' | 'pickup' | 'delivery' | 'kiosk';
