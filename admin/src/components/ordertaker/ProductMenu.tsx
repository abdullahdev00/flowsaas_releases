import { useState } from 'react';
import type { FC } from 'react';
import type { Category, MenuItem } from './types';
import PosItemCard from '../ui/ordertaker/PosItemCard';

interface ProductMenuProps {
    categories: Category[];
    selectedCategory: string;
    setSelectedCategory: (id: string) => void;
    filteredItems: MenuItem[];
    addToCart: (item: MenuItem) => void;
}

const ProductMenu: FC<ProductMenuProps> = ({
    categories,
    selectedCategory,
    setSelectedCategory,
    filteredItems,
    addToCart
}) => {
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

    return (
        <div className="flex-1 flex flex-col gap-2 lg:gap-4 overflow-hidden max-w-full">
            <div className="flex items-center gap-2 w-full overflow-hidden">
                {/* Categories Scroll Wrapper */}
                <div className="grid grid-cols-[minmax(0,1fr)] flex-1 overflow-hidden">
                    <div className="flex flex-nowrap gap-1 lg:gap-3 overflow-x-auto pb-2 custom-scrollbar scroll-smooth">
                        <button
                            onClick={() => setSelectedCategory('all')}
                            className={`shrink-0 px-4 lg:px-8 py-2.5 lg:py-3.5 rounded-xl font-black text-[9px] lg:text-sm uppercase tracking-widest transition-all whitespace-nowrap border cursor-pointer ${selectedCategory === 'all'
                                ? 'bg-primary border-primary text-black shadow-lg shadow-primary/20'
                                : 'bg-white/5 border-white/5 text-gray-400 hover:text-white hover:border-white/10'
                                }`}
                        >
                            All
                        </button>

                        <button
                            onClick={() => setSelectedCategory('deals')}
                            className={`shrink-0 px-4 lg:px-8 py-2.5 lg:py-3.5 rounded-xl font-black text-[9px] lg:text-sm uppercase tracking-widest transition-all whitespace-nowrap border cursor-pointer ${selectedCategory === 'deals'
                                ? 'bg-amber-500 border-amber-500 text-black shadow-lg shadow-amber-500/20'
                                : 'bg-white/5 border-white/5 text-gray-400 hover:text-white hover:border-white/10'
                                }`}
                        >
                            🔥 Deals
                        </button>

                        {categories.map(cat => (
                            <button
                                key={cat.id}
                                onClick={() => setSelectedCategory(cat.id)}
                                className={`shrink-0 px-4 lg:px-8 py-2.5 lg:py-3.5 rounded-xl font-black text-[9px] lg:text-sm uppercase tracking-widest transition-all whitespace-nowrap border cursor-pointer ${selectedCategory === cat.id
                                    ? 'bg-primary border-primary text-black shadow-lg shadow-primary/20'
                                    : 'bg-white/5 border-white/5 text-gray-400 hover:text-white hover:border-white/10'
                                    }`}
                            >
                                {cat.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* View Toggle */}
                <div className="flex bg-black/40 p-0.5 rounded-lg border border-white/5 shrink-0">
                    <button
                        onClick={() => setViewMode('grid')}
                        className={`p-1 lg:p-1.5 rounded-md transition-all cursor-pointer ${viewMode === 'grid' ? 'bg-primary text-black' : 'text-gray-500 hover:text-white'}`}
                    >
                        <span className="material-symbols-outlined block text-sm lg:text-lg">grid_view</span>
                    </button>
                    <button
                        onClick={() => setViewMode('list')}
                        className={`p-1 lg:p-1.5 rounded-md transition-all cursor-pointer ${viewMode === 'list' ? 'bg-primary text-black' : 'text-gray-500 hover:text-white'}`}
                    >
                        <span className="material-symbols-outlined block text-sm lg:text-lg">view_list</span>
                    </button>
                </div>
            </div>

            {/* Matrix / List */}
            <div className="flex-1 overflow-y-auto pr-0.5 custom-scrollbar min-w-0">
                <div className={`
                    ${viewMode === 'grid'
                        ? 'grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xxl:grid-cols-5 gap-1.5 lg:gap-4'
                        : 'flex flex-col gap-2'
                    }
                `}>
                    {filteredItems.map(item => (
                        <PosItemCard
                            key={item.id}
                            item={item}
                            addToCart={addToCart}
                            viewMode={viewMode}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
};

export default ProductMenu;
