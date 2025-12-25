
interface MenuFiltersProps {
    categories: any[];
    selectedCategory: string;
    onCategoryChange: (category: string) => void;
    onAddNew: () => void;
    onAddCategory: () => void;
    onEditCategory: (cat: any) => void;
    onDeleteCategory: (cat: any) => void;
}

export default function MenuFilters({
    categories,
    selectedCategory,
    onCategoryChange,
    onAddNew,
    onAddCategory,
    onEditCategory,
    onDeleteCategory
}: MenuFiltersProps) {
    return (
        <div className="w-full space-y-4 px-2 sm:px-0 overflow-hidden">
            {/* 1. Category Scroll Power House */}
            <div className="grid grid-cols-[minmax(0,1fr)] w-full bg-surface/60 backdrop-blur-md rounded-2xl border border-white/5 p-1.5 shadow-2xl overflow-hidden">
                <div
                    className="w-full overflow-x-auto custom-scrollbar scroll-smooth touch-pan-x pb-2"
                    style={{ WebkitOverflowScrolling: 'touch' }}
                >
                    <div className="flex flex-nowrap items-center gap-2 min-w-max px-1 pt-1">
                        <FilterButton
                            label="All"
                            active={selectedCategory === 'all'}
                            onClick={() => onCategoryChange('all')}
                            icon="grid_view"
                        />

                        <div className="h-6 w-px bg-white/10 mx-1 shrink-0" />

                        {categories.map((cat) => (
                            <FilterButton
                                key={cat.id}
                                label={cat.label}
                                active={selectedCategory === cat.id}
                                onClick={() => onCategoryChange(cat.id)}
                                onEdit={() => onEditCategory(cat)}
                                onDelete={() => onDeleteCategory(cat)}
                            />
                        ))}
                    </div>
                </div>
            </div>

            {/* 2. Management Action Row */}
            <div className="grid grid-cols-2 lg:flex lg:items-center gap-3">
                <button
                    onClick={onAddCategory}
                    className="flex-1 lg:flex-none flex items-center justify-center gap-2 px-4 py-3.5 bg-white/5 border border-white/10 rounded-xl text-gray-500 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                >
                    <span className="material-symbols-outlined text-lg">add_box</span>
                    <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap">New Category</span>
                </button>

                <button
                    onClick={onAddNew}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-3.5 bg-primary text-black rounded-xl shadow-lg shadow-primary/10 hover:bg-white active:scale-95 transition-all cursor-pointer"
                >
                    <span className="material-symbols-outlined text-xl font-bold">add_circle</span>
                    <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap">Add Menu Item</span>
                </button>
            </div>
        </div>
    );
}

function FilterButton({ label, active, onClick, icon, onEdit, onDelete }: any) {
    return (
        <div className={`shrink-0 flex items-center rounded-xl border transition-all duration-300 group/pill ${active
            ? 'bg-primary text-black border-primary shadow-[0_4px_12px_rgba(212,175,55,0.25)]'
            : 'bg-white/5 text-gray-400 border-white/5 hover:border-white/10 hover:bg-white/10'
            }`}>
            <button
                onClick={onClick}
                className="flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-2.5 outline-none cursor-pointer"
            >
                {icon && <span className="material-symbols-outlined text-lg">{icon}</span>}
                <span className={`text-[10px] sm:text-xs font-black uppercase tracking-widest whitespace-nowrap ${active ? 'text-black' : 'group-hover/pill:text-white'}`}>
                    {label}
                </span>
            </button>

            {onEdit && onDelete && (
                <div className={`flex items-center gap-1 overflow-hidden transition-all duration-200 ${active
                    ? 'max-w-[80px] opacity-100 pr-2 ml-0 border-l border-black/10'
                    : 'max-w-0 opacity-0 group-hover/pill:max-w-[80px] group-hover/pill:opacity-100 group-hover/pill:ml-1 group-hover/pill:pr-2 group-hover/pill:border-l group-hover/pill:border-white/10'
                    }`}>
                    <button
                        onClick={(e) => { e.stopPropagation(); onEdit(); }}
                        className={`p-1 transition-colors cursor-pointer ${active ? 'text-black/60 hover:text-black' : 'text-gray-500 hover:text-primary'}`}
                    >
                        <span className="material-symbols-outlined text-[16px] font-black">edit</span>
                    </button>
                    <button
                        onClick={(e) => { e.stopPropagation(); onDelete(); }}
                        className={`p-1 transition-colors cursor-pointer ${active ? 'text-black/60 hover:text-black' : 'text-gray-500 hover:text-red-500'}`}
                    >
                        <span className="material-symbols-outlined text-[16px] font-black">delete</span>
                    </button>
                </div>
            )}
        </div>
    );
}
