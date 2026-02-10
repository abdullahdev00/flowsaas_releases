import { useState } from 'react';
import type { FC } from 'react';
import { Check, Plus, PenLine } from 'lucide-react';
import type { MenuItem } from '../../ordertaker/types';

interface PosItemCardProps {
    item: MenuItem;
    addToCart: (item: MenuItem) => void;
    viewMode: 'grid' | 'list';
    cardDesign?: 'classic' | 'modern';
}

const PosItemCard: FC<PosItemCardProps> = ({ item, addToCart, viewMode, cardDesign = 'classic' }) => {
    const [isAdded, setIsAdded] = useState(false);

    const isUrdu = (text: string) => {
        const urduPattern = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
        return urduPattern.test(text);
    };

    const isUrduTitle = isUrdu(item.title);

    const handleClick = () => {
        addToCart(item);
        setIsAdded(true);
        setTimeout(() => setIsAdded(false), 1000);
    };

    if (viewMode === 'list') {
        return (
            <button
                onClick={handleClick}
                className="group w-full bg-surface-light rounded-xl border border-border-subtle p-2 flex items-center gap-3 transition-all hover:border-primary/50 hover:bg-surface-lighter cursor-pointer"
            >
                <div className="size-12 rounded-lg overflow-hidden border border-border-subtle shrink-0">
                    <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                </div>
                <div className={`flex-1 min-w-0 ${isUrduTitle ? 'text-right' : 'text-left'}`} dir={isUrduTitle ? 'rtl' : 'ltr'}>
                    <h4 className={`text-text-main font-black line-clamp-2 uppercase tracking-normal ${isUrduTitle ? 'text-sm lg:text-lg leading-relaxed' : 'text-[10px] lg:text-[13px] leading-tight'}`}>
                        {item.title}
                    </h4>
                    <p className="text-text-main/80 font-black text-[9px] lg:text-[11px]">
                        {item.variants && item.variants.length > 0 ? 'Options' : `${item.price.toFixed(0)}`}
                    </p>
                </div>
                <div className={`size-8 rounded-lg flex items-center justify-center transition-all ${isAdded
                    ? 'bg-green-500/10 border border-green-500/20 text-green-500'
                    : 'bg-primary/10 border border-primary/20 text-primary group-hover:bg-primary group-hover:text-black'
                    }`}>
                    {isAdded ? (
                        <Check className="w-5 h-5" />
                    ) : (item.variants && item.variants.length > 0 ? (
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
            className={`group relative bg-surface-light rounded-lg lg:rounded-2xl border border-border-subtle overflow-hidden transition-all hover:border-primary/50 text-left hover:shadow-xl hover:shadow-primary/5 w-full cursor-pointer flex flex-col aspect-[4/3.8]`}
        >
            {cardDesign === 'classic' ? (
                <>
                    <div className="relative flex-1 h-full overflow-hidden">
                        <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                        />
                        <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-1.5 lg:p-4 pt-8 lg:pt-16 ${isUrduTitle ? 'text-right' : 'text-left'}`} dir={isUrduTitle ? 'rtl' : 'ltr'}>
                            <div className="min-w-0 flex-1">
                                <p className={`text-white font-black line-clamp-2 uppercase tracking-normal mb-0.5 ${isUrduTitle ? 'text-xs lg:text-lg leading-relaxed font-urdu' : 'text-[9px] lg:text-[12px] leading-tight'}`}>
                                    {item.title}
                                </p>
                                <p className="text-white/80 font-black text-[8px] lg:text-[10px]">
                                    {item.variants && item.variants.length > 0 ? (
                                        <span className="opacity-80 italic lowercase">options</span>
                                    ) : (
                                        `${item.price.toFixed(0)}`
                                    )}
                                </p>
                            </div>
                        </div>
                    </div>
                </>
            ) : (
                <>
                    <div className="h-[60%] overflow-hidden relative shrink-0">
                        <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                        />
                    </div>
                    <div className={`h-[40%] p-2 lg:p-3 bg-surface-lighter flex flex-col justify-start gap-0.5 lg:gap-1 min-w-0 border-t border-border-subtle/30 ${isUrduTitle ? 'text-right' : 'text-left'}`} dir={isUrduTitle ? 'rtl' : 'ltr'}>
                        <h4 className={`text-text-main font-black uppercase tracking-normal line-clamp-2 ${isUrduTitle ? 'text-xs sm:text-sm lg:text-[17px] leading-relaxed' : 'text-[9px] sm:text-[10px] lg:text-[13px] leading-[1.2]'}`}>
                            {item.title}
                        </h4>
                        <div>
                            <p className="text-text-main font-black text-[10px] sm:text-xs lg:text-base">
                                {item.variants && item.variants.length > 0 ? (
                                    <span className="text-[7.5px] sm:text-[9px] lg:text-[10px] text-text-muted uppercase tracking-widest font-black italic">Options</span>
                                ) : (
                                    `${item.price.toFixed(0)}`
                                )}
                            </p>
                        </div>
                    </div>
                </>
            )}

            {/* Action Icon Overlay */}
            <div className={`absolute top-1 right-1 lg:top-2 lg:right-2 size-5 lg:size-9 rounded-md lg:rounded-xl backdrop-blur-md border flex items-center justify-center transition-all z-10 ${isAdded
                ? 'bg-green-500 border-green-400 text-white shadow-lg shadow-green-500/20'
                : 'bg-black/40 border-white/10 text-primary lg:opacity-0 group-hover:opacity-100 shadow-xl'
                }`}>
                {isAdded ? (
                    <Check className="w-3 h-3 lg:w-5 lg:h-5 stroke-[3]" />
                ) : (item.variants && item.variants.length > 0 ? (
                    <PenLine className="w-3 h-3 lg:w-5 lg:h-5 stroke-[3]" />
                ) : (
                    <Plus className="w-3 h-3 lg:w-5 lg:h-5 stroke-[3]" />
                ))}
            </div>
        </button>
    );
};

export default PosItemCard;
