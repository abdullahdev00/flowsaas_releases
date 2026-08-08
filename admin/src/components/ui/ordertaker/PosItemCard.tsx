import { useState, memo } from 'react';
import type { FC } from 'react';
import { Check, Plus, PenLine, X } from 'lucide-react';
import type { MenuItem } from '../../ordertaker/types';

interface PosItemCardProps {
    item: MenuItem;
    addToCart: (item: MenuItem) => void;
    viewMode: 'grid' | 'list';
    cardDesign?: 'classic' | 'modern' | 'compact' | 'text';
    selectedPartner?: any | null;
}

const isUrdu = (text: string) => {
    const urduPattern = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
    return urduPattern.test(text);
};

const PosItemCard: FC<PosItemCardProps> = memo(({ item, addToCart, viewMode, cardDesign = 'classic', selectedPartner }) => {
    const isUrduTitle = isUrdu(item.title);
    const displayUrduTitle = item.titleUrdu || item.nameUrdu || '';
    const [isAdded, setIsAdded] = useState(false);
    
    const basePrice = (() => {
        if (selectedPartner && item.platformPrices && item.platformPrices[selectedPartner.name]) {
            return Number(item.platformPrices[selectedPartner.name]);
        }
        return item.price;
    })();

    const displayPrice = (() => {
        if (item.discountValue && item.discountValue > 0) {
            if (item.discountType === 'percentage') {
                return basePrice - (basePrice * (item.discountValue / 100));
            } else if (item.discountType === 'fixed') {
                return Math.max(0, basePrice - item.discountValue);
            }
        }
        return basePrice;
    })();

    const hasDiscount = item.discountValue && item.discountValue > 0;

    const handleClick = () => {
        if (item.isAvailable === false) return;
        addToCart(item);
        setIsAdded(true);
        setTimeout(() => setIsAdded(false), 1000);
    };

    // Compute inventory warnings for POS visibility
    const getAlertFlags = () => {
        let isLowStock = false;
        let isExpired = false;
        let isNearExpiry = false;

        const checkConfig = (config: any) => {
            if (!config || (config.mode !== 'stock' && config.mode !== 'ready')) return;
            const currentStock = config.currentStock ?? 0;
            const lowStockThreshold = config.lowStockThreshold ?? 5;
            if (currentStock <= lowStockThreshold) isLowStock = true;

            if (config.expiryDate) {
                const expiry = new Date(config.expiryDate);
                expiry.setHours(0,0,0,0);
                const today = new Date();
                today.setHours(0,0,0,0);
                if (expiry < today) {
                    isExpired = true;
                } else {
                    const diffTime = expiry.getTime() - today.getTime();
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                    const nearExpiryDaysThreshold = config.nearExpiryDaysThreshold ?? 7;
                    if (diffDays >= 0 && diffDays <= nearExpiryDaysThreshold) isNearExpiry = true;
                }
            }
        };

        checkConfig((item as any).inventoryConfig);
        if ((item as any).variants && Array.isArray((item as any).variants)) {
            (item as any).variants.forEach((v: any) => checkConfig(v.inventoryConfig));
        }

        return { isLowStock, isExpired, isNearExpiry };
    };

    const alertFlags = getAlertFlags();
    const hasWarning = alertFlags.isLowStock || alertFlags.isExpired || alertFlags.isNearExpiry;
    const warningColor = alertFlags.isExpired ? 'bg-red-500' : alertFlags.isNearExpiry ? 'bg-yellow-500' : 'bg-amber-500';
    const warningLabel = alertFlags.isExpired ? 'Expired' : alertFlags.isNearExpiry ? 'Expiring' : 'Low';

    if (viewMode === 'list') {
        return (
            <button
                onClick={handleClick}
                disabled={item.isAvailable === false}
                className={`pos-item-card group w-full bg-surface-light rounded-xl border border-border-subtle p-2 flex items-center gap-3 transition-all cursor-pointer focus:ring-2 focus:ring-primary focus:outline-none ${item.isAvailable === false ? 'opacity-40 grayscale pointer-events-none' : 'hover:border-primary/50 hover:bg-surface-lighter'}`}
            >
                <div className="size-12 rounded-lg overflow-hidden border border-border-subtle shrink-0 relative flex items-center justify-center bg-surface-lighter">
                    {item.imageUrl ? (
                        <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                        />
                    ) : (
                        <span className="text-[10px] text-text-muted font-black uppercase">No Img</span>
                    )}
                    {item.isAvailable === false && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                            <span className="text-[6px] font-black text-white uppercase rotate-12">Sold Out</span>
                        </div>
                    )}
                </div>
                <div className={`flex-1 min-w-0 ${isUrduTitle ? 'text-right' : 'text-left'}`} dir={isUrduTitle ? 'rtl' : 'ltr'}>
                    <h4 className={`text-text-main font-black line-clamp-2 uppercase tracking-normal ${isUrduTitle ? 'text-sm lg:text-lg leading-relaxed' : 'text-[10px] lg:text-[13px] leading-tight'}`}>
                        {item.title}
                    </h4>
                    <p className="text-text-main/80 font-black text-[9px] lg:text-[11px] uppercase italic flex items-center gap-1.5 flex-wrap">
                        {item.isCustomizable ? 'Customizable' : (item.variants && item.variants.length > 0 ? 'Options' : (
                            <>
                                {hasDiscount && (
                                    <span className="line-through text-text-muted/50 font-normal">{basePrice.toFixed(0)}</span>
                                )}
                                <span className={hasDiscount ? 'text-primary font-bold' : ''}>{displayPrice.toFixed(0)}</span>
                                {hasDiscount && (
                                    <span className="text-[7.5px] bg-red-500/10 text-red-500 px-1 py-0.2 rounded font-black uppercase">
                                        {item.discountType === 'percentage' ? `-${item.discountValue}%` : `-${item.discountValue} Off`}
                                    </span>
                                )}
                            </>
                        ))}
                    </p>
                </div>
                <div className={`size-8 rounded-lg flex items-center justify-center transition-all ${isAdded
                    ? 'bg-green-500/10 border border-green-500/20 text-green-500'
                    : item.isAvailable === false ? 'bg-red-500/10 border border-red-500/20 text-red-500' : 'bg-primary/10 border border-primary/20 text-primary group-hover:bg-primary group-hover:text-black'
                    }`}>
                    {isAdded ? (
                        <Check className="w-5 h-5" />
                    ) : item.isAvailable === false ? (
                        <X className="w-4 h-4" />
                    ) : (item.variants && item.variants.length > 0 || item.isCustomizable ? (
                        <PenLine className="w-5 h-5" />
                    ) : (
                        <Plus className="w-5 h-5" />
                    ))}
                </div>
            </button>
        );
    }

    return (
        <button
            onClick={handleClick}
            disabled={item.isAvailable === false}
            className={`pos-item-card group relative bg-surface-light rounded-lg lg:rounded-2xl border border-border-subtle overflow-hidden transition-all text-left w-full cursor-pointer flex flex-col focus:ring-4 focus:ring-primary focus:outline-none ${cardDesign === 'compact' || cardDesign === 'text' ? 'h-auto min-h-[50px] lg:min-h-[64px]' : 'aspect-[4/3.3]'} ${item.isAvailable === false ? 'opacity-40 grayscale pointer-events-none' : 'hover:border-primary/50 hover:shadow-xl hover:shadow-primary/5'}`}
        >
            {cardDesign === 'compact' ? (
                <div className="flex items-center gap-2 p-1.5 h-full w-full">
                    <div className="size-10 lg:size-12 rounded-lg overflow-hidden border border-border-subtle shrink-0 relative flex items-center justify-center bg-surface-lighter">
                        {item.imageUrl ? (
                            <img
                                src={item.imageUrl}
                                alt={item.title}
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                            />
                        ) : (
                            <span className="text-[8px] text-text-muted font-black uppercase">No Img</span>
                        )}
                    </div>
                    <div className={`flex-1 min-w-0 ${isUrduTitle ? 'text-right' : 'text-left'} pr-7`} dir={isUrduTitle ? 'rtl' : 'ltr'}>
                        <h4 className={`text-text-main font-black line-clamp-1 uppercase tracking-tight ${isUrduTitle ? 'text-xs lg:text-sm' : 'text-[9px] lg:text-[11px] leading-tight'}`}>
                            {item.title}
                        </h4>
                        <p className="text-text-main/80 font-black text-[8px] lg:text-[10px] flex items-center gap-1.5 flex-wrap">
                            {item.isCustomizable ? (
                                <span className="text-[7px] lg:text-[8px] text-primary uppercase tracking-widest italic">Customizable</span>
                            ) : item.variants && item.variants.length > 0 ? (
                                <span className="text-[7px] lg:text-[8px] text-text-muted uppercase tracking-widest italic">Options</span>
                            ) : (
                                <>
                                    {hasDiscount && (
                                        <span className="line-through text-text-muted/50 font-normal">{basePrice.toFixed(0)}</span>
                                    )}
                                    <span className={hasDiscount ? 'text-primary font-bold' : ''}>{displayPrice.toFixed(0)}</span>
                                </>
                            )}
                        </p>
                    </div>
                </div>
            ) : cardDesign === 'text' ? (
                <div className="flex flex-col justify-center px-2 py-1.5 h-full w-full">
                    <div className={`w-full ${isUrduTitle ? 'text-right' : 'text-left'}`} dir={isUrduTitle ? 'rtl' : 'ltr'}>
                        <h4 className={`text-text-main font-black line-clamp-2 uppercase tracking-tight ${isUrduTitle ? 'text-xs lg:text-sm leading-relaxed' : 'text-[9px] lg:text-[11px] leading-tight'}`}>
                            {item.title}
                        </h4>
                        <p className="text-text-main/80 font-black text-[8.5px] lg:text-[10px] mt-0.5 flex items-center gap-1.5 flex-wrap">
                            {item.isCustomizable ? (
                                <span className="text-[7.5px] lg:text-[9px] text-primary uppercase tracking-widest italic">Customizable</span>
                            ) : item.variants && item.variants.length > 0 ? (
                                <span className="text-[7.5px] lg:text-[9px] text-text-muted uppercase tracking-widest italic">Options</span>
                            ) : (
                                <>
                                    {hasDiscount && (
                                        <span className="line-through text-text-muted/50 font-normal">{basePrice.toFixed(0)}</span>
                                    )}
                                    <span className={hasDiscount ? 'text-primary font-bold' : ''}>{displayPrice.toFixed(0)}</span>
                                </>
                            )}
                        </p>
                    </div>
                </div>
            ) : cardDesign === 'classic' ? (
                <>
                    <div className="relative flex-1 h-full overflow-hidden flex items-center justify-center bg-surface-lighter">
                        {item.imageUrl ? (
                            <img
                                src={item.imageUrl}
                                alt={item.title}
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                            />
                        ) : (
                            <span className="text-[10px] lg:text-xs text-text-muted font-black uppercase">No Image</span>
                        )}
                        <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-1.5 lg:p-2.5 pt-6 lg:pt-10 ${isUrduTitle ? 'text-right' : 'text-left'}`} dir={isUrduTitle ? 'rtl' : 'ltr'}>
                            <div className="min-w-0 flex-1">
                                <p className={`text-white font-black line-clamp-2 uppercase tracking-tight mb-0.5 ${isUrduTitle ? 'text-xs lg:text-lg leading-relaxed font-urdu' : 'text-[9px] lg:text-[11px] leading-tight'}`}>
                                    {item.title}
                                </p>
                                <p className="text-white/80 font-black text-[8px] lg:text-[10px] leading-none uppercase flex items-center gap-1.5 flex-wrap">
                                    {item.isCustomizable ? (
                                        <span className="opacity-100 italic">customizable</span>
                                    ) : item.variants && item.variants.length > 0 ? (
                                        <span className="opacity-80 italic">options</span>
                                    ) : (
                                        <>
                                            {hasDiscount && (
                                                <span className="line-through opacity-60 font-normal">{basePrice.toFixed(0)}</span>
                                            )}
                                            <span className={hasDiscount ? 'text-primary font-bold' : ''}>{displayPrice.toFixed(0)}</span>
                                        </>
                                    )}
                                </p>
                            </div>
                        </div>
                    </div>
                </>
            ) : (
                <>
                    <div className="h-[52%] overflow-hidden relative shrink-0 flex items-center justify-center bg-surface-lighter">
                        {item.imageUrl ? (
                            <img
                                src={item.imageUrl}
                                alt={item.title}
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                            />
                        ) : (
                            <span className="text-xs lg:text-sm text-text-muted font-black uppercase">No Image</span>
                        )}
                    </div>
                    <div className={`h-[48%] px-2 lg:px-3 py-1.5 lg:py-2 bg-surface-lighter flex flex-col justify-start gap-0 lg:gap-0.5 min-w-0 border-t border-border-subtle/30 ${isUrduTitle ? 'text-right' : 'text-left'}`} dir={isUrduTitle ? 'rtl' : 'ltr'}>
                        <h4 className={`text-text-main font-black uppercase tracking-tight line-clamp-2 ${isUrduTitle ? 'text-xs sm:text-sm lg:text-[17px] leading-relaxed' : 'text-[9px] sm:text-[10px] lg:text-[12px] leading-tight'}`}>
                            {item.title}
                        </h4>
                        {displayUrduTitle && !isUrduTitle && (
                            <p className="text-primary text-[9px] lg:text-[11px] font-bold font-serif leading-tight" dir="rtl">{displayUrduTitle}</p>
                        )}
                        <div className="mt-auto">
                            <p className="text-text-main font-black text-[9px] sm:text-[11px] lg:text-base leading-none flex items-center gap-1.5 flex-wrap">
                                {item.isAvailable === false ? (
                                    <span className="text-red-500 text-[8px] lg:text-xs">OUT OF STOCK</span>
                                ) : item.isCustomizable ? (
                                    <span className="text-[7.5px] sm:text-[9px] lg:text-[10px] text-primary uppercase tracking-widest font-black italic">Customizable</span>
                                ) : item.variants && item.variants.length > 0 ? (
                                    <span className="text-[7.5px] sm:text-[9px] lg:text-[10px] text-text-muted uppercase tracking-widest font-black italic">Options</span>
                                ) : (
                                    <>
                                        {hasDiscount && (
                                            <span className="line-through text-[8px] sm:text-[9.5px] lg:text-xs text-text-muted/50 font-normal">{basePrice.toFixed(0)}</span>
                                        )}
                                        <span className={hasDiscount ? 'text-primary font-bold' : ''}>{displayPrice.toFixed(0)}</span>
                                        {hasDiscount && (
                                            <span className="text-[7.5px] bg-red-500/10 text-red-500 px-1 py-0.2 rounded font-black uppercase">
                                                {item.discountType === 'percentage' ? `-${item.discountValue}%` : `-${item.discountValue} Off`}
                                            </span>
                                        )}
                                    </>
                                )}
                            </p>
                        </div>
                    </div>
                </>
            )}

            {item.isAvailable === false && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center p-2 z-20">
                    <div className="bg-red-500 text-white text-[8px] lg:text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest -rotate-12 border-2 border-white/20 shadow-2xl">
                        Out of Stock
                    </div>
                </div>
            )}

            {hasWarning && item.isAvailable !== false && (
                <div className="absolute bottom-1 left-1 lg:bottom-1.5 lg:left-1.5 z-20">
                    <span className={`px-1.5 py-0.5 rounded text-[6px] lg:text-[7px] font-black uppercase tracking-widest text-white shadow-lg ${warningColor}`}>
                        ⚠ {warningLabel}
                    </span>
                </div>
            )}

            {/* Action Icon Overlay */}
            <div className={`absolute top-1 right-1 ${cardDesign === 'compact' ? 'size-5' : 'lg:top-2 lg:right-2 size-5 lg:size-9'} rounded-md lg:rounded-xl backdrop-blur-md border flex items-center justify-center transition-all z-10 ${isAdded
                ? 'bg-green-500 border-green-400 text-white shadow-lg shadow-green-500/20'
                : 'bg-black/40 border-white/10 text-primary lg:opacity-0 group-hover:opacity-100 shadow-xl'
                }`}>
                {isAdded ? (
                    <Check className={`${cardDesign === 'compact' ? 'w-3 h-3' : 'w-3 h-3 lg:w-5 lg:h-5'} stroke-[3]`} />
                ) : (item.variants && item.variants.length > 0 || item.isCustomizable ? (
                    <PenLine className={`${cardDesign === 'compact' ? 'w-3 h-3' : 'w-3 h-3 lg:w-5 lg:h-5'} stroke-[3]`} />
                ) : (
                    <Plus className={`${cardDesign === 'compact' ? 'w-3 h-3' : 'w-3 h-3 lg:w-5 lg:h-5'} stroke-[3]`} />
                ))}
            </div>
        </button>
    );
});

export default PosItemCard;
