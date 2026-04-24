import { useState, useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMenu } from '../hooks/useMenu';
import { useDeals } from '../hooks/useDeals';
import { useCartStore } from '../store/useCartStore';
import { useUserProfileStore } from '../store/useUserProfileStore';
import { useSettingsStore } from '../store/useSettingsStore';
import OptimizedImage from '../components/ui/OptimizedImage';
import type { MenuItem, Variant } from '../types/menu';
import type { DealItem } from '../types/deals';
import { SearchX, Heart, Check, Minus, Plus, ShoppingCart, CheckCircle, ArrowRight } from 'lucide-react';
import DealConfigurationModal from '../components/modules/menu/DealConfigurationModal';

// Extended type to handle optional fields that might be in the DB but not in the core type yet
interface ExtendedItem extends Partial<MenuItem>, Partial<DealItem> {
    id: string;
    title: string;
    description: string;
    price: number;
    imageUrl: string;
    isAvailable?: boolean;
    category?: string;
    isActive?: boolean;
    ingredients?: string[];
    cookingOptions?: string[];
    variants?: Variant[];
    isDeal?: boolean; // Helper flag
}

export default function ProductDetails() {
    const { productSlug } = useParams();
    const { data: products = [], isLoading: productsLoading, error: productsError } = useMenu();
    const { data: deals = [], isLoading: dealsLoading } = useDeals();
    const [isAdded, setIsAdded] = useState(false);
    const addItem = useCartStore(state => state.addItem);
    const { profile, toggleFavorite } = useUserProfileStore();
    const { settings, isTableActive } = useSettingsStore();
    const { tableNumber, isCounterOrder } = useCartStore();

    const [quantity, setQuantity] = useState(1);
    const [activeItem, setActiveItem] = useState<ExtendedItem | null>(null);
    const [selectedVariant, setSelectedVariant] = useState<Variant | null>(null);
    const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);

    const isFavorite = activeItem && profile?.favorites?.includes(activeItem.id);
    const isStoreClosed = settings?.isOpen === false;
    const isOutOfStock = activeItem ? (activeItem.isDeal ? !activeItem.isActive : activeItem.isAvailable === false) : false;

    const isDineInOff = settings?.orderMethods?.dineIn === false;
    const isCounterOff = settings?.orderMethods?.counter === false;
    const isTableInvalid = tableNumber ? (isCounterOrder ? isCounterOff : (!isTableActive || isDineInOff)) : false;

    const hasDynamicItems = useMemo(() => {
        if (!activeItem?.isDeal || !activeItem?.items) return false;
        return activeItem.items.some(item => item.selectionType === 'category' || item.isFlavorDynamic);
    }, [activeItem]);

    const handleToggleFavorite = () => {
        if (!activeItem) return;
        if (!profile) {
            alert("Please login to save favorites");
            return;
        }
        toggleFavorite(activeItem.id);
    };

    useEffect(() => {
        if (productSlug && (products.length > 0 || deals.length > 0)) {
            // Find in products
            const foundProduct = products.find(p => p.title.toLowerCase().replace(/\s+/g, '-') === productSlug);
            if (foundProduct) {
                setActiveItem(prev => {
                    if (prev && prev.id === foundProduct.id && prev.isDeal === false) return prev;
                    return { ...foundProduct, isDeal: false };
                });
                return;
            }

            // Find in deals
            const foundDeal = deals.find(d => d.title.toLowerCase().replace(/\s+/g, '-') === productSlug);
            if (foundDeal) {
                setActiveItem(prev => {
                    if (prev && prev.id === foundDeal.id && prev.isDeal === true) return prev;
                    return { ...foundDeal, isDeal: true, isAvailable: foundDeal.isActive };
                });
                return;
            }

            setActiveItem(null);
        }
    }, [products, deals, productSlug]);

    // Reset selected variant when activeItem changes
    useEffect(() => {
        if (activeItem?.variants && activeItem.variants.length > 0) {
            const firstAvailable = activeItem.variants.find(v => v.isAvailable);
            setSelectedVariant(firstAvailable || activeItem.variants[0]);
        } else {
            setSelectedVariant(null);
        }
    }, [activeItem]);

    const handleAddToCart = () => {
        if (!activeItem || isOutOfStock || isAdded || isStoreClosed || isTableInvalid) return;

        if (hasDynamicItems) {
            setIsConfigModalOpen(true);
            return;
        }

        // If it has variants but none selected (shouldn't happen with useEffect but for safety)
        if (activeItem.variants && activeItem.variants.length > 0 && !selectedVariant) {
            alert("Please select a variant");
            return;
        }

        setIsAdded(true);


        addItem({
            id: activeItem.id,
            title: activeItem.title,
            price: selectedVariant ? selectedVariant.price : activeItem.price,
            costPrice: selectedVariant ? selectedVariant.costPrice : activeItem.costPrice,
            imageUrl: activeItem.imageUrl,
            description: activeItem.description,
            category: (activeItem.isDeal ? 'deals' : (activeItem.category || 'uncategorized')) as string,
            isAvailable: true,
            variants: activeItem.variants,
            dealItems: activeItem.isDeal ? activeItem.items : undefined
        } as any, quantity, selectedVariant || undefined, "");

        setTimeout(() => setIsAdded(false), 2000);
    };

    const handleConfigComplete = (selections: any[]) => {
        setIsConfigModalOpen(false);
        setIsAdded(true);

        if (!activeItem || !activeItem.items) return;

        const configuredItems = activeItem.items.map((item, index) => {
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
            id: activeItem.id,
            title: activeItem.title,
            price: activeItem.price,
            costPrice: activeItem.costPrice,
            imageUrl: activeItem.imageUrl,
            description: activeItem.description,
            category: 'deals',
            isAvailable: true,
            dealItems: configuredItems
        } as any, quantity, undefined, "");

        setTimeout(() => {
            setIsAdded(false);
        }, 2000);
    };

    if (productsLoading || dealsLoading) {
        return (
            <div className="min-h-screen bg-dark w-full flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="size-16 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                    <p className="text-primary font-bold tracking-widest uppercase text-sm animate-pulse">Loading Details...</p>
                </div>
            </div>
        );
    }

    if (productsError) {
        return (
            <div className="min-h-screen bg-dark w-full flex items-center justify-center text-center p-4">
                <div className="max-w-md">
                    <h2 className="text-2xl font-bold text-main mb-2">Error Loading Product</h2>
                    <p className="text-muted mb-6">{productsError.message}</p>
                    <Link to="/menu" className="bg-primary text-white px-6 py-2 rounded-full font-bold hover:bg-primary-light transition-colors">
                        Back to Menu
                    </Link>
                </div>
            </div>
        );
    }

    if (!activeItem) {
        return (
            <div className="min-h-screen bg-dark w-full flex items-center justify-center text-center p-4">
                <div className="max-w-md">
                    <SearchX size={60} className="text-muted mb-4 mx-auto" />
                    <h2 className="text-2xl font-bold text-main mb-2">Product Not Found</h2>
                    <p className="text-muted mb-6">We couldn't find the dish you're looking for.</p>
                    <Link to="/menu" className="bg-primary text-white px-6 py-2 rounded-full font-bold hover:bg-primary-light transition-colors">
                        Back to Menu
                    </Link>
                </div>
            </div>
        );
    }

    // Get recommendations (items from same category, excluding current)
    const recommendations = !activeItem.isDeal
        ? products.filter(p => p.category === activeItem.category && p.id !== activeItem.id).slice(0, 3)
        : products.slice(0, 3);

    return (
        <div className="flex flex-1 relative w-full">
            <main className="flex-1 flex flex-col w-full bg-dark">
                <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-12 md:py-16">

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-start">
                        {/* Product Image */}
                        <div className="relative">
                            <div className="aspect-[4/3] rounded-[2rem] overflow-hidden border border-white/5 shadow-2xl relative group bg-surface">
                                <OptimizedImage
                                    src={activeItem.imageUrl}
                                    alt={activeItem.title}
                                    className={`w-full h-full transform transition-transform duration-1000 group-hover:scale-105 ${isOutOfStock ? 'grayscale opacity-70' : ''}`}
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60"></div>

                                {isOutOfStock && (
                                    <div className="absolute inset-0 flex items-center justify-center z-10">
                                        <div className="px-6 py-2.5 bg-danger text-white text-[10px] font-black uppercase tracking-[0.25em] italic rounded-xl shadow-lg border border-white/20 animate-pulse">
                                            Out of Stock
                                        </div>
                                    </div>
                                )}

                                <div className="absolute top-5 right-5 z-10">
                                    <button
                                        className={`size-11 backdrop-blur-xl rounded-full flex items-center justify-center transition-all border border-white/10 shadow-lg cursor-pointer ${isFavorite ? 'bg-primary text-black hover:bg-primary/90' : 'bg-black/40 text-white hover:bg-primary hover:text-black hover:border-primary'}`}
                                        onClick={handleToggleFavorite}
                                    >
                                        <Heart size={18} className={isFavorite ? 'fill-current' : ''} />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Product Details */}
                        <div className="flex flex-col">
                            <div className="mb-10 lg:mb-12">
                                <div className="flex flex-col mb-6">
                                    {activeItem.isDeal && (
                                        <div className="flex items-center gap-2 mb-4">
                                            <div className="size-1.5 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(212,175,55,0.6)]" />
                                            <span className="text-[8px] font-black text-primary uppercase tracking-[0.3em] italic">
                                                Master Bundle Signature
                                            </span>
                                        </div>
                                    )}
                                    <h1 className={`text-3xl md:text-5xl font-black text-white tracking-tight leading-tight uppercase italic ${isOutOfStock ? 'opacity-40' : ''}`}>
                                        {activeItem.title}
                                    </h1>
                                    
                                    <div className="flex items-center gap-4 mt-6">
                                        <div className="flex items-baseline gap-2">
                                            {activeItem.isDeal && activeItem.originalPrice && activeItem.originalPrice > activeItem.price && (
                                                <span className="text-sm text-muted line-through font-bold opacity-30 italic">{activeItem.originalPrice.toFixed(0)}</span>
                                            )}
                                            <span className={`text-3xl md:text-4xl font-black italic ${isOutOfStock ? 'text-muted' : 'text-primary'}`}>
                                                {selectedVariant ? selectedVariant.price.toFixed(0) : activeItem.price.toFixed(0)}
                                            </span>
                                        </div>
                                        {activeItem.isDeal && activeItem.originalPrice && (
                                            <span className="px-2.5 py-1 bg-green-500/10 border border-green-500/20 text-[8px] font-black text-green-500 uppercase tracking-widest italic rounded-lg">
                                                Save {(activeItem.originalPrice - activeItem.price).toFixed(0)}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <p className="text-muted text-[13px] md:text-sm leading-relaxed font-medium mb-10 opacity-70 max-w-xl">
                                    {activeItem.description}
                                </p>

                                {/* Bundle Items Breakdown (FOR DEALS ONLY) */}
                                {activeItem.isDeal && activeItem.items && (
                                    <div className="bg-white/[0.02] rounded-[2rem] p-6 md:p-8 border border-white/5 space-y-6">
                                        <h3 className="text-white font-black text-[9px] uppercase tracking-[0.3em] flex items-center gap-2 italic opacity-60">
                                            <div className="size-1 rounded-full bg-primary" />
                                            BUNDLE ARCHITECTURE
                                        </h3>
                                        <div className="grid grid-cols-1 gap-3">
                                            {activeItem.items.map((bItem, idx) => {
                                                const productInfo = products.find(p => p.id === bItem.productId);
                                                return (
                                                    <div key={idx} className="flex items-center justify-between p-3.5 bg-black/20 rounded-2xl border border-white/5 group hover:border-primary/20 transition-all">
                                                        <div className="flex items-center gap-4">
                                                            <div className="size-12 rounded-xl overflow-hidden bg-white/5 border border-white/5 shrink-0">
                                                                <OptimizedImage
                                                                    src={productInfo?.imageUrl || ''}
                                                                    alt={bItem.productTitle}
                                                                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                                                                />
                                                            </div>
                                                            <div>
                                                                <p className="text-[11px] font-black text-white uppercase tracking-wider italic">{bItem.productTitle || bItem.categoryName}</p>
                                                                <div className="flex items-center gap-2 mt-0.5">
                                                                    {bItem.variantLabel && (
                                                                        <span className="text-[8px] font-bold text-muted uppercase tracking-widest bg-white/5 px-2 py-0.5 rounded-md italic">{bItem.variantLabel}</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-4">
                                                            {bItem.isFree && (
                                                                <span className="text-[7px] font-black text-green-500 uppercase tracking-[0.2em] bg-green-500/10 border border-green-500/20 px-2 py-1 rounded-lg italic">FREE GIFT</span>
                                                            )}
                                                            <div className="h-8 min-w-8 px-2 rounded-lg bg-white/5 border border-white/5 flex items-center justify-center text-[10px] font-black text-primary italic">
                                                                x{bItem.quantity}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Options Area */}
                            <div className="mb-10 space-y-8">
                                {/* Variants Selection */}
                                {!activeItem.isDeal && activeItem.variants && activeItem.variants.length > 0 && (
                                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                        <h3 className="text-white font-black text-[9px] uppercase tracking-[0.3em] mb-4 italic opacity-60 px-1">
                                            SELECT ARCHITECTURE
                                        </h3>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {activeItem.variants.map((variant) => (
                                                <label
                                                    key={variant.id}
                                                    className={`relative flex items-center justify-between p-4 rounded-2xl border transition-all duration-300 group cursor-pointer ${!variant.isAvailable
                                                        ? 'opacity-30 grayscale cursor-not-allowed bg-black/10 border-white/5'
                                                        : selectedVariant?.id === variant.id
                                                            ? 'bg-primary/5 border-primary shadow-[0_0_30px_rgba(212,175,55,0.05)]'
                                                            : 'bg-black/20 border-white/5 hover:border-primary/40'
                                                        }`}
                                                >
                                                    <input
                                                        type="radio"
                                                        name="variant"
                                                        disabled={!variant.isAvailable}
                                                        checked={selectedVariant?.id === variant.id}
                                                        onChange={() => setSelectedVariant(variant)}
                                                        className="sr-only"
                                                    />
                                                    <div className="flex flex-col">
                                                        <span className={`font-black uppercase tracking-widest text-[10px] italic transition-colors ${selectedVariant?.id === variant.id ? 'text-primary' : 'text-white'}`}>
                                                            {variant.label}
                                                        </span>
                                                        {!variant.isAvailable && (
                                                            <span className="text-[7px] font-black text-red-500 uppercase mt-0.5 tracking-widest italic">Out of Stock</span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <span className={`font-black italic text-xs ${selectedVariant?.id === variant.id ? 'text-primary' : 'text-muted'}`}>
                                                            {variant.price.toFixed(0)}
                                                        </span>
                                                        <div className={`size-4 rounded-lg border flex items-center justify-center transition-all ${selectedVariant?.id === variant.id
                                                            ? 'bg-primary border-primary'
                                                            : 'border-white/10'
                                                            }`}>
                                                            {selectedVariant?.id === variant.id && (
                                                                <Check size={10} className="text-black font-black" strokeWidth={4} />
                                                            )}
                                                        </div>
                                                    </div>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Ingredients */}
                                {!activeItem.isDeal && activeItem.ingredients && activeItem.ingredients.length > 0 && (
                                    <div className="animate-in fade-in slide-in-from-bottom-6 duration-500">
                                        <h3 className="text-white font-black text-[9px] uppercase tracking-[0.3em] mb-4 italic opacity-60 px-1">
                                            INGREDIENTS SPEC
                                        </h3>
                                        <div className="flex flex-wrap gap-2">
                                            {activeItem.ingredients.map((ingredient, i) => (
                                                <span key={i} className="px-4 py-2 rounded-xl bg-black/20 border border-white/5 text-[9px] font-black text-muted uppercase tracking-wider italic">
                                                    {ingredient}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Add to Cart Area */}
                            <div className={`mt-auto bg-surface rounded-[2.5rem] p-5 md:p-6 border border-white/5 shadow-2xl relative overflow-hidden ${(isOutOfStock || isStoreClosed || isTableInvalid) ? 'opacity-40 grayscale pointer-events-none' : ''}`}>
                                <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl pointer-events-none"></div>
                                <div className="relative z-10 flex flex-col sm:flex-row gap-4">
                                    {/* Quantity Selector */}
                                    <div className="flex items-center justify-between bg-black/40 rounded-2xl border border-white/5 h-16 w-full sm:w-44 px-2 shrink-0">
                                        <button
                                            disabled={isOutOfStock || isTableInvalid}
                                            onClick={() => setQuantity(Math.max(1, quantity - 1))}
                                            className="size-12 flex items-center justify-center text-muted hover:text-primary transition-all active:scale-75 cursor-pointer disabled:cursor-not-allowed"
                                        >
                                            <Minus size={16} strokeWidth={3} />
                                        </button>
                                        <input
                                            type="number"
                                            disabled={isOutOfStock || isTableInvalid}
                                            value={quantity}
                                            onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                                            className="w-10 bg-transparent border-none text-center text-white font-black focus:ring-0 p-0 text-lg disabled:cursor-not-allowed italic"
                                        />
                                        <button
                                            disabled={isOutOfStock || isTableInvalid}
                                            onClick={() => setQuantity(quantity + 1)}
                                            className="size-12 flex items-center justify-center text-muted hover:text-primary transition-all active:scale-75 cursor-pointer disabled:cursor-not-allowed"
                                        >
                                            <Plus size={16} strokeWidth={3} />
                                        </button>
                                    </div>

                                    {/* Add to Cart Button */}
                                    <button
                                        disabled={isOutOfStock || isAdded || isStoreClosed || isTableInvalid}
                                        onClick={handleAddToCart}
                                        className={`w-full sm:flex-1 h-16 font-black uppercase tracking-[0.25em] text-[10px] rounded-2xl flex items-center justify-center gap-3 transition-all duration-500 shadow-xl relative overflow-hidden italic ${isOutOfStock || isStoreClosed || isTableInvalid
                                            ? 'bg-white/5 text-muted cursor-not-allowed shadow-none border border-white/5'
                                            : isAdded
                                                ? 'bg-primary text-black scale-105 animate-pop shadow-primary/30'
                                                : 'bg-primary text-black shadow-primary/10 hover:shadow-primary/30 cursor-pointer active:scale-95'
                                            }`}
                                    >
                                        <span>
                                            {isStoreClosed ? 'CLOSED' : isOutOfStock ? 'OUT OF STOCK' : isTableInvalid ? (isCounterOrder ? 'KIOSK OFF' : 'TABLE OFF') : isAdded ? (hasDynamicItems ? 'CONFIGURED' : 'ADDED TO ORDER') : (hasDynamicItems ? 'CONFIGURE BUNDLE' : 'ADD TO SIGNATURE ORDER')}
                                        </span>
                                        {!isAdded && !isStoreClosed && !isOutOfStock && !isTableInvalid && !hasDynamicItems && (
                                            <ShoppingCart size={16} strokeWidth={3} />
                                        )}
                                        {isAdded && <CheckCircle size={18} strokeWidth={4} className="animate-success-check" />}
                                        {isAdded && <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_1s_infinite]"></div>}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Perfect Pairings */}
                    {recommendations.length > 0 && (
                        <div className="mt-24 md:mt-32 pt-16 border-t border-white/5">
                            <div className="flex items-center justify-between mb-12">
                                <div>
                                    <h2 className="text-2xl md:text-3xl font-black text-white italic uppercase tracking-tighter">Perfect Pairings</h2>
                                    <p className="text-muted text-[10px] font-black uppercase tracking-[0.3em] italic mt-2 opacity-40">Complete the experience</p>
                                </div>
                                <Link to="/menu" className="hidden sm:flex items-center gap-2 text-primary hover:text-white text-[9px] font-black uppercase tracking-[0.2em] italic transition-all group">
                                    VIEW FULL MENU
                                    <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                                </Link>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                                {recommendations.map((item) => (
                                    <Link key={item.id} to={`/menu/${item.title.toLowerCase().replace(/\s+/g, '-')}`} className="group bg-surface rounded-[2rem] overflow-hidden border border-white/5 hover:border-primary/40 transition-all duration-500 shadow-xl flex flex-col cursor-pointer">
                                        <div className="aspect-[16/10] overflow-hidden relative border-b border-white/5">
                                            <OptimizedImage
                                                src={item.imageUrl}
                                                alt={item.title}
                                                className="w-full h-full transition-transform duration-1000 group-hover:scale-110 object-cover"
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent opacity-80"></div>
                                        </div>
                                        <div className="p-6 flex flex-col flex-1">
                                            <div className="flex justify-between items-start gap-3 mb-4">
                                                <h3 className="text-sm font-black text-white group-hover:text-primary transition-colors truncate italic uppercase tracking-tight">{item.title}</h3>
                                                <span className="text-primary font-black italic text-sm shrink-0">{item.price.toFixed(0)}</span>
                                            </div>
                                            <button className="w-full h-10 rounded-xl border border-white/5 text-white text-[8px] font-black uppercase tracking-[0.2em] italic hover:bg-primary hover:text-black hover:border-primary transition-all bg-white/[0.02] group-hover:bg-primary group-hover:text-black cursor-pointer">
                                                VIEW SIGNATURE
                                            </button>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </main>
            {isConfigModalOpen && activeItem?.isDeal && (
                <DealConfigurationModal
                    isOpen={isConfigModalOpen}
                    onClose={() => setIsConfigModalOpen(false)}
                    onComplete={handleConfigComplete}
                    deal={activeItem as any}
                />
            )}
        </div>
    );
}
