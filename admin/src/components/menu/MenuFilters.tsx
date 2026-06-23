
import { LayoutGrid, PlusSquare, PlusCircle, Edit2, Trash2, Server, Building2 } from 'lucide-react';

interface MenuFiltersProps {
    categories: any[];
    selectedCategory: string;
    onCategoryChange: (category: string) => void;
    onAddNew: () => void;
    onAddCategory: () => void;
    onManageCompanies?: () => void;
    onEditCategory: (cat: any) => void;
    onDeleteCategory: (cat: any) => void;
}

export default function MenuFilters({
    categories,
    selectedCategory,
    onCategoryChange,
    onAddNew,
    onAddCategory,
    onManageCompanies,
    onEditCategory,
    onDeleteCategory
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

            {/* 2. Management Action Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex lg:items-center gap-3">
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
