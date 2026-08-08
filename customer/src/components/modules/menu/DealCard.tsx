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
    variant?: 'list' | 'grid' | 'table';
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
    const hasGift = items?.some((item: any) => item.isFree);
    const dealSlug = title.toLowerCase().replace(/\s+/g, '-');
    const isTable = variant === 'table';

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

    if (isTable) {
        return (
            <div className={`group bg-surface/40 hover:bg-surface border-b border-white/5 transition-all p-2 grid grid-cols-[3rem_1fr_4rem_5rem] md:grid-cols-[4rem_1fr_6rem_8rem] items-center gap-4`}>
                <div className="size-10 md:size-12 rounded-lg overflow-hidden shrink-0 border border-white/5 relative">
                    <OptimizedImage src={imageUrl || ''} alt={title} className="w-full h-full object-cover" />
                    <div className="absolute top-0 right-0 p-0.5">
                        <Zap size={8} className="text-primary fill-primary" />
                    </div>
                </div>
                
                <div className="min-w-0 pr-4">
                    <div className="flex items-center gap-2">
                         <h3 className="text-[10px] md:text-sm font-bold text-main uppercase italic truncate group-hover:text-primary transition-colors">{title}</h3>
                         <span className="text-[6px] font-black bg-primary text-black px-1 rounded uppercase tracking-tighter">DEAL</span>
                    </div>
                    <p className="hidden md:block text-[9px] text-muted italic opacity-40 truncate">{items?.map(i => i.productTitle || i.categoryName).join(', ')}</p>
                </div>

                <div className="text-right">
                    <span className="text-primary font-black italic text-xs md:text-lg">
                        {price.toFixed(0)}
                    </span>
                    {originalPrice > price && (
                        <span className="block text-[8px] text-muted line-through opacity-20 italic">
                            {originalPrice.toFixed(0)}
                        </span>
                    )}
                </div>

                <div className="flex items-center justify-center gap-2">
                    <button
                        disabled={isAdded || isStoreClosed || isInvalidMethod}
                        onClick={handleAddToCart}
                        className={`size-8 md:size-10 rounded-lg flex items-center justify-center border transition-all ${
                            !isStoreClosed && !isInvalidMethod
                            ? isAdded ? 'bg-primary text-black border-primary' : 'bg-surface-light text-main border-main/10 hover:bg-primary hover:text-black hover:scale-105'
                            : 'bg-surface-light text-muted/30 border-main/10 cursor-not-allowed'
                        }`}
                    >
                        {isAdded ? <CheckCircle size={14} strokeWidth={3} /> : <Zap size={14} className="fill-current" />}
                    </button>
                </div>

                {isConfigModalOpen && (
                    <DealConfigurationModal
                        isOpen={isConfigModalOpen}
                        onClose={() => setIsConfigModalOpen(false)}
                        onComplete={handleConfigComplete}
                        deal={deal}
                    />
                )}
            </div>
        );
    }

    const isGrid = variant === 'grid';

    return (
        <div className={`group relative bg-surface border border-white/5 transition-all duration-500 hover:shadow-2xl hover:border-primary/30 h-full overflow-hidden ${
            isGrid 
            ? 'flex flex-col rounded-2xl' 
            : 'flex flex-row items-center p-2 md:p-6 rounded-[2rem] gap-4 md:gap-8'
        }`}>
            {/* Top Badges */}
            <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 md:top-4 md:left-4 md:gap-2">
                {discount > 0 && (
                    <div className="px-2 py-1 rounded-lg bg-primary text-black text-[6px] md:text-[8px] font-black uppercase tracking-widest italic shadow-lg shadow-primary/20">
                        {discount}% OFF
                    </div>
                )}
                {hasGift && (
                    <div className="px-2 py-1 rounded-lg bg-green-500 text-white text-[6px] md:text-[8px] font-black uppercase tracking-widest italic flex items-center gap-1 shadow-lg shadow-green-500/20">
                        <Gift size={10} strokeWidth={3} />
                        GIFT
                    </div>
                )}
            </div>

            {/* Image Wrapper */}
            <Link 
                to={`/menu/${dealSlug}`}
                className={`relative overflow-hidden border border-white/5 transition-all duration-700 ${
                    isGrid ? 'aspect-square w-full rounded-xl m-1' : 'size-24 md:size-48 rounded-2xl'
                }`}
            >
                <OptimizedImage
                    src={imageUrl || 'https://placehold.co/800x600/121212/D4AF37?text=Master+Deal'}
                    alt={title}
                    className="w-full h-full transition-transform duration-1000 group-hover:scale-105 object-cover"
                />
                
                {/* Floating Content over image overlay for grid */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60"></div>
                
                {/* Floating Price Tag for Grid */}
                {isGrid && (
                    <div className="absolute top-2 right-2 px-2 py-1 bg-black/60 backdrop-blur-md border border-white/10 rounded-lg z-10">
                        <span className="text-primary font-black text-[10px] italic">
                            {price.toFixed(0)}
                        </span>
                    </div>
                )}

                {!isGrid && <div className="absolute inset-0 bg-gradient-to-r from-black/40 via-transparent to-transparent opacity-30"></div>}
            </Link>

            {/* Content Section */}
            <div className={`flex flex-col flex-1 min-w-0 ${isGrid ? 'p-3 pt-1' : 'py-1 pr-2'}`}>
                <div className={`flex gap-3 ${isGrid ? 'flex-col items-start mb-2' : 'flex-col md:flex-row md:items-center justify-between mb-4'}`}>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-[6px] md:text-[7px] font-black text-primary uppercase tracking-widest italic animate-pulse">
                                SIGNATURE BUNDLE
                            </span>
                        </div>
                        <h3 className={`${isGrid ? 'text-xs md:text-sm' : 'text-sm md:text-2xl'} font-black text-main group-hover:text-primary transition-colors truncate uppercase tracking-tight italic`}>
                            {title}
                        </h3>
                        {!isGrid && (
                            <p className="hidden md:block text-muted text-[11px] font-medium leading-relaxed mt-2 opacity-40 line-clamp-2 italic">
                                {description}
                            </p>
                        )}
                    </div>

                    {!isGrid && (
                        <div className="flex flex-col items-start md:items-end shrink-0">
                            <span className="text-primary font-black italic text-sm md:text-3xl">
                                {price.toFixed(0)}
                            </span>
                            {originalPrice > price && (
                                <span className="text-[8px] md:text-xs text-muted line-through font-bold opacity-20 italic">
                                    {originalPrice.toFixed(0)}
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {!isGrid && items && items.length > 0 && (
                    <div className="hidden md:flex flex-wrap gap-2 mb-6">
                        {items?.slice(0, 3).map((item, idx) => (
                            <div key={idx} className="flex items-center gap-2 p-1 px-3 bg-white/[0.03] border border-white/5 rounded-full">
                                <span className="text-[7px] font-black text-primary italic">x{item.quantity}</span>
                                <span className="text-[7px] font-black text-main uppercase tracking-wider italic">
                                    {item.productTitle || item.categoryName}
                                </span>
                            </div>
                        ))}
                    </div>
                )}

                <div className={`flex items-center gap-3 ${isGrid ? 'mt-auto' : 'mt-2'}`}>
                    <button
                        onClick={handleAddToCart}
                        disabled={isAdded || isStoreClosed || isInvalidMethod}
                        className={`flex-1 font-black uppercase tracking-[0.25em] text-[8px] transition-all duration-300 flex items-center justify-center gap-2 overflow-hidden relative italic ${
                            !isStoreClosed && !isInvalidMethod
                            ? isAdded ? 'bg-primary text-black' : 'bg-surface-light text-main border border-main/10 hover:bg-primary hover:text-black hover:scale-[1.02]'
                            : 'bg-surface-light text-muted/30 border-main/10 cursor-not-allowed'
                        } ${isGrid ? 'h-9 rounded-xl' : 'h-10 md:h-12 md:max-w-[200px] rounded-xl md:rounded-2xl'}`}
                    >
                        {isStoreClosed ? (
                            <>CLOSED <X size={12} /></>
                        ) : isInvalidMethod ? (
                            <Ban size={12} strokeWidth={3} className="opacity-30" />
                        ) : isAdded ? (
                            <>
                                <CheckCircle size={14} className="animate-success-check" strokeWidth={3} />
                                <span>DONE</span>
                            </>
                        ) : (
                            <>
                                <span>{hasDynamicItems ? (isGrid ? 'CONFIG' : 'CONFIGURE') : (isGrid ? 'GRAB' : 'GRAB DEAL')}</span>
                                <Zap size={10} className="fill-current" />
                            </>
                        )}
                        {isAdded && <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]"></div>}
                    </button>
                    
                    {!isGrid && (
                        <div className="md:hidden flex items-center gap-1.5 px-3 py-2 bg-white/5 rounded-xl border border-white/5">
                            <span className="text-[10px] font-black text-primary italic">{price.toFixed(0)}</span>
                        </div>
                    )}
                </div>
            </div>

            {isConfigModalOpen && (
                <DealConfigurationModal
                    isOpen={isConfigModalOpen}
                    onClose={() => setIsConfigModalOpen(false)}
                    onComplete={handleConfigComplete}
                    deal={deal}
                />
            )}
        </div>
    );

}

