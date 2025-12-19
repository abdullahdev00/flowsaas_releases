import { useQuery } from '@tanstack/react-query';
import { fetchProducts } from '../lib/api/products';
import type { MenuItem } from '../types/menu';

export const useMenu = () => {
    return useQuery<MenuItem[], Error>({
        queryKey: ['menu'],
        queryFn: fetchProducts,
    });
};
