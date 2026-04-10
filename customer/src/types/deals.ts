export interface DealItem {
    id: string;
    title: string;
    description: string;
    price: number;
    originalPrice: number;
    imageUrl: string;
    isActive: boolean;
    branchId?: string;
    branchIds?: string[];
    items: {
        productId: string;
        productTitle: string;
        quantity: number;
        price: number;
        isFree?: boolean;
        variantLabel?: string;
        variantId?: string;
        flavorLabel?: string;
        flavorId?: string;
        selectionType?: 'fixed' | 'category';
        categoryId?: string;
        categoryName?: string;
        isFlavorDynamic?: boolean;
    }[];
    branchOverrides?: Record<string, {
        price?: number;
        costPrice?: number;
        isAvailable?: boolean;
    }>;
}
