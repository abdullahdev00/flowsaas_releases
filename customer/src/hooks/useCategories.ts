import { useQuery } from '@tanstack/react-query';
import { fetchCategories } from '../lib/api/categories';
import type { Category } from '../types/menu';

export const useCategories = () => {
    return useQuery<Category[], Error>({
        queryKey: ['categories'],
        queryFn: fetchCategories,
        staleTime: 1000 * 60 * 30, // 30 minutes cache
        gcTime: 1000 * 60 * 60,    // 1 hour garbage collection
    });
};
