

interface MenuItemCardProps {
    item: any;
    categoryLabel: string;
    onDelete: (id: string) => void;
    onEdit: (item: any) => void;
    onToggle: (id: string, isAvailable: boolean) => void;
}

export default function MenuItemCard({ item, categoryLabel, onDelete, onEdit, onToggle }: MenuItemCardProps) {
    const { title, price, description, imageUrl, isAvailable } = item;

    return (
        <div className={`group relative bg-surface rounded-[2rem] border border-white/5 overflow-hidden transition-all duration-300 hover:border-primary/20 hover:shadow-[0_20px_40px_rgba(0,0,0,0.4)] flex flex-col ${!isAvailable ? 'opacity-70 hover:opacity-100' : ''}`}>
            {/* Top Bar Badges */}
            <div className="absolute top-3 left-3 right-3 z-10 flex justify-between items-center pointer-events-none">
                <span className={`px-2 py-0.5 rounded-lg backdrop-blur-md border border-white/10 text-[8px] md:text-[9px] font-black text-white uppercase tracking-widest pointer-events-auto ${!isAvailable ? 'bg-black/60' : 'bg-primary/80 text-black'}`}>
                    {categoryLabel}
                </span>
                <button
                    onClick={() => onDelete(item.id)}
                    className="size-7 md:size-8 rounded-xl bg-black/40 backdrop-blur-md border border-white/10 text-gray-500 hover:text-red-500 hover:bg-black/80 flex items-center justify-center transition-all cursor-pointer opacity-100 md:opacity-0 md:group-hover:opacity-100 transform md:translate-y-2 md:group-hover:translate-y-0 pointer-events-auto"
                >
                    <span className="material-symbols-outlined text-sm md:text-base">delete</span>
                </button>
            </div>

            {/* Image section */}
            <div className="relative h-32 sm:h-44 md:h-52 w-full overflow-hidden shrink-0">
                <div
                    className="w-full h-full bg-cover bg-center transition-transform duration-1000 md:group-hover:scale-110"
                    style={{ backgroundImage: `url("${imageUrl || 'https://placehold.co/600x400/121212/D4AF37?text=No+Image'}")` }}
                ></div>
                <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent"></div>
                {!isAvailable && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
                        <span className="px-4 py-1 bg-black/80 border border-white/10 text-white text-[9px] md:text-[10px] font-black rounded-full uppercase tracking-[0.2em] shadow-2xl">Unavailable</span>
                    </div>
                )}
            </div>

            {/* Content section */}
            <div className="px-3.5 py-3.5 md:p-6 flex flex-col flex-1 -mt-6 md:-mt-10 relative z-20 min-w-0">
                <div className="flex justify-between items-start gap-2 mb-1.5 md:mb-3">
                    <h3 className="text-xs sm:text-base md:text-lg lg:text-xl font-black text-white leading-tight tracking-tight line-clamp-2 min-w-0">{title}</h3>
                    <div className="flex flex-col items-end shrink-0">
                        <span className="text-[7px] md:text-[9px] text-gray-500 font-bold uppercase tracking-tight leading-none mb-0.5">
                            {item.variants && item.variants.length > 0 ? 'Sizes' : 'Price'}
                        </span>
                        <span className="text-xs md:text-lg lg:text-xl font-black text-primary leading-none whitespace-nowrap">
                            {item.variants && item.variants.length > 0
                                ? `${item.variants.length} Options`
                                : `Rs. ${price}`
                            }
                        </span>
                    </div>
                </div>

                <p className="text-gray-500 text-[9px] md:text-sm line-clamp-2 md:line-clamp-3 mb-4 md:mb-6 font-medium leading-relaxed">
                    {description}
                </p>

                {/* Footer and Toggle */}
                <div className="mt-auto flex items-center justify-between gap-3 pt-3 md:pt-4 border-t border-white/5">
                    <label className="flex items-center gap-2 cursor-pointer group/toggle">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={isAvailable}
                            onChange={() => onToggle(item.id, isAvailable)}
                        />
                        <div className="relative w-8 h-4 bg-white/5 rounded-full peer peer-checked:bg-primary/20 transition-all border border-white/10 peer-checked:border-primary/30 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:size-2.5 after:bg-gray-600 after:rounded-full after:transition-all peer-checked:after:translate-x-4 peer-checked:after:bg-primary"></div>
                        <span className={`text-[8px] md:text-[9px] font-black uppercase tracking-widest ${isAvailable ? 'text-primary' : 'text-gray-500'}`}>
                            {isAvailable ? 'Live' : 'Off'}
                        </span>
                    </label>

                    <button
                        onClick={() => onEdit(item)}
                        className="flex items-center gap-1.5 px-3 py-1.5 md:px-4 md:py-2 rounded-xl bg-white/5 border border-white/10 text-white active:bg-white/10 hover:border-primary/50 transition-all text-[8px] md:text-[9px] font-black uppercase tracking-widest cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[14px] md:text-base">edit</span>
                        Edit
                    </button>
                </div>
            </div>
        </div>
    );
}
