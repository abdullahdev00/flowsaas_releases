
export interface GroupableItem {
    id?: string;
    productId?: string;
    title?: string;
    productTitle?: string;
    price?: number;
    variantLabel?: string;
    flavorLabel?: string;
    selectedVariant?: { label: string };
    selectedFlavor?: { label: string };
    quantity?: number;
    [key: string]: any;
}

/**
 * Standardized utility to group sub-items (fixed or dynamic) by their attributes.
 * Prevents redundant rows for identical items with the same variants/flavors.
 */
export const groupSubItems = (items: GroupableItem[] = []) => {
    const groups: Record<string, any> = {};

    items.forEach(item => {
        const id = item.productId || item.id || 'unknown';
        const title = item.productTitle || item.title || 'Unknown Item';
        const price = item.price || 0;
        const variant = item.variantLabel || item.selectedVariant?.label || '';
        const flavor = item.flavorLabel || item.selectedFlavor?.label || '';
        const quantity = item.quantity || 1;

        // Composite key for uniqueness
        const groupKey = `${id}-${title}-${price}-${variant}-${flavor}`;

        if (groups[groupKey]) {
            groups[groupKey].quantity += quantity;
        } else {
            groups[groupKey] = {
                ...item,
                id,
                title,
                price,
                variant,
                flavor,
                quantity
            };
        }
    });

    return Object.values(groups);
};
