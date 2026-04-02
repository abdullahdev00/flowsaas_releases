import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Ban, X, CheckCircle, List, ShoppingCart } from 'lucide-react';
import OptimizedImage from '../../ui/OptimizedImage';
import { useUserProfileStore } from '../../../store/useUserProfileStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import VariantSelectionModal from './VariantSelectionModal';

interface MenuItemCardProps {
    id: string;
    title: string;
    description: string;
    price: number;
    image: string;
    badge?: string;
    isAvailable?: boolean;
    variants?: any[];
    onAdd?: (variant?: any) => void;
    variant?: 'list' | 'grid';
}

import { useCartStore } from '../../../store/useCartStore';

export default function MenuItemCard({ id, title, price, description, image, badge, isAvailable = true, variants, onAdd, variant = 'list' }: MenuItemCardProps) {
    const { profile, toggleFavorite } = useUserProfileStore();
    const { settings, isTableActive } = useSettingsStore();
    const tableNumber = useCartStore(state => state.tableNumber);
    const isCounterOrder = useCartStore(state => state.isCounterOrder);
    const [isAdded, setIsAdded] = useState(false);
    const [showVariantModal, setShowVariantModal] = useState(false);

    const isFavorite = profile?.favorites?.includes(id);
    const isStoreClosed = settings?.isOpen === false;
    const isDineInOff = settings?.orderMethods?.dineIn === false;
    const isCounterOff = settings?.orderMethods?.counter === false;
    const isInvalidMethod = isCounterOrder ? (isCounterOff) : (!!tableNumber && (!isTableActive || isDineInOff));
    const hasVariants = variants && variants.length > 0;

    const slug = title.toLowerCase().replace(/\s+/g, '-');

    const handleAdd = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isAvailable || isAdded || isStoreClosed || isInvalidMethod) return;

        if (hasVariants) {
            setShowVariantModal(true);
            return;
        }

        setIsAdded(true);
        onAdd?.();

        setTimeout(() => {
            setIsAdded(false);
        }, 2000);
    };

    const handleVariantSelect = (variant: any) => {
        setIsAdded(true);
        onAdd?.(variant);
        setTimeout(() => setIsAdded(false), 2000);
    };

    const handleToggleFavorite = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!profile) {
            alert("Please login to save favorites");
            return;
        }
        toggleFavorite(id);
    };

    return (
        <>
            <div className={`group bg-surface ${variant === 'grid' ? 'rounded-2xl' : 'rounded-[2.5rem]'} overflow-hidden border border-white/5 hover:border-primary/40 transition-all duration-300 hover:shadow-2xl hover:-translate-y-1 flex flex-col h-full relative ${!isAvailable ? 'opacity-60 saturate-50' : ''}`}>
                <Link to={isAvailable ? `/menu/${slug}` : '#'} className={`block h-full flex flex-col ${!isAvailable ? 'cursor-not-allowed' : ''}`}>
                    <div className={`${variant === 'grid' ? 'aspect-square' : 'aspect-[4/3]'} overflow-hidden relative border-b border-white/5`}>
                        <OptimizedImage
                            src={image}
                            alt={title}
                            className="w-full h-full transition-transform duration-700 group-hover:scale-110 object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/30 to-transparent"></div>

                        {/* Favorite Button */}
                        <div className={`absolute ${variant === 'grid' ? 'top-2 right-2' : 'top-4 right-4'} z-10`}>
                            <button
                                className={`${variant === 'grid' ? 'size-7' : 'size-9'} backdrop-blur-md rounded-xl flex items-center justify-center transition-all border border-white/10 cursor-pointer ${isFavorite ? 'bg-primary text-black shadow-lg shadow-primary/20' : 'bg-white/5 text-white hover:bg-primary hover:text-black'}`}
                                onClick={handleToggleFavorite}
                            >
                                <Heart size={variant === 'grid' ? 12 : 14} className={`${isFavorite ? 'fill-current' : ''}`} />
                            </button>
                        </div>

                        {/* Badge / Out of Stock */}
                        <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end z-10">
                            {badge && isAvailable && (
                                <div className="px-3 py-1 rounded-lg bg-primary text-black text-[7px] font-black uppercase tracking-[0.2em] italic shadow-lg shadow-primary/20">
                                    {badge.toUpperCase()}
                                </div>
                            )}
                            {!isAvailable && (
                                <div className="px-3 py-1 rounded-lg bg-red-500 text-white text-[7px] font-black uppercase tracking-[0.2em] italic shadow-lg shadow-red-500/20 animate-pulse">
                                    OUT OF STOCK
                                </div>
                            )}
                        </div>
                    </div>

                    <div className={`${variant === 'grid' ? 'p-3 md:p-4' : 'p-6'} flex flex-col flex-1`}>
                        <div className={`flex ${variant === 'grid' ? 'flex-col items-start gap-1 mb-2.5' : 'justify-between items-start gap-4 mb-3'}`}>
                            <h3 className={`${variant === 'grid' ? 'text-[11px] font-black' : 'text-lg font-black'} text-white group-hover:text-primary transition-colors line-clamp-2 flex-1 min-w-0 uppercase tracking-tight italic`}>{title}</h3>
                            <div className={`flex ${variant === 'grid' ? 'flex-row items-center gap-2' : 'flex-col items-end'} shrink-0`}>
                                <span className={`text-primary font-black italic ${variant === 'grid' ? 'text-xs' : 'text-lg'}`}>
                                    {hasVariants ? `${Math.min(...variants.map(v => v.price)).toFixed(0)}+` : `${price.toFixed(0)}`}
                                </span>
                                {hasVariants && <span className={`${variant === 'grid' ? 'text-[6px]' : 'text-[7px]'} font-black uppercase tracking-widest text-muted italic opacity-40`}>Options</span>}
                            </div>
                        </div>
                        {variant !== 'grid' && (
                            <p className="text-muted text-[11px] font-medium leading-relaxed mb-6 flex-1 line-clamp-2 opacity-60 italic">{description}</p>
                        )}

                        <div onClick={(e) => e.stopPropagation()} className="mt-auto">
                            <button
                                disabled={!isAvailable || isAdded || isStoreClosed || isInvalidMethod}
                                className={`w-full font-black uppercase tracking-[0.2em] text-[8px] h-11 rounded-xl transition-all duration-300 flex items-center justify-center gap-2 overflow-hidden relative italic ${isAvailable && !isStoreClosed && !isInvalidMethod
                                    ? isAdded
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20 animate-pop'
                                        : 'bg-white/5 text-white border border-white/5 hover:bg-primary hover:text-black hover:scale-[1.02] cursor-pointer'
                                    : 'bg-white/5 text-muted/30 border border-white/5 cursor-not-allowed'
                                    } ${variant === 'grid' ? 'h-9 text-[7px]' : 'h-11'}`}
                                onClick={handleAdd}
                            >
                                {isStoreClosed ? (
                                    <>CLOSED <X size={variant === 'grid' ? 10 : 12} /></>
                                ) : isInvalidMethod ? (
                                    <span className="opacity-50 flex items-center gap-1">
                                        <Ban size={variant === 'grid' ? 10 : 12} strokeWidth={3} />
                                    </span>
                                ) : isAvailable ? (
                                    isAdded ? (
                                        <>
                                            <CheckCircle size={variant === 'grid' ? 10 : 14} className="animate-success-check" strokeWidth={4} />
                                            <span>{variant === 'grid' ? 'DONE' : 'IN CART'}</span>
                                        </>
                                    ) : (
                                        <>
                                            {hasVariants ? (variant === 'grid' ? 'SELECT' : 'SELECT OPTIONS') : (variant === 'grid' ? 'ADD' : 'ADD TO CART')}
                                            {hasVariants ? <List size={variant === 'grid' ? 10 : 12} strokeWidth={3} /> : <ShoppingCart size={variant === 'grid' ? 10 : 12} strokeWidth={3} />}
                                        </>
                                    )
                                ) : (
                                    <>OOS <Ban size={variant === 'grid' ? 10 : 12} /></>
                                )}

                                {/* Shimmer effect for success */}
                                {isAdded && <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1s_infinite]"></div>}
                            </button>
                        </div>
                    </div>
                </Link>
            </div>

            {showVariantModal && (
                <VariantSelectionModal
                    item={{ id, title, description, price, imageUrl: image, category: '', isAvailable, variants }}
                    onClose={() => setShowVariantModal(false)}
                    onSelect={handleVariantSelect}
                />
            )}
        </>
    );
}
