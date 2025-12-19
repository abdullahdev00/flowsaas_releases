import type { Category } from '../../../types/menu';

interface MenuFiltersProps {
    categories: Category[];
    activeCategory: string;
    onCategoryChange: (categoryId: string) => void;
}

export default function MenuFilters({ categories, activeCategory, onCategoryChange }: MenuFiltersProps) {
    // Add "All" option manually
    const allOption = { id: 'all', label: 'All', order: 0 };
    const displayCategories = [allOption, ...categories];

    return (
        <div className="flex flex-wrap justify-center gap-3 md:gap-4 mb-16 sticky top-24 z-40 py-4 bg-dark/95 backdrop-blur-lg -mx-4 px-4 md:mx-0 md:rounded-full border-y md:border border-white/10 shadow-2xl transition-all">
            {displayCategories.map((cat) => (
                <button
                    key={cat.id}
                    onClick={() => onCategoryChange(cat.id)}
                    className={`px-5 md:px-6 py-2 rounded-full font-bold text-sm transition-all cursor-pointer ${activeCategory === cat.id
                        ? "bg-primary text-black shadow-[0_0_10px_rgba(212,175,55,0.3)]"
                        : "bg-surface border border-white/10 text-gray-300 hover:border-primary hover:text-primary"
                        }`}
                >
                    {cat.label}
                </button>
            ))}
        </div>
    );
}
