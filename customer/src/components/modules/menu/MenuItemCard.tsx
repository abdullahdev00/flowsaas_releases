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
    titleUrdu?: string;
    nameUrdu?: string;
    description: string;
    price: number;
    image: string;
    isAvailable?: boolean;
    variants?: any[];
    flavors?: any[];
    onAdd?: (variant?: any, flavor?: any) => void;
    variant?: 'list' | 'grid' | 'table';
}

import { useCartStore } from '../../../store/useCartStore';

export default function MenuItemCard({ id, title, titleUrdu, nameUrdu, price, description, image, isAvailable = true, variants, flavors, onAdd, variant = 'list' }: MenuItemCardProps) {
    const displayUrdu = titleUrdu || nameUrdu || '';
    const { profile, toggleFavorite } = useUserProfileStore();
    const { settings, isTableActive } = useSettingsStore();
    const tableNumber = useCartStore(state => state.tableNumber);
    const isCounterOrder = useCartStore(state => state.isCounterOrder);
    const [isAdded, setIsAdded] = useState(false);
    const [showVariantModal, setShowVariantModal] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);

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

    const handleVariantSelect = (variant?: any, flavor?: any) => {
        setIsAdded(true);
        onAdd?.(variant, flavor);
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

    const isGrid = variant === 'grid';
    const isTable = variant === 'table';

    if (isTable) {
        return (
            <div className={`group bg-surface/40 hover:bg-surface border-b border-white/5 transition-all p-2 grid grid-cols-[3rem_1fr_4rem_5rem] md:grid-cols-[4rem_1fr_6rem_8rem] items-center gap-4 ${!isAvailable ? 'opacity-50' : ''}`}>
                <div className="size-10 md:size-12 rounded-lg overflow-hidden shrink-0 border border-white/5">
                    <OptimizedImage src={image} alt={title} className="w-full h-full object-cover" />
                </div>
                
                <div className="min-w-0 pr-4">
                    <h3 className="text-[10px] md:text-sm font-bold text-main uppercase italic truncate group-hover:text-primary transition-colors">{title}</h3>
                    <p className="hidden md:block text-[9px] text-muted italic opacity-40 truncate">{description}</p>
                </div>

                <div className="text-right">
                    <span className="text-primary font-black italic text-xs md:text-lg">
                        {hasVariants ? `${Math.min(...variants.map(v => v.price)).toFixed(0)}+` : `${price.toFixed(0)}`}
                    </span>
                </div>

                <div className="flex items-center justify-center gap-1.5 md:gap-3">
                    <button
                        onClick={() => setIsExpanded(!isExpanded)}
                        className="md:hidden size-8 rounded-lg flex items-center justify-center transition-all bg-dark/5 text-main/40 hover:text-primary"
                    >
                        <List size={14} className={`transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} />
                    </button>
                    <button
                        disabled={!isAvailable || isAdded || isStoreClosed || isInvalidMethod}
                        onClick={handleAdd}
                        className={`size-8 md:size-10 rounded-lg flex items-center justify-center border transition-all ${
                            isAvailable && !isStoreClosed && !isInvalidMethod
                            ? isAdded ? 'bg-primary text-black border-primary' : 'bg-surface-light text-main border-main/10 hover:bg-primary hover:text-black hover:scale-105'
                            : 'bg-surface-light text-muted/30 border-main/10 cursor-not-allowed'
                        }`}
                    >
                        {isAdded ? <CheckCircle size={14} strokeWidth={3} /> : <ShoppingCart size={14} />}
                    </button>
                    <button
                        onClick={handleToggleFavorite}
                        className={`size-8 md:size-10 rounded-lg flex items-center justify-center transition-all border ${
                            isFavorite ? 'bg-primary text-black border-primary' : 'bg-surface-light text-main border-main/10 hover:text-primary'
                        }`}
                    >
                        <Heart size={14} className={isFavorite ? 'fill-current' : ''} />
                    </button>
                </div>

                {/* Mobile Expanded Details */}
                {isExpanded && (
                    <div className="col-span-full md:hidden pt-2 pb-1 border-t border-white/5 px-2 animate-in fade-in slide-in-from-top-1 duration-300">
                        {description && <p className="text-[10px] text-muted italic mb-2 leading-relaxed opacity-60">{description}</p>}
                        {hasVariants && (
                            <div className="flex items-center gap-2">
                                <span className="text-[8px] font-black text-primary uppercase italic">Options Available</span>
                            </div>
                        )}
                    </div>
                )}

                {showVariantModal && (
                    <VariantSelectionModal
                        item={{ id, title, description, price, imageUrl: image, category: '', isAvailable, variants, flavors }}
                        onClose={() => setShowVariantModal(false)}
                        onSelect={handleVariantSelect}
                    />
                )}
            </div>
        );
    }

    return (
        <>
            <div className={`group bg-surface flex transition-all duration-300 hover:shadow-2xl hover:-translate-y-1 relative border border-white/5 hover:border-primary/40 overflow-hidden ${
                isGrid 
                ? 'flex-col h-full rounded-2xl' 
                : 'flex-row items-center p-2 md:p-4 rounded-[1.5rem] md:rounded-[2rem] gap-4 md:gap-8'
            } ${!isAvailable ? 'opacity-60 saturate-50' : ''}`}>
                
                <Link 
                    to={isAvailable ? `/menu/${slug}` : '#'} 
                    className={`shrink-0 overflow-hidden relative rounded-xl md:rounded-2xl border border-white/5 ${
                        isGrid ? 'aspect-square w-full mb-2' : 'size-20 md:size-32'
                    } ${!isAvailable ? 'cursor-not-allowed' : ''}`}
                >
                    <OptimizedImage
                        src={image}
                        alt={title}
                        className="w-full h-full transition-transform duration-700 group-hover:scale-110 object-cover"
                    />
                    
                    {/* Floating Price Tag for Grid */}
                    {isGrid && (
                        <div className="absolute top-2 right-2 px-2 py-1 bg-black/60 backdrop-blur-md border border-white/10 rounded-lg z-10">
                            <span className="text-primary font-black text-[10px] italic">
                                {hasVariants ? `${Math.min(...variants.map(v => v.price)).toFixed(0)}+` : `${price.toFixed(0)}`}
                            </span>
                        </div>
                    )}

                    {isGrid && <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-surface via-transparent to-transparent opacity-80"></div>}

                    {/* Badge / Out of Stock */}
                    {!isAvailable && (
                        <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2">
                             <span className="text-[6px] md:text-[8px] font-black uppercase tracking-widest text-white bg-red-500 px-2 py-0.5 rounded shadow-lg animate-pulse">OOS</span>
                        </div>
                    )}
                </Link>

                <div className={`flex flex-col flex-1 min-w-0 ${isGrid ? 'p-1' : 'py-1'}`}>
                    <div className={`flex gap-4 ${isGrid ? 'flex-col items-start mb-2' : 'flex-col md:flex-row md:items-center justify-between'}`}>
                        <div className="flex-1 min-w-0">
                            <h3 className={`${isGrid ? 'text-[11px] md:text-sm' : 'text-sm md:text-xl'} font-black text-main group-hover:text-primary transition-colors truncate uppercase tracking-tight italic`}>
                                {title}
                            </h3>
                            {displayUrdu && <p className="text-[10px] md:text-xs font-bold text-primary font-serif leading-none mt-0.5" dir="rtl">{displayUrdu}</p>}
                            {!isGrid && description && (
                                <p className="hidden md:block text-muted text-[11px] font-medium leading-relaxed mt-2 opacity-50 line-clamp-2 italic">
                                    {description}
                                </p>
                            )}
                            {isGrid && hasVariants && (
                                <span className="text-[6px] md:text-[8px] font-black uppercase tracking-widest text-muted italic opacity-40">Options+</span>
                            )}
                            {/* Mobile Expansion Button for List View */}
                            {!isGrid && description && (
                                <button 
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setIsExpanded(!isExpanded);
                                    }}
                                    className="md:hidden flex items-center gap-1 text-[8px] font-black text-primary uppercase italic mt-1"
                                >
                                    {isExpanded ? 'Show Less' : 'View Detail'}
                                    <List size={8} className={`transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} />
                                </button>
                            )}
                        </div>

                        {!isGrid && (
                            <div className={`flex flex-col items-start md:items-end shrink-0`}>
                                <span className={`text-primary font-black italic text-sm md:text-2xl`}>
                                    {hasVariants ? `${Math.min(...variants.map(v => v.price)).toFixed(0)}+` : `${price.toFixed(0)}`}
                                </span>
                                {hasVariants && <span className="text-[6px] md:text-[8px] font-black uppercase tracking-widest text-muted italic opacity-40">Options Available</span>}
                            </div>
                        )}
                    </div>

                    {/* Mobile Expanded Details for List View */}
                    {!isGrid && isExpanded && description && (
                        <div className="md:hidden pt-2 pb-1 animate-in fade-in slide-in-from-top-1 duration-300">
                            <p className="text-[10px] text-muted italic leading-relaxed opacity-60">{description}</p>
                        </div>
                    )}

                    <div className={`flex items-center gap-3 ${isGrid ? 'mt-auto' : 'mt-3 md:mt-4'}`}>
                        <button
                            disabled={!isAvailable || isAdded || isStoreClosed || isInvalidMethod}
                            className={`flex-1 font-black uppercase tracking-[0.2em] text-[8px] transition-all duration-300 flex items-center justify-center gap-2 overflow-hidden relative italic ${
                                isAvailable && !isStoreClosed && !isInvalidMethod
                                ? isAdded
                                    ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                    : 'bg-surface-light text-main border border-main/10 hover:bg-primary hover:text-black hover:scale-[1.02] cursor-pointer'
                                : 'bg-surface-light text-muted/30 border border-main/10 cursor-not-allowed'
                            } ${isGrid ? 'h-9 text-[7px] rounded-xl' : 'h-10 md:h-12 md:px-8 md:flex-initial rounded-xl md:rounded-[1rem]'}`}
                            onClick={handleAdd}
                        >
                            {isStoreClosed ? (
                                <>CLOSED <X size={isGrid ? 10 : 12} /></>
                            ) : isInvalidMethod ? (
                                <span className="opacity-50 flex items-center gap-1">
                                    <Ban size={isGrid ? 10 : 12} strokeWidth={3} />
                                </span>
                            ) : isAvailable ? (
                                isAdded ? (
                                    <>
                                        <CheckCircle size={isGrid ? 10 : 14} className="animate-success-check" strokeWidth={4} />
                                        <span>{isGrid ? 'DONE' : 'IN CART'}</span>
                                    </>
                                ) : (
                                    <>
                                        <span>{hasVariants ? (isGrid ? 'SELECT' : 'SELECT OPTIONS') : (isGrid ? 'ADD' : 'ADD TO CART')}</span>
                                        {hasVariants ? <List size={isGrid ? 10 : 12} strokeWidth={3} /> : <ShoppingCart size={isGrid ? 10 : 12} strokeWidth={3} />}
                                    </>
                                )
                            ) : (
                                <>OOS <Ban size={isGrid ? 10 : 12} /></>
                            )}
                            {isAdded && <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1s_infinite]"></div>}
                        </button>

                        <button
                            onClick={handleToggleFavorite}
                            className={`shrink-0 rounded-xl flex items-center justify-center transition-all border ${
                                isFavorite ? 'bg-primary text-black border-primary' : 'bg-surface-light text-main border-main/10 hover:text-primary'
                            } ${isGrid ? 'size-9' : 'size-10 md:size-12'}`}
                        >
                            <Heart size={isGrid ? 12 : 16} className={isFavorite ? 'fill-current' : ''} />
                        </button>
                    </div>
                </div>
            </div>

            {showVariantModal && (
                <VariantSelectionModal
                    item={{ id, title, description, price, imageUrl: image, category: '', isAvailable, variants, flavors }}
                    onClose={() => setShowVariantModal(false)}
                    onSelect={handleVariantSelect}
                />
            )}
        </>
    );
}
