
interface DealCardProps {
    deal: any;
    onDelete: (id: string) => void;
    onEdit: (deal: any) => void;
    onToggle: (id: string, isActive: boolean) => void;
}

export default function DealCard({ deal, onDelete, onEdit, onToggle }: DealCardProps) {
    const { title, price, originalPrice, description, imageUrl, isActive, items } = deal;

    const discount = originalPrice > 0 ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
    const hasFreebies = items?.some((item: any) => item.isFree);

    return (
        <div className={`group relative bg-surface rounded-2xl border border-white/5 overflow-hidden hover:border-primary/30 transition-all duration-300 hover:shadow-2xl hover:shadow-black/50 flex flex-col ${!isActive ? 'opacity-75 hover:opacity-100' : ''}`}>
            {/* Top Badges */}
            <div className="absolute top-3 left-3 z-10 flex gap-2">
                <span className={`px-3 py-1 rounded-full backdrop-blur-md border border-white/10 text-[10px] font-bold text-white uppercase tracking-wider ${!isActive ? 'bg-neutral-800/80' : 'bg-black/60'}`}>
                    {items?.length || 0} Items
                </span>
                {discount > 0 && (
                    <span className="px-3 py-1 rounded-full bg-primary/90 text-black text-[10px] font-black uppercase tracking-wider">
                        {discount}% OFF
                    </span>
                )}
                {hasFreebies && (
                    <span className="px-3 py-1 rounded-full bg-green-500/90 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px]">redeem</span>
                        Gift
                    </span>
                )}
            </div>
            <div className="absolute top-3 right-3 z-10 flex gap-2">
                <button
                    onClick={() => onDelete(deal.id)}
                    className="size-8 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-gray-400 hover:text-red-500 hover:border-red-500/50 flex items-center justify-center transition-colors cursor-pointer"
                >
                    <span className="material-symbols-outlined text-sm">delete</span>
                </button>
            </div>

            {/* Image Section */}
            <div className={`h-48 w-full overflow-hidden relative ${!isActive ? 'grayscale group-hover:grayscale-0 transition-all duration-500' : ''}`}>
                <div
                    className="w-full h-full bg-cover bg-center transition-transform duration-700 group-hover:scale-110"
                    style={{ backgroundImage: `url("${imageUrl || 'https://placehold.co/600x400/121212/D4AF37?text=Deal+Image'}")` }}
                ></div>
                <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/20 to-transparent opacity-80"></div>
                {!isActive && (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <span className="px-4 py-1 bg-black/80 border border-white/10 text-white text-[10px] font-bold rounded-full uppercase tracking-widest">Inactive</span>
                    </div>
                )}
            </div>

            {/* Content Section */}
            <div className="p-5 flex-1 flex flex-col relative -mt-8">
                <div className="flex justify-between items-end mb-3">
                    <div className="flex-1">
                        <h3 className={`text-xl font-black leading-tight mb-1 ${!isActive ? 'text-gray-300 group-hover:text-white' : 'text-white'}`}>{title}</h3>
                        <div className="flex items-center gap-2">
                            <span className="text-xl font-black text-primary">{price.toFixed(2)}</span>
                            {originalPrice > price && (
                                <span className="text-sm text-gray-500 line-through font-bold">{originalPrice.toFixed(2)}</span>
                            )}
                        </div>
                    </div>
                </div>

                <p className={`text-sm leading-relaxed mb-6 flex-1 line-clamp-2 ${!isActive ? 'text-gray-600' : 'text-gray-500'}`}>{description}</p>

                {/* Card Actions */}
                <div className="flex items-center gap-3 pt-4 border-t border-white/5 mt-auto">
                    <label className="inline-flex items-center cursor-pointer">
                        <input
                            className="sr-only peer"
                            type="checkbox"
                            checked={isActive}
                            onChange={() => onToggle(deal.id, isActive)}
                        />
                        <div className="relative w-9 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-green-600"></div>
                        <span className="ms-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider">{isActive ? 'Active' : 'Hidden'}</span>
                    </label>
                    <div className="flex-1"></div>
                    <button
                        onClick={() => onEdit(deal)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 hover:border-primary/50 text-xs font-bold text-white transition-all cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-sm text-primary">edit</span>
                        Edit Deal
                    </button>
                </div>
            </div>
        </div>
    );
}
