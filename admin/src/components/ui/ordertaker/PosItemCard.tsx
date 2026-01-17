import { useState } from 'react';
import type { FC } from 'react';
import { Check, Plus, PenLine } from 'lucide-react';
import type { MenuItem } from '../../ordertaker/types';

interface PosItemCardProps {
    item: MenuItem;
    addToCart: (item: MenuItem) => void;
    viewMode: 'grid' | 'list';
}

const PosItemCard: FC<PosItemCardProps> = ({ item, addToCart, viewMode }) => {
    const [isAdded, setIsAdded] = useState(false);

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
                <div className="flex-1 min-w-0 text-left">
                    <h4 className="text-text-main font-black text-[10px] lg:text-sm truncate uppercase tracking-tight">
                        {item.title}
                    </h4>
                    <p className="text-primary font-black text-[9px] lg:text-xs">
                        {item.variants && item.variants.length > 0 ? 'Options Available' : `Rs. ${item.price.toFixed(0)}`}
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
            className="group relative bg-surface-light rounded-lg lg:rounded-2xl border border-border-subtle overflow-hidden transition-all hover:border-primary/50 text-left hover:shadow-xl hover:shadow-primary/5 h-fit w-full cursor-pointer"
        >
            <div className="aspect-[4/3] overflow-hidden relative">
                <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black to-transparent p-1.5 lg:p-3 pt-4 lg:pt-8">
                    <div className="min-w-0 flex-1">
                        <p className="text-white font-black text-[8px] lg:text-xs truncate uppercase tracking-tight leading-tight">
                            {item.title}
                        </p>
                        <p className="text-primary font-black text-[7.5px] lg:text-[10px]">
                            {item.variants && item.variants.length > 0 ? 'Options Available' : `Rs. ${item.price.toFixed(0)}`}
                        </p>
                    </div>
                </div>
                <div className={`absolute top-1 right-1 size-4 lg:size-7 rounded-md backdrop-blur-md border flex items-center justify-center transition-all ${isAdded
                    ? 'bg-green-500/80 border-green-500/20 text-white'
                    : 'bg-black/60 border-white/10 text-primary lg:opacity-0 group-hover:opacity-100'
                    }`}>
                    {isAdded ? (
                        <Check className="w-2.5 h-2.5 lg:w-4 lg:h-4 stroke-[3]" />
                    ) : (item.variants && item.variants.length > 0 ? (
                        <PenLine className="w-2.5 h-2.5 lg:w-4 lg:h-4 stroke-[3]" />
                    ) : (
                        <Plus className="w-2.5 h-2.5 lg:w-4 lg:h-4 stroke-[3]" />
                    ))}
                </div>
            </div>
        </button>
    );
};

export default PosItemCard;
