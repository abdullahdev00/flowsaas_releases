export interface Category {
    id: string; // "starters", "mains"
    label: string; // "Starters", "Main Courses"
    order: number; // For sorting
}

export interface Variant {
    id: string;
    label: string;
    labelUrdu?: string;
    nameUrdu?: string;
    price: number;
    wholesalePrice?: number;
    companyPrice?: number;
    isAvailable: boolean;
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
    category: string; // Foreign key to Category.id
    tags?: string[];
    isAvailable: boolean;
    discountType?: 'percentage' | 'fixed';
    discountValue?: number;
    branchId?: string;
    branchIds?: string[];
    costPrice?: number;
    variants?: Variant[];
    flavors?: Flavor[];
    createdAt?: any;
    inventoryConfig?: {
        mode: 'none' | 'stock' | 'recipe' | 'ready';
        currentStock?: number;
    };
    branchOverrides?: Record<string, {
        price?: number;
        costPrice?: number;
        isAvailable?: boolean;
    }>;
    models?: string[];
    formulas?: string[];
    batches?: string[];
}
