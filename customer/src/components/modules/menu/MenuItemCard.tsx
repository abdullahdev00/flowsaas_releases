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
            <div className={`group bg-surface ${variant === 'grid' ? 'rounded-2xl' : 'rounded-3xl'} overflow-hidden border border-dark/5 hover:border-primary/40 transition-all duration-300 hover:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.1)] hover:-translate-y-1 flex flex-col h-full relative ${!isAvailable ? 'opacity-60 saturate-50' : ''}`}>
                <Link to={isAvailable ? `/menu/${slug}` : '#'} className={`block h-full flex flex-col ${!isAvailable ? 'cursor-not-allowed' : ''}`}>
                    <div className={`${variant === 'grid' ? 'aspect-square' : 'aspect-[4/3]'} overflow-hidden relative`}>
                        <OptimizedImage
                            src={image}
                            alt={title}
                            className="w-full h-full transition-transform duration-700 group-hover:scale-110"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-80 group-hover:opacity-60 transition-opacity pointer-events-none"></div>

                        {/* Favorite Button */}
                        <div className={`absolute ${variant === 'grid' ? 'top-2 right-2' : 'top-4 right-4'} z-10`}>
                            <button
                                className={`${variant === 'grid' ? 'size-8' : 'size-10'} backdrop-blur-md rounded-full flex items-center justify-center transition-colors border border-dark/10 cursor-pointer ${isFavorite ? 'bg-primary text-white hover:bg-primary-light' : 'bg-white/40 text-main hover:bg-primary hover:text-white'}`}
                                onClick={handleToggleFavorite}
                            >
                                <Heart size={variant === 'grid' ? 14 : 18} className={`${isFavorite ? 'fill-current' : ''}`} />
                            </button>
                        </div>

                        {/* Badge / Out of Stock */}
                        <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end z-10">
                            {badge && isAvailable && (
                                <span className="bg-primary text-white text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full shadow-lg shadow-primary/20">{badge}</span>
                            )}
                            {!isAvailable && (
                                <span className="bg-danger text-white text-[10px] font-black uppercase tracking-widest px-4 py-2 rounded-full shadow-2xl animate-pulse">Out of Stock</span>
                            )}
                        </div>
                    </div>

                    <div className={`${variant === 'grid' ? 'p-3 md:p-4' : 'p-6'} flex flex-col flex-1`}>
                        <div className={`flex ${variant === 'grid' ? 'flex-col items-start gap-1 mb-2' : 'justify-between items-start gap-4 mb-3'}`}>
                            <h3 className={`${variant === 'grid' ? 'text-sm font-bold' : 'text-xl font-bold'} text-main group-hover:text-primary transition-colors line-clamp-2 flex-1 min-w-0`}>{title}</h3>
                            <div className={`flex ${variant === 'grid' ? 'flex-row items-center gap-2' : 'flex-col items-end'} shrink-0`}>
                                <span className={`text-primary font-bold ${variant === 'grid' ? 'text-sm' : 'text-xl'}`}>
                                    {hasVariants ? `${Math.min(...variants.map(v => v.price))}+` : `${price}`}
                                </span>
                                {hasVariants && <span className={`${variant === 'grid' ? 'text-[6px]' : 'text-[8px]'} font-black uppercase tracking-tighter text-muted`}>Options</span>}
                            </div>
                        </div>
                        {variant !== 'grid' && (
                            <p className="text-muted text-sm leading-relaxed mb-6 flex-1 line-clamp-3">{description}</p>
                        )}

                        <div onClick={(e) => e.stopPropagation()}>
                            <button
                                disabled={!isAvailable || isAdded || isStoreClosed || isInvalidMethod}
                                className={`w-full font-black uppercase tracking-widest text-[10px] h-14 rounded-full transition-all duration-300 flex items-center justify-center gap-2 overflow-hidden relative ${isAvailable && !isStoreClosed && !isInvalidMethod
                                    ? isAdded
                                        ? 'bg-primary text-white shadow-lg shadow-primary/20 animate-pop scale-105'
                                        : 'bg-darker text-main border border-dark/10 hover:bg-primary hover:text-white hover:border-primary cursor-pointer'
                                    : 'bg-dark/5 text-muted border border-dark/10 cursor-not-allowed'
                                    } ${variant === 'grid' ? 'h-10' : 'h-14'}`}
                                onClick={handleAdd}
                            >
                                {isStoreClosed ? (
                                    <>Closed <X size={variant === 'grid' ? 14 : 18} /></>
                                ) : isInvalidMethod ? (
                                    <span className="text-danger flex items-center gap-1">
                                        <Ban size={variant === 'grid' ? 14 : 18} />
                                    </span>
                                ) : isAvailable ? (
                                    isAdded ? (
                                        <>
                                            <CheckCircle size={variant === 'grid' ? 16 : 20} className="animate-success-check" />
                                            <span className={variant === 'grid' ? '' : 'tracking-[0.2em]'}>{variant === 'grid' ? 'Added' : 'In your cart!'}</span>
                                        </>
                                    ) : (
                                        <>
                                            {hasVariants ? (variant === 'grid' ? 'Select' : 'Select Options') : (variant === 'grid' ? 'Add' : 'Add to Order')}
                                            {hasVariants ? <List size={variant === 'grid' ? 14 : 18} /> : <ShoppingCart size={variant === 'grid' ? 14 : 18} />}
                                        </>
                                    )
                                ) : (
                                    <>OOS <Ban size={variant === 'grid' ? 14 : 18} /></>
                                )}

                                {/* Shimmer effect for success */}
                                {isAdded && <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]"></div>}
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
