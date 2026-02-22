import { useState, useRef, useEffect } from 'react';
import { Search, X, LayoutGrid, List as ListIcon } from 'lucide-react';
import type { Category } from '../../../types/menu';

interface MenuFiltersProps {
    categories: Category[];
    activeCategory: string;
    onCategoryChange: (categoryId: string) => void;
    hasDeals?: boolean;
    searchTerm: string;
    onSearchChange: (term: string) => void;
    layout: 'list' | 'grid';
    onLayoutChange: (layout: 'list' | 'grid') => void;
    showLayoutToggle?: boolean;
}

export default function MenuFilters({
    categories,
    activeCategory,
    onCategoryChange,
    hasDeals,
    searchTerm,
    onSearchChange,
    layout,
    onLayoutChange,
    showLayoutToggle = true
}: MenuFiltersProps) {
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    // Combine all options into a single array for consistent layout
    const allOptions = [
        { id: 'all', label: 'All' },
        ...(hasDeals ? [{ id: 'deals', label: '🔥 Hot Deals' }] : []),
        ...categories.map(cat => ({ id: cat.id, label: cat.label }))
    ];

    useEffect(() => {
        if (isSearchOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isSearchOpen]);

    return (
        <div className="sticky top-24 z-40 mb-16 -mx-4 md:mx-0">
            <div className="bg-surface/90 backdrop-blur-xl border-y md:border border-white/5 shadow-2xl py-2 px-2 md:px-3 md:rounded-full relative overflow-hidden group">
                {/* Animated Background Glow */}
                <div className="absolute -inset-1 bg-gradient-to-r from-primary/0 via-primary/5 to-primary/0 opacity-0 group-hover:opacity-100 transition-opacity duration-1000 pointer-events-none"></div>

                <div className="flex items-center relative z-10 w-full">
                    {/* Categories Scroller - Shrinks to 0 when search is open */}
                    <div className={`transition-all duration-500 ease-in-out overflow-hidden ${isSearchOpen ? 'w-0 opacity-0' : 'flex-1 opacity-100'}`}>
                        <div className="flex flex-nowrap overflow-x-auto hide-scrollbar gap-2 md:gap-3 items-center py-1 px-2">
                            {allOptions.map((cat) => (
                                <button
                                    key={cat.id}
                                    onClick={() => {
                                        onCategoryChange(cat.id);
                                        if (searchTerm) onSearchChange('');
                                    }}
                                    className={`px-6 py-2.5 rounded-full font-bold text-[10px] md:text-xs transition-all cursor-pointer whitespace-nowrap shrink-0 border uppercase tracking-widest ${activeCategory === cat.id && !searchTerm
                                        ? "bg-primary text-darkier border-primary shadow-[0_0_15px_rgba(212,175,55,0.3)] scale-105"
                                        : "bg-white/5 border-white/10 text-muted hover:border-primary/50 hover:text-primary"
                                        }`}
                                >
                                    {cat.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Search Bar Container */}
                    <div className={`transition-all duration-500 ease-in-out flex items-center ${isSearchOpen ? 'flex-1' : 'w-12 justify-center'}`}>
                        <div className={`relative flex items-center w-full transition-all duration-500 ${isSearchOpen ? 'px-4' : 'px-0'}`}>
                            {/* Search Icon / Trigger */}
                            <button
                                onClick={() => setIsSearchOpen(!isSearchOpen)}
                                className={`shrink-0 flex items-center justify-center cursor-pointer transition-all duration-300 ${isSearchOpen ? 'text-primary mr-3' : 'size-10 rounded-full hover:bg-white/5 text-muted hover:text-primary'}`}
                            >
                                <Search size={20} />
                            </button>

                            {/* Full Width Input when open */}
                            <input
                                ref={inputRef}
                                type="text"
                                placeholder="Search our signature dishes..."
                                value={searchTerm}
                                onChange={(e) => onSearchChange(e.target.value)}
                                className={`bg-transparent border-none outline-none text-main placeholder:text-muted/40 text-sm font-medium transition-all duration-500 h-10 ${isSearchOpen ? 'flex-1 opacity-100 visible' : 'w-0 opacity-0 invisible'}`}
                            />

                            {/* Clear/Close Button */}
                            {(isSearchOpen || searchTerm) && (
                                <button
                                    onClick={() => {
                                        if (searchTerm) {
                                            onSearchChange('');
                                            inputRef.current?.focus();
                                        } else {
                                            setIsSearchOpen(false);
                                        }
                                    }}
                                    className="ml-2 p-2 text-muted hover:text-primary transition-colors shrink-0 cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            )}

                            {/* Layout Toggle - Only show if search is not taking full width and feature is enabled */}
                            {!isSearchOpen && showLayoutToggle && (
                                <div className="flex items-center ml-1 md:ml-2 border-l border-white/10 pl-1 md:pl-2">
                                    <button
                                        onClick={() => onLayoutChange(layout === 'grid' ? 'list' : 'grid')}
                                        className="size-10 rounded-full flex items-center justify-center text-muted hover:text-primary hover:bg-white/5 transition-all cursor-pointer"
                                        title={layout === 'grid' ? "Switch to List View" : "Switch to Grid View"}
                                    >
                                        {layout === 'grid' ? <ListIcon size={20} /> : <LayoutGrid size={20} />}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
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
