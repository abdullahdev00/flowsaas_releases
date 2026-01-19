import { Trash2, Edit2, BarChart3 } from 'lucide-react';

interface MenuItemCardProps {
    item: any;
    categoryLabel: string;
    inventory?: Record<string, number>;
    onDelete: (id: string) => void;
    onEdit: (item: any) => void;
    onToggle: (id: string, isAvailable: boolean) => void;
    onViewStock: (item: any) => void; // New prop
}

export default function MenuItemCard({ item, categoryLabel, inventory, onDelete, onEdit, onToggle, onViewStock }: MenuItemCardProps) {
    const { title, price, description, imageUrl, isAvailable, inventoryConfig, variants } = item;

    const getStockDisplay = (config: any) => {
        if (!config || config.mode === 'none') {
            return { label: 'Unlimited', color: 'text-green-500', isLimited: false };
        }
        // Handle both legacy 'ready' and new 'stock' modes
        if (config.mode === 'stock' || config.mode === 'ready') {
            let qty = config.currentStock ?? 0;

            // If legacy ready mode and we have inventory data, prioritize the linked asset quantity
            if (config.mode === 'ready' && config.readyItemId && inventory && inventory[config.readyItemId] !== undefined) {
                qty = inventory[config.readyItemId];
            }

            return {
                label: `${qty} Units`,
                color: qty > 5 ? 'text-blue-500' : (qty > 0 ? 'text-orange-500' : 'text-red-500'),
                isLimited: true,
                qty
            };
        }
        if (config.mode === 'recipe') {
            return { label: 'Recipe Tracked', color: 'text-purple-500', isLimited: true };
        }
        return { label: 'Unlimited', color: 'text-green-500', isLimited: false };
    };

    const mainStock = getStockDisplay(inventoryConfig);

    return (
        <div className={`group relative bg-surface rounded-[2rem] border border-border-subtle overflow-hidden transition-all duration-300 hover:border-primary/20 shadow-sm hover:shadow-[0_20px_40px_-15px_rgba(0,0,0,0.1)] dark:hover:shadow-[0_20px_40px_rgba(0,0,0,0.4)] flex flex-col ${!isAvailable ? 'opacity-70 hover:opacity-100' : ''}`}>
            {/* Top Bar Badges */}
            <div className="absolute top-3 left-3 right-3 z-10 flex justify-between items-center pointer-events-none">
                <span className={`px-2 py-0.5 rounded-lg backdrop-blur-md border border-white/10 text-[8px] md:text-[9px] font-black text-white uppercase tracking-widest pointer-events-auto shadow-sm ${!isAvailable ? 'bg-black/60' : 'bg-primary/90 text-black'}`}>
                    {categoryLabel}
                </span>
                <button
                    onClick={() => onDelete(item.id)}
                    className="size-7 md:size-8 rounded-xl bg-surface-lighter/80 backdrop-blur-md border border-border-subtle text-text-muted hover:text-red-500 hover:bg-surface flex items-center justify-center transition-all cursor-pointer opacity-100 md:opacity-0 md:group-hover:opacity-100 transform md:translate-y-2 md:group-hover:translate-y-0 pointer-events-auto shadow-sm"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>

            {/* Image section */}
            <div className="relative h-32 sm:h-44 md:h-52 w-full overflow-hidden shrink-0">
                <div
                    className="w-full h-full bg-cover bg-center transition-transform duration-1000 md:group-hover:scale-110"
                    style={{ backgroundImage: `url("${imageUrl || 'https://placehold.co/600x400/121212/D4AF37?text=No+Image'}")` }}
                ></div>
                {/* Gradient fades into surface color (white in light, dark in dark) to blend with content area */}
                <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent opacity-90"></div>
                {!isAvailable && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
                        <span className="px-4 py-1 bg-black/80 border border-white/10 text-white text-[9px] md:text-[10px] font-black rounded-full uppercase tracking-[0.2em] shadow-2xl">Unavailable</span>
                    </div>
                )}
            </div>

            {/* Content section */}
            <div className="px-3.5 py-3.5 md:p-6 flex flex-col flex-1 -mt-6 md:-mt-10 relative z-20 min-w-0">
                <div className="flex justify-between items-start gap-2 mb-1 md:mb-2">
                    <h3 className="text-xs sm:text-base md:text-lg lg:text-xl font-black text-text-main drop-shadow-sm leading-tight tracking-tight line-clamp-1 min-w-0">{title}</h3>
                    <div className="flex flex-col items-end shrink-0">
                        <span className="text-[7px] md:text-[9px] text-text-muted font-bold uppercase tracking-tight leading-none mb-0.5">
                            {variants && variants.length > 0 ? 'Options' : 'Profit'}
                        </span>
                        {variants && variants.length > 0 ? (
                            <div className="flex flex-col items-end">
                                <span className="text-xs md:text-lg lg:text-xl font-black text-primary drop-shadow-sm leading-none whitespace-nowrap">
                                    {variants.length} Sizes
                                </span>
                                {variants.some((v: any) => v.price && v.costPrice) && (
                                    <span className="text-[7px] md:text-[10px] font-black text-green-500 mt-1">
                                        Max Rs. {Math.max(...variants.map((v: any) => (v.price || 0) - (v.costPrice || 0))).toFixed(0)} Prof.
                                    </span>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col items-end">
                                <span className="text-xs md:text-lg lg:text-xl font-black text-primary drop-shadow-sm leading-none whitespace-nowrap">
                                    Rs. {price}
                                </span>
                                {item.costPrice > 0 && (
                                    <span className={`text-[7px] md:text-[10px] font-black mt-1 ${(price - item.costPrice) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                        Rs. {(price - item.costPrice).toFixed(0)} Prof.
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Stock Indicators */}
                <div className="flex flex-wrap gap-1.5 mb-2 md:mb-4">
                    {(!variants || variants.length === 0) ? (
                        <div className={`flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-lighter border border-border-subtle text-[8px] font-black uppercase tracking-widest ${mainStock.color}`}>
                            <div className={`size-1 rounded-full animate-pulse ${mainStock.isLimited ? (mainStock.qty && mainStock.qty > 0 ? 'bg-orange-500' : 'bg-red-500') : 'bg-green-500'}`} />
                            {mainStock.label}
                        </div>
                    ) : (
                        variants.map((v: any) => {
                            const vStock = getStockDisplay(v.inventoryConfig);
                            return (
                                <div key={v.id} title={`${v.label} Stock`} className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-surface-lighter border border-border-subtle text-[7px] font-black uppercase tracking-tighter ${vStock.color}`}>
                                    <span className="text-text-muted opacity-60 mr-0.5">{v.label}:</span>
                                    {vStock.label}
                                </div>
                            );
                        })
                    )}
                </div>

                <p className="text-text-muted text-[9px] md:text-sm line-clamp-2 md:line-clamp-3 mb-4 md:mb-6 font-medium leading-relaxed mt-2 md:mt-4">
                    {description}
                </p>

                {/* Footer and Toggle */}
                <div className="mt-auto flex items-center justify-between gap-3 pt-3 md:pt-4 border-t border-border-subtle">
                    <label className="flex items-center gap-2 cursor-pointer group/toggle">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={isAvailable}
                            onChange={() => onToggle(item.id, isAvailable)}
                        />
                        <div className="relative w-8 h-4 bg-border-subtle rounded-full peer peer-checked:bg-primary/20 transition-all border border-border peer-checked:border-primary/30 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:size-2.5 after:bg-text-muted after:rounded-full after:transition-all peer-checked:after:translate-x-4 peer-checked:after:bg-primary"></div>
                        <span className={`text-[8px] md:text-[9px] font-black uppercase tracking-widest ${isAvailable ? 'text-primary' : 'text-text-muted'}`}>
                            {isAvailable ? 'Live' : 'Off'}
                        </span>
                    </label>

                    <div className="flex items-center gap-1.5 md:gap-2">
                        <button
                            onClick={() => onViewStock(item)}
                            title="View Detailed Stock Stats"
                            className="flex items-center justify-center size-8 md:size-10 rounded-xl bg-surface-lighter border border-border-subtle text-text-muted hover:text-primary active:bg-surface-light hover:border-primary/50 transition-all cursor-pointer"
                        >
                            <BarChart3 className="w-4 h-4 md:w-5 md:h-5" />
                        </button>
                        <button
                            onClick={() => onEdit(item)}
                            className="flex items-center gap-1.5 px-3 py-1.5 md:px-4 md:py-2 rounded-xl bg-surface-lighter border border-border-subtle text-text-muted hover:text-text-main active:bg-surface-light hover:border-primary/50 transition-all text-[8px] md:text-[9px] font-black uppercase tracking-widest cursor-pointer group-hover/btn:scale-105"
                        >
                            <Edit2 className="w-4 h-4 md:w-5 md:h-5" />
                            Edit
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
