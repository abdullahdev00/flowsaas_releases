import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useCartStore } from '../../../store/useCartStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import type { DealItem } from '../../../types/deals';
import OptimizedImage from '../../ui/OptimizedImage';
import { Gift, X, Ban, CheckCircle, Zap } from 'lucide-react';
import DealConfigurationModal from './DealConfigurationModal';

interface DealCardProps {
    deal: DealItem;
    variant?: 'list' | 'grid';
}

export default function DealCard({ deal, variant = 'list' }: DealCardProps) {
    const addItem = useCartStore(state => state.addItem);
    const tableNumber = useCartStore(state => state.tableNumber);
    const isCounterOrder = useCartStore(state => state.isCounterOrder);
    const { settings, isTableActive } = useSettingsStore();

    const [isAdded, setIsAdded] = useState(false);
    const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);

    const isStoreClosed = settings?.isOpen === false;
    const isDineInOff = settings?.orderMethods?.dineIn === false;
    const isCounterOff = settings?.orderMethods?.counter === false;
    const isInvalidMethod = isCounterOrder ? (isCounterOff) : (!!tableNumber && (!isTableActive || isDineInOff));
    const { title, description, price, originalPrice, imageUrl, items } = deal;

    const discount = originalPrice > 0 ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
    const hasGift = items?.some(item => item.isFree);
    const dealSlug = title.toLowerCase().replace(/\s+/g, '-');

    const hasDynamicItems = useMemo(() => {
        return items?.some(item => item.selectionType === 'category' || item.isFlavorDynamic);
    }, [items]);

    const handleAddToCart = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (isAdded || isStoreClosed || isInvalidMethod) return;

        if (hasDynamicItems) {
            setIsConfigModalOpen(true);
            return;
        }

        setIsAdded(true);
        // We add the deal as a single item with bundle info
        addItem({
            id: deal.id,
            title: deal.title,
            price: deal.price,
            imageUrl: deal.imageUrl,
            description: deal.description,
            category: 'deals', // Special category for deals in cart
            isAvailable: true,
            dealItems: deal.items
        } as any);

        setTimeout(() => {
            setIsAdded(false);
        }, 2000);
    };

    const handleConfigComplete = (selections: any[]) => {
        setIsConfigModalOpen(false);
        setIsAdded(true);

        const configuredItems = items.map((item, index) => {
            const selection = selections.find(s => s?.itemIndex === index);
            if (selection) {
                return {
                    ...item,
                    productId: selection.productId,
                    productTitle: selection.productTitle,
                    variantId: selection.variantId,
                    variantLabel: selection.variantLabel,
                    flavorId: selection.flavorId,
                    flavorLabel: selection.flavorLabel,
                    price: selection.price,
                    costPrice: selection.costPrice
                };
            }
            return item;
        });

        addItem({
            id: deal.id,
            title: deal.title,
            price: deal.price,
            imageUrl: deal.imageUrl,
            description: deal.description,
            category: 'deals',
            isAvailable: true,
            dealItems: configuredItems
        } as any);

        setTimeout(() => {
            setIsAdded(false);
        }, 2000);
    };

    return (
        <>
            <Link to={`/menu/${dealSlug}`} className={`group relative bg-surface border border-white/5 rounded-[2rem] overflow-hidden hover:border-primary/40 transition-all duration-700 shadow-2xl flex flex-col h-full cursor-pointer`}>
                {/* Top Badges */}
                <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
                    {discount > 0 && (
                        <div className="px-3 py-1.5 rounded-xl bg-primary text-black text-[7px] font-black uppercase tracking-[0.25em] italic shadow-lg shadow-primary/20 animate-in fade-in slide-in-from-left-4 duration-500">
                            SAVE {discount}%
                        </div>
                    )}
                    {hasGift && (
                        <div className="px-3 py-1.5 rounded-xl bg-green-500 text-white text-[7px] font-black uppercase tracking-[0.25em] italic flex items-center gap-1.5 shadow-lg shadow-green-500/20 animate-in fade-in slide-in-from-left-4 duration-700">
                            <Gift size={10} strokeWidth={3} />
                            GIFT INCLUDED
                        </div>
                    )}
                </div>

                {/* Image Wrapper */}
                <div className={`relative ${variant === 'grid' ? 'aspect-square' : 'aspect-[16/10] h-64 md:h-72'} overflow-hidden border-b border-white/5`}>
                    <OptimizedImage
                        src={imageUrl || 'https://placehold.co/800x600/121212/D4AF37?text=Master+Deal'}
                        alt={title}
                        className="w-full h-full transition-transform duration-1000 group-hover:scale-105 object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent opacity-90"></div>
                    <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-transparent opacity-60"></div>

                    {/* Floating Content over image */}
                    <div className={`absolute bottom-0 left-0 right-0 p-5 md:p-6`}>
                        <div className="flex items-center gap-2 mb-2">
                            <div className="size-1.5 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(212,175,55,0.6)]" />
                            <span className="text-[8px] font-black text-primary uppercase tracking-[0.3em] italic">
                                {items?.length || 0} ITEM SIGNATURE BUNDLE
                            </span>
                        </div>
                        <h3 className={`${variant === 'grid' ? 'text-lg' : 'text-2xl'} font-black text-white leading-tight uppercase tracking-tight italic drop-shadow-2xl truncate`}>
                            {title}
                        </h3>
                    </div>
                </div>

                {/* Content Section */}
                <div className="p-5 md:p-6 flex-1 flex flex-col">
                    {variant !== 'grid' && (
                        <>
                            <p className="text-muted text-[11px] md:text-xs font-medium leading-relaxed mb-6 line-clamp-2 opacity-60">
                                {description}
                            </p>

                            {/* Items Breakdown Snippet */}
                            <div className="flex flex-wrap gap-2 mb-8">
                                {items?.slice(0, 3).map((item, idx) => (
                                    <div key={idx} className="flex items-center gap-2 p-1.5 pr-3 bg-white/[0.03] border border-white/5 rounded-xl group/item hover:border-primary/20 transition-all">
                                        <div className="size-6 rounded-lg bg-primary/10 flex items-center justify-center text-[9px] font-black text-primary italic">
                                            x{item.quantity}
                                        </div>
                                        <span className="text-[8px] font-black text-white uppercase tracking-wider italic flex items-center gap-1">
                                            {item.productTitle || item.categoryName}
                                            {item.variantLabel && <span className="opacity-40 font-bold">({item.variantLabel})</span>}
                                        </span>
                                    </div>
                                ))}
                                {items && items.length > 3 && (
                                    <span className="text-[7px] font-black text-primary/40 px-2 flex items-center uppercase tracking-[0.3em] italic">
                                        +{items.length - 3} ARCHITECTURE PIECES
                                    </span>
                                )}
                            </div>
                        </>
                    )}

                    <div className={`mt-auto flex ${variant === 'grid' ? 'flex-col gap-4' : 'items-center justify-between gap-6 pt-4 border-t border-white/5'}`}>
                        <div className="flex flex-col">
                            <span className="text-[7px] font-black text-muted uppercase tracking-[0.3em] opacity-40 mb-1">OFFER VALUE</span>
                            <div className="flex items-center gap-3">
                                <span className="text-2xl font-black text-primary italic">{price.toFixed(0)}</span>
                                {originalPrice > price && (
                                    <span className="text-xs text-muted line-through font-bold opacity-20 italic">
                                        {originalPrice.toFixed(0)}
                                    </span>
                                )}
                            </div>
                        </div>

                        <button
                            onClick={handleAddToCart}
                            disabled={isAdded || isStoreClosed || isInvalidMethod}
                            className={`h-11 md:h-12 ${variant === 'grid' ? 'w-full' : 'px-8 min-w-[160px]'} rounded-xl font-black uppercase tracking-[0.25em] text-[9px] transition-all duration-500 active:scale-95 flex items-center justify-center gap-3 cursor-pointer shadow-xl relative overflow-hidden italic ${isStoreClosed || isInvalidMethod
                                ? 'bg-white/5 text-muted border border-white/5 cursor-not-allowed shadow-none'
                                : isAdded
                                    ? 'bg-primary text-black shadow-primary/30 scale-105'
                                    : 'bg-primary text-black shadow-primary/10 hover:shadow-primary/30 hover:scale-[1.02]'
                                }`}
                        >
                            <span className="relative z-10 flex items-center gap-2">
                                {isStoreClosed ? (
                                    <>CLOSED <X size={14} strokeWidth={3} /></>
                                ) : isInvalidMethod ? (
                                    <span className="flex items-center gap-2 opacity-50">
                                        <Ban size={14} strokeWidth={3} />
                                        {variant !== 'grid' && (isCounterOrder ? 'KIOSK OFF' : 'METHOD OFF')}
                                    </span>
                                ) : isAdded ? (
                                    <>
                                        GRABBED
                                        <CheckCircle size={14} className="animate-success-check" strokeWidth={4} />
                                    </>
                                ) : (
                                    <>
                                        {variant === 'grid' ? (hasDynamicItems ? 'CONFIGURE' : 'GRAB') : (hasDynamicItems ? 'CONFIGURE BUNDLE' : 'GRAB MASTER BUNDLE')}
                                        <Zap size={14} className="fill-current" />
                                    </>
                                )}
                            </span>
                            {/* Shimmer effect for success */}
                            {isAdded && <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1s_infinite]"></div>}
                        </button>
                    </div>
                </div>

                {/* Decorative Element */}
                <div className="absolute -bottom-10 -right-10 size-32 bg-primary/5 blur-3xl rounded-full opacity-0 group-hover:opacity-100 transition-all duration-700 pointer-events-none"></div>
            </Link>

            {isConfigModalOpen && (
                <DealConfigurationModal
                    isOpen={isConfigModalOpen}
                    onClose={() => setIsConfigModalOpen(false)}
                    onComplete={handleConfigComplete}
                    deal={deal}
                />
            )}
        </>
    );
}

