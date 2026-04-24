import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchActiveDeals } from '../lib/api/deals';
import { useBranchStore } from '../store/useBranchStore';
import type { DealItem } from '../types/deals';

export const useDeals = () => {
    const { selectedBranch } = useBranchStore();
    const branchId = selectedBranch?.id;

    const queryResult = useQuery<DealItem[], Error>({
        queryKey: ['deals'],
        queryFn: fetchActiveDeals,
    });

    // Apply branch overrides reactively
    const processedData = useMemo(() => {
        return queryResult.data?.map(deal => {
            if (!branchId || !deal.branchOverrides?.[branchId]) {
                return deal;
            }

            const overrides = deal.branchOverrides[branchId];
            return {
                ...deal,
                price: overrides.price ?? deal.price,
                isAvailable: overrides.isAvailable ?? deal.isActive // Note: deals use isActive in some places, isAvailable in others.
            };
        });
    }, [queryResult.data, branchId]);

    return {
        ...queryResult,
        data: processedData
    };
};
