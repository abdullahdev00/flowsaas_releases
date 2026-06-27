import { useState, memo, useRef, useCallback, useEffect } from 'react';
import type { FC } from 'react';
import { LayoutGrid, List, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Category, MenuItem } from './types';
import PosItemCard from '../ui/ordertaker/PosItemCard';
import { useGridNavigation } from '../../hooks/useGridNavigation';

interface ProductMenuProps {
    categories: Category[];
    selectedCategory: string;
    setSelectedCategory: (id: string) => void;
    filteredItems: MenuItem[];
    addToCart: (item: MenuItem, variant?: any, flavor?: any, quantity?: number, clearSearch?: boolean) => void;
    hideCategories?: boolean;
    itemCardDesign?: 'classic' | 'modern' | 'compact' | 'text';
    gridColumns?: number;
    hasCustomizableItems?: boolean;
    selectedPartner?: any | null;
}

const ProductMenu: FC<ProductMenuProps> = memo(({
    categories,
    selectedCategory,
    setSelectedCategory,
    filteredItems,
    addToCart,
    hideCategories,
    itemCardDesign = 'modern',
    gridColumns = 4,
    hasCustomizableItems = false,
    selectedPartner
}) => {
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
    const scrollRef = useRef<HTMLDivElement>(null);
    const gridRef = useRef<HTMLDivElement>(null);
    const [showLeftArrow, setShowLeftArrow] = useState(false);
    
    useGridNavigation({ containerRef: gridRef, itemSelector: '.pos-item-card' });
    const [showRightArrow, setShowRightArrow] = useState(false);

    const checkScroll = useCallback(() => {
        if (scrollRef.current) {
            const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
            setShowLeftArrow(scrollLeft > 10);
            setShowRightArrow(scrollLeft < scrollWidth - clientWidth - 10);
        }
    }, []);

    useEffect(() => {
        const scrollEl = scrollRef.current;
        if (scrollEl) {
            checkScroll();
            scrollEl.addEventListener('scroll', checkScroll);
            window.addEventListener('resize', checkScroll);
            return () => {
                scrollEl.removeEventListener('scroll', checkScroll);
                window.removeEventListener('resize', checkScroll);
            };
        }
    }, [checkScroll, categories]);

    const scroll = (direction: 'left' | 'right') => {
        if (scrollRef.current) {
            const scrollAmount = 300;
            scrollRef.current.scrollBy({
                left: direction === 'left' ? -scrollAmount : scrollAmount,
                behavior: 'smooth'
            });
        }
    };

    return (
        <div className="flex-1 flex flex-col gap-2 lg:gap-4 overflow-hidden max-w-full">
            {!hideCategories && (
                <div className="flex items-center gap-2 w-full overflow-hidden">
                    {/* Categories Scroll Wrapper */}
                    <div className="grid grid-cols-[minmax(0,1fr)] flex-1 overflow-hidden relative group">
                        {/* Left Arrow Button */}
                        {showLeftArrow && (
                            <div className="absolute left-0 inset-y-0 z-10 hidden lg:flex items-center">
                                <div className="absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-surface to-transparent pointer-events-none" />
                                <button
                                    onClick={() => scroll('left')}
                                    className="relative size-10 bg-surface border border-border-subtle rounded-full flex items-center justify-center text-text-muted hover:text-primary hover:border-primary shadow-xl transition-all cursor-pointer ml-1"
                                >
                                    <ChevronLeft className="w-5 h-5" />
                                </button>
                            </div>
                        )}

                        <div 
                            ref={scrollRef}
                            className="flex flex-nowrap gap-1 lg:gap-3 overflow-x-auto pb-2 no-scrollbar scroll-smooth"
                        >
                            <button
                                onClick={() => setSelectedCategory('all')}
                                className={`shrink-0 px-4 lg:px-8 py-2.5 lg:py-3.5 rounded-xl font-black text-[9px] lg:text-sm uppercase tracking-widest transition-all whitespace-nowrap border cursor-pointer ${selectedCategory === 'all'
                                    ? 'bg-primary border-primary text-black shadow-lg shadow-primary/20'
                                    : 'bg-surface border-border-subtle text-text-muted hover:text-text-main hover:border-primary/20'
                                    }`}
                            >
                                All
                            </button>

                            <button
                                onClick={() => setSelectedCategory('deals')}
                                className={`shrink-0 px-4 lg:px-8 py-2.5 lg:py-3.5 rounded-xl font-black text-[9px] lg:text-sm uppercase tracking-widest transition-all whitespace-nowrap border cursor-pointer ${selectedCategory === 'deals'
                                    ? 'bg-amber-500 border-amber-500 text-black shadow-lg shadow-amber-500/20'
                                    : 'bg-surface border-border-subtle text-text-muted hover:text-text-main hover:border-primary/20'
                                    }`}
                            >
                                🔥 Deals
                            </button>

                            {hasCustomizableItems && (
                                <button
                                    onClick={() => setSelectedCategory('customizable')}
                                    className={`shrink-0 px-4 lg:px-8 py-2.5 lg:py-3.5 rounded-xl font-black text-[9px] lg:text-sm uppercase tracking-widest transition-all whitespace-nowrap border cursor-pointer ${selectedCategory === 'customizable'
                                        ? 'bg-purple-500 border-purple-500 text-black shadow-lg shadow-purple-500/20'
                                        : 'bg-surface border-border-subtle text-text-muted hover:text-text-main hover:border-primary/20'
                                        }`}
                                >
                                    ✨ Customizable
                                </button>
                            )}

                            {categories.map(cat => (
                                <button
                                    key={cat.id}
                                    onClick={() => setSelectedCategory(cat.id)}
                                    className={`shrink-0 px-4 lg:px-8 py-2.5 lg:py-3.5 rounded-xl font-black text-[9px] lg:text-sm uppercase tracking-widest transition-all whitespace-nowrap border cursor-pointer ${selectedCategory === cat.id
                                        ? 'bg-primary border-primary text-black shadow-lg shadow-primary/20'
                                        : 'bg-surface border-border-subtle text-text-muted hover:text-text-main hover:border-primary/20'
                                        }`}
                                >
                                    {cat.label}
                                </button>
                            ))}
                        </div>

                        {/* Right Arrow Button */}
                        {showRightArrow && (
                            <div className="absolute right-0 inset-y-0 z-10 hidden lg:flex items-center">
                                <div className="absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-surface to-transparent pointer-events-none" />
                                <button
                                    onClick={() => scroll('right')}
                                    className="relative size-10 bg-surface border border-border-subtle rounded-full flex items-center justify-center text-text-muted hover:text-primary hover:border-primary shadow-xl transition-all cursor-pointer mr-1"
                                >
                                    <ChevronRight className="w-5 h-5" />
                                </button>
                            </div>
                        )}
                    </div>

                    {/* View Toggle */}
                    <div className="flex bg-surface-lighter p-0.5 rounded-lg border border-border-subtle shrink-0">
                        <button
                            onClick={() => setViewMode('grid')}
                            className={`p-1 lg:p-1.5 rounded-md transition-all cursor-pointer ${viewMode === 'grid' ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'}`}
                        >
                            <LayoutGrid className="w-4 h-4 lg:w-[18px] lg:h-[18px]" />
                        </button>
                        <button
                            onClick={() => setViewMode('list')}
                            className={`p-1 lg:p-1.5 rounded-md transition-all cursor-pointer ${viewMode === 'list' ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'}`}
                        >
                            <List className="w-4 h-4 lg:w-[18px] lg:h-[18px]" />
                        </button>
                    </div>
                </div>
            )}

            {/* Matrix / List */}
            <div className="flex-1 overflow-y-auto pr-0.5 custom-scrollbar min-w-0">
                <div 
                    ref={gridRef}
                    className={`
                    ${viewMode === 'grid'
                        ? `grid ${
                            gridColumns === 1 ? 'grid-cols-1 sm:grid-cols-1 md:grid-cols-1 lg:grid-cols-1 xl:grid-cols-1' :
                            gridColumns === 2 ? 'grid-cols-2 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2' :
                            gridColumns === 3 ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3' :
                            gridColumns === 4 ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4' :
                            gridColumns === 5 ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5' :
                            'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'
                            } ${itemCardDesign === 'compact' ? 'gap-1 lg:gap-2' : 'gap-1.5 lg:gap-4'}`
                        : 'flex flex-col gap-2'
                    }
                `}>
                    {filteredItems.map(item => (
                        <PosItemCard
                            key={item.id}
                            item={item}
                            addToCart={addToCart}
                            viewMode={viewMode}
                            cardDesign={itemCardDesign}
                            selectedPartner={selectedPartner}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
});

export default ProductMenu;
