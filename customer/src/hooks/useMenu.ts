import { useQuery } from '@tanstack/react-query';
import { fetchProducts } from '../lib/api/products';
import type { MenuItem } from '../types/menu';

export const useMenu = () => {
    return useQuery<MenuItem[], Error>({
        queryKey: ['menu'],
        queryFn: fetchProducts,
        staleTime: 1000 * 60 * 30, // 30 minutes cache
        gcTime: 1000 * 60 * 60,    // 1 hour garbage collection
    });
};
