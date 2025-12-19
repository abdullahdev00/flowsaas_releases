import { useQuery } from '@tanstack/react-query';
import { fetchCategories } from '../lib/api/categories';
import type { Category } from '../types/menu';

export const useCategories = () => {
    return useQuery<Category[], Error>({
        queryKey: ['categories'],
        queryFn: fetchCategories,
    });
};
