import { LayoutGrid, List as ListIcon, Search, X } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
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
    const [isSearchMode, setIsSearchMode] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    // Auto-focus input when search mode activates
    useEffect(() => {
        if (isSearchMode && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isSearchMode]);

    // Update search mode state if searchTerm is cleared from outside (like Reset button)
    useEffect(() => {
        if (!searchTerm && isSearchMode) {
            setIsSearchMode(false);
        }
    }, [searchTerm]);

    // Combine all options into a single array for consistent layout
    const allOptions = [
        { id: 'all', label: 'All' },
        ...(hasDeals ? [{ id: 'deals', label: '🔥 Hot Deals' }] : []),
        ...categories.map(cat => ({ id: cat.id, label: cat.label }))
    ];

    const handleClearSearch = () => {
        onSearchChange('');
        setIsSearchMode(false);
    };

    return (
        <div className="sticky top-24 z-40 mb-16 -mx-4 md:mx-0 transition-all duration-500">
            <div className="bg-surface/90 backdrop-blur-xl border-y md:border border-white/5 shadow-2xl py-2 px-2 md:px-3 md:rounded-full relative overflow-hidden group">
                {/* Animated Background Glow */}
                <div className="absolute -inset-1 bg-gradient-to-r from-primary/0 via-primary/5 to-primary/0 opacity-0 group-hover:opacity-100 transition-opacity duration-1000 pointer-events-none"></div>

                <div className="flex items-center relative z-10 w-full min-h-[44px]">
                    {isSearchMode ? (
                        /* Desktop Search Mode (Internal to Filter Bar) */
                        <div className="flex-1 flex items-center gap-3 px-4 animate-in slide-in-from-right-4 duration-300">
                            <Search size={18} className="text-primary shrink-0" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={searchTerm}
                                onChange={(e) => onSearchChange(e.target.value)}
                                placeholder="Search our signature dishes..."
                                className="flex-1 bg-transparent text-white text-sm font-bold outline-none placeholder:text-muted/40 uppercase tracking-widest"
                            />
                            <button
                                onClick={handleClearSearch}
                                className="size-8 rounded-full flex items-center justify-center bg-white/5 text-muted hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>
                    ) : (
                        /* Normal Category Scroller Mode */
                        <div className="flex-1 overflow-hidden">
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
                    )}

                    {/* Action Group: Search Toggle (Desktop) + Layout Toggle */}
                    <div className="flex items-center ml-1 md:ml-2 border-l border-white/10 pl-1 md:pl-2 shrink-0 gap-1">
                        {!isSearchMode && (
                            <button
                                onClick={() => setIsSearchMode(true)}
                                className="hidden md:flex size-10 items-center justify-center rounded-full bg-white/5 text-muted hover:text-primary hover:bg-white/10 transition-all cursor-pointer"
                                title="Search Menu"
                            >
                                <Search size={18} />
                            </button>
                        )}

                        {showLayoutToggle && (
                            <button
                                onClick={() => onLayoutChange(layout === 'grid' ? 'list' : 'grid')}
                                className="size-10 rounded-full flex items-center justify-center text-muted hover:text-primary hover:bg-white/5 transition-all cursor-pointer"
                                title={layout === 'grid' ? "Switch to List View" : "Switch to Grid View"}
                            >
                                {layout === 'grid' ? <ListIcon size={20} /> : <LayoutGrid size={20} />}
                            </button>
                        )}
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
