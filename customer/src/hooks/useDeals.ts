import { useQuery } from '@tanstack/react-query';
import { fetchActiveDeals } from '../lib/api/deals';
import type { DealItem } from '../types/deals';

export const useDeals = () => {
    return useQuery<DealItem[], Error>({
        queryKey: ['deals'],
        queryFn: fetchActiveDeals,
    });
};
