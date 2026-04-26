import { LayoutGrid, List as ListIcon, Search, X, Table as TableIcon } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import type { Category } from '../../../types/menu';

interface MenuFiltersProps {
    categories: Category[];
    activeCategory: string;
    onCategoryChange: (categoryId: string) => void;
    hasDeals?: boolean;
    searchTerm: string;
    onSearchChange: (term: string) => void;
    layout: 'list' | 'grid' | 'table';
    onLayoutChange: (layout: 'list' | 'grid' | 'table') => void;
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
    const [isLayoutDropdownOpen, setIsLayoutDropdownOpen] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Auto-focus input when search mode activates
    useEffect(() => {
        if (isSearchMode && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isSearchMode]);

    // Handle click outside for dropdown
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsLayoutDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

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
        <div className="sticky top-28 z-40 mb-16 -mx-4 md:mx-0 transition-all duration-500">
            <div className="bg-surface/80 backdrop-blur-2xl border-y md:border border-white/5 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] py-2 px-2 md:px-3 md:rounded-[1.5rem] relative group">
                {/* Animated Background Glow */}
                <div className="absolute inset-0 bg-gradient-to-r from-primary/0 via-primary/5 (A0F) to-primary/0 opacity-0 group-hover:opacity-100 transition-opacity duration-1000 pointer-events-none md:rounded-[1.5rem]"></div>

                <div className="flex items-center relative z-10 w-full min-h-[44px]">
                    {isSearchMode ? (
                        /* Desktop Search Mode (Internal to Filter Bar) */
                        <div className="flex-1 flex items-center gap-3 px-4 animate-in slide-in-from-right-4 duration-300">
                            <Search size={14} className="text-primary shrink-0 opacity-60" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={searchTerm}
                                onChange={(e) => onSearchChange(e.target.value)}
                                placeholder="SEARCH OUR SIGNATURE DISHES..."
                                className="flex-1 bg-transparent text-white text-[10px] font-black outline-none placeholder:text-muted/20 uppercase tracking-[0.2em] italic"
                            />
                            <button
                                onClick={handleClearSearch}
                                className="size-8 rounded-xl flex items-center justify-center bg-white/5 text-muted hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    ) : (
                        /* Normal Category Scroller Mode */
                        <div className="flex-1 overflow-hidden">
                            <div className="flex flex-nowrap overflow-x-auto hide-scrollbar gap-2 md:gap-2.5 items-center py-1 px-2">
                                {allOptions.map((cat) => (
                                    <button
                                        key={cat.id}
                                        onClick={() => {
                                            onCategoryChange(cat.id);
                                            if (searchTerm) onSearchChange('');
                                        }}
                                        className={`px-5 py-2 rounded-xl font-black text-[8px] md:text-[9px] transition-all cursor-pointer whitespace-nowrap shrink-0 border uppercase tracking-[0.25em] italic ${activeCategory === cat.id && !searchTerm
                                            ? "bg-primary text-black border-primary shadow-lg shadow-primary/20 scale-105"
                                            : "bg-white/[0.02] border-white/5 text-muted hover:border-primary/40 hover:text-primary"
                                            }`}
                                    >
                                        {cat.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                        {/* Action Group: Search Toggle (Desktop) + Layout Toggle */}
                        <div className="flex items-center ml-1 md:ml-4 border-l border-white/5 pl-1 md:pl-4 shrink-0 gap-2">
                            {!isSearchMode && (
                                <button
                                    onClick={() => setIsSearchMode(true)}
                                    className="hidden md:flex size-10 items-center justify-center rounded-xl bg-white/[0.02] text-muted hover:text-primary hover:bg-white/5 transition-all cursor-pointer border border-transparent hover:border-white/5"
                                    title="Search Menu"
                                >
                                    <Search size={16} />
                                </button>
                            )}
    
                            {showLayoutToggle && (
                                <div className="relative" ref={dropdownRef}>
                                    <button
                                        onClick={() => setIsLayoutDropdownOpen(!isLayoutDropdownOpen)}
                                        className="flex items-center justify-center gap-2 px-3 h-9 rounded-xl bg-black/40 backdrop-blur-md border border-white/10 text-white hover:text-primary transition-all cursor-pointer min-w-[36px]"
                                        title="Change View Layout"
                                    >
                                        {layout === 'grid' ? <LayoutGrid size={16} /> : layout === 'list' ? <ListIcon size={16} /> : <TableIcon size={16} />}
                                    </button>

                                    {isLayoutDropdownOpen && (
                                        <div className="absolute right-0 top-full mt-2 w-32 bg-black/90 backdrop-blur-xl border border-white/10 rounded-2xl p-1.5 flex flex-col gap-1 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-200">
                                            <button
                                                onClick={() => { onLayoutChange('grid'); setIsLayoutDropdownOpen(false); }}
                                                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all cursor-pointer text-xs font-black uppercase tracking-widest ${layout === 'grid' ? 'bg-primary text-black shadow-[0_0_20px_rgba(var(--primary-rgb),0.2)]' : 'text-muted hover:text-white hover:bg-white/5'}`}
                                            >
                                                <LayoutGrid size={14} className={layout === 'grid' ? 'text-black' : 'text-primary'} /> Grid
                                            </button>
                                            <button
                                                onClick={() => { onLayoutChange('list'); setIsLayoutDropdownOpen(false); }}
                                                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all cursor-pointer text-xs font-black uppercase tracking-widest ${layout === 'list' ? 'bg-primary text-black shadow-[0_0_20px_rgba(var(--primary-rgb),0.2)]' : 'text-muted hover:text-white hover:bg-white/5'}`}
                                            >
                                                <ListIcon size={14} className={layout === 'list' ? 'text-black' : 'text-primary'} /> Rows
                                            </button>
                                            <button
                                                onClick={() => { onLayoutChange('table'); setIsLayoutDropdownOpen(false); }}
                                                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all cursor-pointer text-xs font-black uppercase tracking-widest ${layout === 'table' ? 'bg-primary text-black shadow-[0_0_20px_rgba(var(--primary-rgb),0.2)]' : 'text-muted hover:text-white hover:bg-white/5'}`}
                                            >
                                                <TableIcon size={14} className={layout === 'table' ? 'text-black' : 'text-primary'} /> Table
                                            </button>
                                        </div>
                                    )}
                                </div>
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
