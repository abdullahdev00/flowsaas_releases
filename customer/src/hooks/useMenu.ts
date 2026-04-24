import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchProducts } from '../lib/api/products';
import { useBranchStore } from '../store/useBranchStore';
import type { MenuItem } from '../types/menu';

export const useMenu = () => {
    const { selectedBranch } = useBranchStore();
    const branchId = selectedBranch?.id;

    const queryResult = useQuery<MenuItem[], Error>({
        queryKey: ['menu'],
        queryFn: fetchProducts,
        staleTime: 1000 * 60 * 30, // 30 minutes cache
        gcTime: 1000 * 60 * 60,    // 1 hour garbage collection
    });

    // Apply branch overrides reactively
    const processedData = useMemo(() => {
        return queryResult.data?.map(item => {
            if (!branchId || !item.branchOverrides?.[branchId]) {
                return item;
            }

            const overrides = item.branchOverrides[branchId];
            return {
                ...item,
                price: overrides.price ?? item.price,
                costPrice: overrides.costPrice ?? item.costPrice,
                isAvailable: overrides.isAvailable ?? item.isAvailable,
                variants: item.variants?.map(variant => {
                    const vOverrides = variant.branchOverrides?.[branchId];
                    if (!vOverrides) return variant;
                    return {
                        ...variant,
                        price: vOverrides.price ?? variant.price,
                        costPrice: vOverrides.costPrice ?? variant.costPrice,
                        isAvailable: vOverrides.isAvailable ?? variant.isAvailable
                    };
                })
            };
        });
    }, [queryResult.data, branchId]);

    return {
        ...queryResult,
        data: processedData
    };
};
