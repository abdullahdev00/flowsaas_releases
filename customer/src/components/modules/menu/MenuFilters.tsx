import type { Category } from '../../../types/menu';

interface MenuFiltersProps {
    categories: Category[];
    activeCategory: string;
    onCategoryChange: (categoryId: string) => void;
    hasDeals?: boolean;
}

export default function MenuFilters({ categories, activeCategory, onCategoryChange, hasDeals }: MenuFiltersProps) {
    // Combine all options into a single array for consistent layout
    const allOptions = [
        { id: 'all', label: 'All' },
        ...(hasDeals ? [{ id: 'deals', label: '🔥 Hot Deals' }] : []),
        ...categories.map(cat => ({ id: cat.id, label: cat.label }))
    ];

    return (
        <div className="sticky top-24 z-40 mb-16 -mx-4 md:mx-0">
            <div className="bg-surface/95 backdrop-blur-lg border-y md:border border-dark/10 shadow-xl py-4 px-6 md:rounded-full">
                <div className="flex flex-nowrap overflow-x-auto overflow-hidden hide-scrollbar gap-3 md:gap-4 justify-start items-center">
                    {allOptions.map((cat) => (
                        <button
                            key={cat.id}
                            onClick={() => onCategoryChange(cat.id)}
                            className={`px-6 py-2.5 rounded-full font-bold text-sm transition-all cursor-pointer whitespace-nowrap shrink-0 border uppercase tracking-wider ${activeCategory === cat.id
                                ? "bg-primary text-white border-primary shadow-lg shadow-primary/20 scale-105"
                                : "bg-surface border-dark/10 text-muted hover:border-primary/50 hover:text-primary"
                                }`}
                        >
                            {cat.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* In-file Style to hide scrollbar */}
            <style>{`
                .hide-scrollbar::-webkit-scrollbar {
                    display: none;
                }
                .hide-scrollbar {
                    -ms-overflow-style: none;
                    scrollbar-width: none;
                }
            `}</style>
        </div>
    );
}
