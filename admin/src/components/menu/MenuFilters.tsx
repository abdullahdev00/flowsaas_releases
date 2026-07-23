import { LayoutGrid, PlusSquare, PlusCircle, Edit2, Trash2, Server, Building2, AlertTriangle, Clock, CalendarX, Upload, CheckSquare, XSquare, MoreHorizontal } from 'lucide-react';

interface MenuFiltersProps {
    categories: any[];
    selectedCategory: string;
    onCategoryChange: (category: string) => void;
    onAddNew: () => void;
    onAddCategory: () => void;
    onManageCompanies?: () => void;
    onImportData?: () => void;
    onOpenMoreActions?: () => void;
    onEditCategory: (cat: any) => void;
    onDeleteCategory: (cat: any) => void;
    advancedFilter: 'all' | 'low_stock' | 'near_expiry' | 'expired';
    onAdvancedFilterChange: (filter: 'all' | 'low_stock' | 'near_expiry' | 'expired') => void;
    counts: { lowStock: number; nearExpiry: number; expired: number };
    selectedCount?: number;
    totalVisibleCount?: number;
    isAllSelected?: boolean;
    onSelectAll?: () => void;
    onClearSelection?: () => void;
    onBulkDelete?: () => void;
}

export default function MenuFilters({
    categories,
    selectedCategory,
    onCategoryChange,
    onAddNew,
    onAddCategory,
    onManageCompanies,
    onImportData,
    onOpenMoreActions,
    onEditCategory,
    onDeleteCategory,
    advancedFilter,
    onAdvancedFilterChange,
    counts,
    selectedCount = 0,
    totalVisibleCount = 0,
    isAllSelected = false,
    onSelectAll,
    onClearSelection,
    onBulkDelete
}: MenuFiltersProps) {
    return (
        <div className="w-full space-y-4 px-2 sm:px-0 overflow-hidden">
            {/* 1. Category Scroll Power House */}
            <div className="grid grid-cols-[minmax(0,1fr)] w-full bg-surface/60 backdrop-blur-md rounded-2xl border border-border-subtle p-1.5 shadow-2xl overflow-hidden">
                <div
                    className="w-full overflow-x-auto custom-scrollbar scroll-smooth touch-pan-x pb-2"
                    style={{ WebkitOverflowScrolling: 'touch' }}
                >
                    <div className="flex flex-nowrap items-center gap-2 min-w-max px-1 pt-1">
                        <FilterButton
                            label="All"
                            active={selectedCategory === 'all'}
                            onClick={() => onCategoryChange('all')}
                            icon={<LayoutGrid className="w-5 h-5" />}
                        />

                        <div className="h-6 w-px bg-border-subtle mx-1 shrink-0" />

                        {categories.map((cat) => (
                            <FilterButton
                                key={cat.id}
                                label={cat.label}
                                active={selectedCategory === cat.id}
                                onClick={() => onCategoryChange(cat.id)}
                                onEdit={() => onEditCategory(cat)}
                                onDelete={() => onDeleteCategory(cat)}
                                isSynced={cat.isSynced !== false && cat.sync !== false && cat.synced !== false}
                            />
                        ))}
                    </div>
                </div>
            </div>

            {/* Advanced Filters & Bulk Actions Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-surface/40 p-1.5 rounded-2xl border border-border-subtle/50 w-full">
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        onClick={() => onAdvancedFilterChange('all')}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                            advancedFilter === 'all'
                                ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                : 'text-text-muted hover:text-text-main hover:bg-surface-lighter'
                        }`}
                    >
                        <LayoutGrid className="w-4 h-4" />
                        <span>All Items</span>
                    </button>

                    <button
                        onClick={() => onAdvancedFilterChange('low_stock')}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                            advancedFilter === 'low_stock'
                                ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                                : 'text-text-muted hover:text-amber-500 hover:bg-amber-500/10'
                        }`}
                    >
                        <AlertTriangle className="w-4 h-4" />
                        <span>Low Stock</span>
                        {counts.lowStock > 0 && (
                            <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-black ${
                                advancedFilter === 'low_stock' ? 'bg-black text-amber-500' : 'bg-amber-500/20 text-amber-500'
                            }`}>
                                {counts.lowStock}
                            </span>
                        )}
                    </button>

                    <button
                        onClick={() => onAdvancedFilterChange('near_expiry')}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                            advancedFilter === 'near_expiry'
                                ? 'bg-yellow-500 text-black shadow-lg shadow-yellow-500/20'
                                : 'text-text-muted hover:text-yellow-500 hover:bg-yellow-500/10'
                        }`}
                    >
                        <Clock className="w-4 h-4" />
                        <span>Near Expiry</span>
                        {counts.nearExpiry > 0 && (
                            <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-black ${
                                advancedFilter === 'near_expiry' ? 'bg-black text-yellow-500' : 'bg-yellow-500/20 text-yellow-500'
                            }`}>
                                {counts.nearExpiry}
                            </span>
                        )}
                    </button>

                    <button
                        onClick={() => onAdvancedFilterChange('expired')}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                            advancedFilter === 'expired'
                                ? 'bg-red-500 text-white shadow-lg shadow-red-500/20'
                                : 'text-text-muted hover:text-red-500 hover:bg-red-500/10'
                        }`}
                    >
                        <CalendarX className="w-4 h-4" />
                        <span>Expired</span>
                        {counts.expired > 0 && (
                            <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-black ${
                                advancedFilter === 'expired' ? 'bg-white text-red-500' : 'bg-red-500/20 text-red-500'
                            }`}>
                                {counts.expired}
                            </span>
                        )}
                    </button>
                </div>

                {/* Bulk Select / Delete Controls */}
                <div className="flex items-center gap-2 ml-auto">
                    {onSelectAll && (
                        <button
                            type="button"
                            onClick={onSelectAll}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer border ${
                                isAllSelected
                                    ? 'bg-primary/20 border-primary text-primary'
                                    : 'bg-surface-lighter border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                        >
                            <CheckSquare className="w-4 h-4" />
                            <span>{isAllSelected ? 'Deselect All' : `Select All (${totalVisibleCount})`}</span>
                        </button>
                    )}

                    {selectedCount > 0 && (
                        <>
                            {onClearSelection && (
                                <button
                                    type="button"
                                    onClick={onClearSelection}
                                    className="p-1.5 rounded-xl bg-surface-lighter text-text-muted hover:text-text-main border border-border-subtle transition-all cursor-pointer"
                                    title="Clear Selection"
                                >
                                    <XSquare className="w-4 h-4" />
                                </button>
                            )}

                            {onBulkDelete && (
                                <button
                                    type="button"
                                    onClick={onBulkDelete}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest bg-red-500/10 border border-red-500/30 text-red-500 hover:bg-red-500 hover:text-white transition-all cursor-pointer shadow-lg shadow-red-500/10 animate-pulse"
                                >
                                    <Trash2 className="w-4 h-4" />
                                    <span>Delete ({selectedCount})</span>
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* 2. Management Action Row */}
            <div className="grid grid-cols-1 sm:grid-cols-4 lg:flex lg:items-center gap-3">
                <button
                    onClick={onAddCategory}
                    className="w-full lg:w-auto flex items-center justify-center gap-2 px-4 py-3.5 bg-surface-lighter border border-border-subtle rounded-xl text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer"
                >
                    <PlusSquare className="w-5 h-5" />
                    <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap">New Category</span>
                </button>

                <button
                    onClick={onManageCompanies}
                    className="w-full lg:w-auto flex items-center justify-center gap-2 px-4 py-3.5 bg-surface-lighter border border-border-subtle rounded-xl text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer"
                >
                    <Building2 className="w-5 h-5" />
                    <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap">Companies</span>
                </button>

                {onOpenMoreActions ? (
                    <button
                        onClick={onOpenMoreActions}
                        className="w-full lg:w-auto flex items-center justify-center gap-2 px-4 py-3.5 bg-surface-lighter border border-primary/30 rounded-xl text-primary hover:bg-primary/10 hover:border-primary transition-all cursor-pointer shadow-sm hover:shadow-md"
                    >
                        <MoreHorizontal className="w-5 h-5" />
                        <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap">More</span>
                    </button>
                ) : onImportData && (
                    <button
                        onClick={onImportData}
                        className="w-full lg:w-auto flex items-center justify-center gap-2 px-4 py-3.5 bg-surface-lighter border border-primary/30 rounded-xl text-primary hover:bg-primary/10 hover:border-primary transition-all cursor-pointer"
                    >
                        <Upload className="w-5 h-5" />
                        <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap">Import Items</span>
                    </button>
                )}

                <button
                    onClick={onAddNew}
                    className="w-full lg:flex-1 flex items-center justify-center gap-2 px-4 py-3.5 bg-primary text-black rounded-xl shadow-lg shadow-primary/10 hover:bg-white active:scale-95 transition-all cursor-pointer"
                >
                    <PlusCircle className="w-5 h-5" />
                    <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap">Add Menu Item</span>
                </button>
            </div>
        </div>
    );
}

function FilterButton({ label, active, onClick, icon, onEdit, onDelete, isSynced }: any) {
    return (
        <div className={`shrink-0 flex items-center rounded-xl border transition-all duration-300 group/pill ${active
            ? 'bg-primary text-black border-primary shadow-[0_4px_12px_rgba(212,175,55,0.25)]'
            : 'bg-surface-lighter text-text-muted border-border-subtle hover:border-primary/50 hover:bg-surface-light'
            }`}>
            <button
                onClick={onClick}
                className="flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 outline-none cursor-pointer"
            >
                {icon}
                <span className={`text-[10px] sm:text-xs font-black uppercase tracking-widest whitespace-nowrap ${active ? 'text-black' : 'group-hover/pill:text-text-main'}`}>
                    {label}
                </span>
                {isSynced !== undefined && (
                    <span className={isSynced ? 'text-green-500 flex items-center' : 'text-red-500 animate-pulse flex items-center'}>
                        <Server size={10} className={active ? 'text-black' : ''} />
                    </span>
                )}
            </button>

            {onEdit && onDelete && (
                <div className={`flex items-center gap-1 overflow-hidden transition-all duration-200 ${active
                    ? 'max-w-[80px] opacity-100 pr-2 ml-0 border-l border-black/10'
                    : 'max-w-0 opacity-0 group-hover/pill:max-w-[80px] group-hover/pill:opacity-100 group-hover/pill:ml-1 group-hover/pill:pr-2 group-hover/pill:border-l group-hover/pill:border-border-subtle'
                    }`}>
                    <button
                        onClick={(e) => { e.stopPropagation(); onEdit(); }}
                        className={`p-1 transition-colors cursor-pointer ${active ? 'text-black/60 hover:text-black' : 'text-text-muted hover:text-primary'}`}
                    >
                        <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                        onClick={(e) => { e.stopPropagation(); onDelete(); }}
                        className={`p-1 transition-colors cursor-pointer ${active ? 'text-black/60 hover:text-black' : 'text-text-muted hover:text-red-500'}`}
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            )}
        </div>
    );
}
