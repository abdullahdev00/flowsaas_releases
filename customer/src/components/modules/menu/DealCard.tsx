import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCartStore } from '../../../store/useCartStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import type { DealItem } from '../../../types/deals';
import OptimizedImage from '../../ui/OptimizedImage';
import { Gift, X, Ban, CheckCircle, Zap } from 'lucide-react';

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
    const isStoreClosed = settings?.isOpen === false;
    const isDineInOff = settings?.orderMethods?.dineIn === false;
    const isCounterOff = settings?.orderMethods?.counter === false;
    const isInvalidMethod = isCounterOrder ? (isCounterOff) : (!!tableNumber && (!isTableActive || isDineInOff));
    const { title, description, price, originalPrice, imageUrl, items } = deal;

    const discount = originalPrice > 0 ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
    const hasGift = items?.some(item => item.isFree);
    const dealSlug = title.toLowerCase().replace(/\s+/g, '-');

    const handleAddToCart = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (isAdded || isStoreClosed || isInvalidMethod) return;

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

    return (
        <Link to={`/menu/${dealSlug}`} className={`group relative bg-surface border border-dark/5 ${variant === 'grid' ? 'rounded-2xl' : 'rounded-[2rem]'} overflow-hidden hover:border-primary/40 transition-all duration-500 shadow-xl flex flex-col h-full cursor-pointer`}>
            {/* Top Badges */}
            <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
                {discount > 0 && (
                    <div className="px-4 py-1.5 rounded-full bg-primary text-white text-[10px] font-black uppercase tracking-[0.15em] shadow-lg shadow-primary/20 animate-pulse">
                        Save {discount}%
                    </div>
                )}
                {hasGift && (
                    <div className="px-4 py-1.5 rounded-full bg-green-500 text-white text-[10px] font-black uppercase tracking-[0.15em] flex items-center gap-1.5 shadow-lg shadow-green-500/20">
                        <Gift size={14} />
                        Gift Included
                    </div>
                )}
            </div>

            {/* Image Wrapper */}
            <div className={`relative ${variant === 'grid' ? 'aspect-square' : 'h-64'} overflow-hidden`}>
                <OptimizedImage
                    src={imageUrl || 'https://placehold.co/800x600/121212/D4AF37?text=Master+Deal'}
                    alt={title}
                    className="w-full h-full transition-transform duration-1000 group-hover:scale-110"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent"></div>

                {/* Floating Content over image */}
                <div className={`absolute ${variant === 'grid' ? 'bottom-2 left-3 right-3' : 'bottom-4 left-6 right-6'}`}>
                    <div className="flex items-center gap-2 mb-1">
                        <span className={`${variant === 'grid' ? 'text-[8px]' : 'text-[10px]'} font-bold text-primary uppercase tracking-[0.2em]`}>{items?.length || 0} Items Bundle</span>
                    </div>
                    <h3 className={`${variant === 'grid' ? 'text-sm font-bold' : 'text-2xl font-black'} text-white leading-tight drop-shadow-lg truncate`}>{title}</h3>
                </div>
            </div>

            {/* Content Section */}
            <div className={`${variant === 'grid' ? 'p-3 md:p-4' : 'p-6 pt-2'} flex-1 flex flex-col`}>
                {variant !== 'grid' && (
                    <>
                        <p className="text-muted text-sm leading-relaxed mb-6 line-clamp-2">
                            {description}
                        </p>

                        {/* Items Breakdown Snippet */}
                        <div className="flex flex-wrap gap-2 mb-6">
                            {items?.slice(0, 3).map((item, idx) => (
                                <span key={idx} className="text-[9px] font-bold bg-dark/5 border border-dark/5 px-2 py-1 rounded-md text-body uppercase flex items-center gap-1">
                                    {item.quantity}x {item.productTitle}
                                    {item.variantLabel && <span className="text-[7px] text-muted-foreground opacity-70">({item.variantLabel})</span>}
                                </span>
                            ))}
                            {items && items.length > 3 && (
                                <span className="text-[9px] font-bold text-primary px-1 py-1">+{items.length - 3} More</span>
                            )}
                        </div>
                    </>
                )}

                <div className={`mt-auto flex ${variant === 'grid' ? 'flex-col gap-2' : 'items-center justify-between gap-4'}`}>
                    <div className={`flex ${variant === 'grid' ? 'flex-row items-center gap-2' : 'flex-col'}`}>
                        <span className={`${variant === 'grid' ? 'text-[8px]' : 'text-[10px]'} font-black text-muted uppercase tracking-widest ${variant === 'grid' ? '' : 'mb-1'}`}>Price</span>
                        <div className="flex items-center gap-2">
                            <span className={`${variant === 'grid' ? 'text-lg' : 'text-2xl'} font-black text-main`}>{price.toFixed(2)}</span>
                            {originalPrice > price && (
                                <span className={`${variant === 'grid' ? 'text-[10px]' : 'text-sm'} text-muted line-through font-bold`}>{originalPrice.toFixed(2)}</span>
                            )}
                        </div>
                    </div>

                    <button
                        onClick={handleAddToCart}
                        disabled={isAdded || isStoreClosed || isInvalidMethod}
                        className={`${variant === 'grid' ? 'h-10 text-[9px]' : 'h-12 text-[10px]'} w-full px-6 rounded-full font-black uppercase tracking-widest transition-all duration-300 active:scale-95 flex items-center justify-center gap-2 cursor-pointer shadow-lg relative overflow-hidden ${isStoreClosed || isInvalidMethod
                            ? 'bg-dark/20 text-muted border border-dark/10 cursor-not-allowed shadow-none'
                            : isAdded
                                ? 'bg-primary text-white shadow-primary/20 animate-pop scale-105'
                                : 'bg-primary text-white shadow-primary/20 hover:bg-primary-light hover:shadow-primary/30'
                            }`}
                    >
                        {isStoreClosed ? (
                            <>Closed <X size={variant === 'grid' ? 14 : 18} /></>
                        ) : isInvalidMethod ? (
                            <span className="text-danger flex items-center gap-1">
                                <Ban size={variant === 'grid' ? 14 : 18} />
                                {variant !== 'grid' && (isCounterOrder ? 'Kiosk Off' : (isDineInOff ? 'Dine-in Off' : 'Table Inactive'))}
                            </span>
                        ) : isAdded ? (
                            <>
                                {variant === 'grid' ? 'Grabbed' : 'Grabbed!'}
                                <CheckCircle size={variant === 'grid' ? 14 : 18} className="animate-success-check" />
                            </>
                        ) : (
                            <>
                                {variant === 'grid' ? 'Grab' : 'Grab Deal'}
                                <Zap size={variant === 'grid' ? 14 : 18} />
                            </>
                        )}
                        {/* Shimmer effect for success */}
                        {isAdded && <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]"></div>}
                    </button>
                </div>
            </div>

            {/* Decorative Element */}
            <div className="absolute -bottom-10 -right-10 size-32 bg-primary/10 blur-3xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </Link>
    );
}
