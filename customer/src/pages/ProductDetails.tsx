import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMenu } from '../hooks/useMenu';
import { useDeals } from '../hooks/useDeals';
import { useCartStore } from '../store/useCartStore';
import { useUserProfileStore } from '../store/useUserProfileStore';
import { useSettingsStore } from '../store/useSettingsStore';
import OptimizedImage from '../components/ui/OptimizedImage';
import type { MenuItem, Variant } from '../types/menu';
import type { DealItem } from '../types/deals';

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
    const [cookingPref, setCookingPref] = useState('medium');

    const isFavorite = activeItem && profile?.favorites?.includes(activeItem.id);
    const isStoreClosed = settings?.isOpen === false;
    const isOutOfStock = activeItem ? (activeItem.isDeal ? !activeItem.isActive : activeItem.isAvailable === false) : false;

    const isDineInOff = settings?.orderMethods?.dineIn === false;
    const isCounterOff = settings?.orderMethods?.counter === false;
    const isTableInvalid = tableNumber ? (isCounterOrder ? isCounterOff : (!isTableActive || isDineInOff)) : false;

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
                setActiveItem({ ...foundProduct, isDeal: false });
                return;
            }

            // Find in deals
            const foundDeal = deals.find(d => d.title.toLowerCase().replace(/\s+/g, '-') === productSlug);
            if (foundDeal) {
                setActiveItem({ ...foundDeal, isDeal: true, isAvailable: foundDeal.isActive });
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

        // If it has variants but none selected (shouldn't happen with useEffect but for safety)
        if (activeItem.variants && activeItem.variants.length > 0 && !selectedVariant) {
            alert("Please select a variant");
            return;
        }

        setIsAdded(true);
        let notes = "";
        if (activeItem.cookingOptions && activeItem.cookingOptions.length > 0) {
            notes = `Cooking Preference: ${cookingPref}`;
        }

        addItem({
            id: activeItem.id,
            title: activeItem.title,
            price: selectedVariant ? selectedVariant.price : activeItem.price,
            imageUrl: activeItem.imageUrl,
            description: activeItem.description,
            category: activeItem.isDeal ? 'deals' : activeItem.category,
            isAvailable: true,
            variants: activeItem.variants,
            dealItems: activeItem.isDeal ? activeItem.items : undefined
        } as any, quantity, selectedVariant || undefined, notes);

        setTimeout(() => setIsAdded(false), 2000);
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
                    <span className="material-symbols-outlined text-muted text-6xl mb-4">search_off</span>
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


                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-start">
                        {/* Product Image */}
                        <div className="relative">
                            <div className="aspect-[4/3] rounded-3xl overflow-hidden border border-dark/10 shadow-2xl relative group bg-surface">
                                <OptimizedImage
                                    src={activeItem.imageUrl}
                                    alt={activeItem.title}
                                    className={`w-full h-full transform transition-transform duration-700 group-hover:scale-105 ${isOutOfStock ? 'grayscale opacity-70' : ''}`}
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-60"></div>

                                {isOutOfStock && (
                                    <div className="absolute inset-0 flex items-center justify-center z-10">
                                        <div className="px-8 py-3 bg-danger text-white font-black uppercase tracking-[0.2em] rounded-full shadow-danger/40 animate-pulse border-2 border-white/20">
                                            Out of Stock
                                        </div>
                                    </div>
                                )}

                                <div className="absolute top-6 right-6 z-10">
                                    <button
                                        className={`size-12 backdrop-blur-md rounded-full flex items-center justify-center transition-all border border-dark/10 shadow-lg cursor-pointer ${isFavorite ? 'bg-primary text-white hover:bg-primary-light' : 'bg-white/40 text-main hover:bg-primary hover:text-white hover:border-primary'}`}
                                        onClick={handleToggleFavorite}
                                    >
                                        <span className={`material-symbols-outlined ${isFavorite ? 'fill-current' : ''}`}>
                                            {isFavorite ? 'favorite' : 'favorite_border'}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Product Details */}
                        <div className="flex flex-col h-full">
                            <div className="mb-8 border-b border-white/10 pb-8">
                                <div className="flex flex-col md:flex-row md:items-start justify-between mb-4 gap-4">
                                    <div>
                                        {activeItem.isDeal && (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-[10px] font-black text-primary uppercase tracking-[0.2em] mb-3">
                                                Master Bundle Deal
                                            </span>
                                        )}
                                        <h1 className={`text-4xl md:text-5xl font-black text-main tracking-tight leading-tight ${isOutOfStock ? 'text-muted/50' : ''}`}>{activeItem.title}</h1>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <div className="flex items-center gap-3">
                                            {activeItem.isDeal && activeItem.originalPrice && activeItem.originalPrice > activeItem.price && (
                                                <span className="text-xl text-muted line-through font-bold">{activeItem.originalPrice.toFixed(0)}</span>
                                            )}
                                            <span className={`text-2xl md:text-4xl font-black ${isOutOfStock ? 'text-muted' : 'text-primary'}`}>
                                                {selectedVariant ? selectedVariant.price.toFixed(0) : activeItem.price.toFixed(0)}
                                            </span>
                                        </div>
                                        {activeItem.isDeal && activeItem.originalPrice && (
                                            <span className="text-[10px] font-bold text-green-500 uppercase tracking-widest mt-1">
                                                You Save {(activeItem.originalPrice - activeItem.price).toFixed(0)}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Tags */}
                                {activeItem.tags && activeItem.tags.length > 0 && (
                                    <div className="flex flex-wrap gap-3 mb-6">
                                        {activeItem.tags.map((tag, i) => (
                                            <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-dark/10 bg-dark/5 text-xs font-bold text-body uppercase tracking-wider hover:bg-primary/20 hover:text-primary transition-colors cursor-default">
                                                <span className="material-symbols-outlined text-sm">label</span> {tag}
                                            </span>
                                        ))}
                                    </div>
                                )}

                                <p className="text-muted text-lg leading-relaxed font-light mb-8">
                                    {activeItem.description}
                                </p>

                                {/* Bundle Items Breakdown (FOR DEALS ONLY) */}
                                {activeItem.isDeal && activeItem.items && (
                                    <div className="bg-primary/5 rounded-3xl p-6 border border-primary/10">
                                        <h3 className="text-main font-black text-sm uppercase tracking-[0.2em] mb-6 flex items-center gap-3">
                                            <span className="material-symbols-outlined text-primary">inventory_2</span>
                                            Included in this Bundle
                                        </h3>
                                        <div className="grid grid-cols-1 gap-4">
                                            {activeItem.items.map((bItem, idx) => {
                                                const productInfo = products.find(p => p.id === bItem.productId);
                                                return (
                                                    <div key={idx} className="flex items-center justify-between p-4 bg-surface rounded-2xl border border-dark/10 group hover:border-primary/30 transition-all shadow-sm">
                                                        <div className="flex items-center gap-4">
                                                            {/* Product Image Thumbnail */}
                                                            <div className="size-14 rounded-xl overflow-hidden bg-dark/5 border border-dark/10 shrink-0">
                                                                <OptimizedImage
                                                                    src={productInfo?.imageUrl || ''}
                                                                    alt={bItem.productTitle}
                                                                    className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                                                                />
                                                            </div>
                                                            <div>
                                                                <p className="text-sm font-bold text-main group-hover:text-primary transition-colors">{bItem.productTitle}</p>
                                                                <div className="flex items-center gap-2 mt-0.5">
                                                                    {bItem.variantLabel && (
                                                                        <span className="text-[9px] font-bold text-muted uppercase tracking-widest bg-dark/5 px-2 py-0.5 rounded-sm">{bItem.variantLabel}</span>
                                                                    )}
                                                                    {bItem.isFree && (
                                                                        <span className="text-[8px] font-black text-green-500 uppercase tracking-widest bg-green-500/10 px-2 py-0.5 rounded-sm">Free Bonus</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-4">
                                                            {!bItem.isFree && (
                                                                <div className="text-[10px] font-mono text-muted line-through">
                                                                    {(bItem.price * bItem.quantity).toFixed(2)}
                                                                </div>
                                                            )}
                                                            <div className="h-8 px-3 rounded-lg bg-dark/5 border border-dark/10 flex items-center justify-center text-xs font-black text-primary">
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

                            {/* Ingredients, Variants & Options */}
                            <div className="mb-8 space-y-6">
                                {/* Variants Selection */}
                                {!activeItem.isDeal && activeItem.variants && activeItem.variants.length > 0 && (
                                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                        <h3 className="text-main font-bold text-lg mb-4 flex items-center gap-2 italic uppercase">
                                            <span className="material-symbols-outlined text-primary">straighten</span> Select Size / Type
                                        </h3>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {activeItem.variants.map((variant) => (
                                                <label
                                                    key={variant.id}
                                                    className={`relative flex items-center justify-between p-4 rounded-2xl border transition-all duration-300 group cursor-pointer ${!variant.isAvailable
                                                        ? 'opacity-40 grayscale cursor-not-allowed bg-dark/5 border-white/5'
                                                        : selectedVariant?.id === variant.id
                                                            ? 'bg-primary/10 border-primary shadow-[0_0_20px_rgba(212,175,55,0.1)]'
                                                            : 'bg-surface border-white/5 hover:border-primary/50'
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
                                                        <span className={`font-bold uppercase tracking-widest text-[11px] transition-colors ${selectedVariant?.id === variant.id ? 'text-primary' : 'text-main'}`}>
                                                            {variant.label}
                                                        </span>
                                                        {!variant.isAvailable && (
                                                            <span className="text-[8px] font-black text-red-500 uppercase mt-0.5 tracking-tighter">Out of Stock</span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <span className={`font-mono font-bold text-sm ${selectedVariant?.id === variant.id ? 'text-primary' : 'text-muted'}`}>
                                                            {variant.price.toFixed(0)}
                                                        </span>
                                                        <div className={`size-4 rounded-full border flex items-center justify-center transition-all ${selectedVariant?.id === variant.id
                                                            ? 'bg-primary border-primary'
                                                            : 'border-white/20'
                                                            }`}>
                                                            {selectedVariant?.id === variant.id && (
                                                                <span className="material-symbols-outlined text-[10px] text-black font-bold">check</span>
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
                                    <div>
                                        <h3 className="text-main font-bold text-lg mb-4 flex items-center gap-2">
                                            <span className="material-symbols-outlined text-primary">skillet</span> Ingredients
                                        </h3>
                                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm text-body">
                                            {activeItem.ingredients.map((ingredient, i) => (
                                                <li key={i} className="flex items-center gap-3 p-3 rounded-2xl bg-surface border border-dark/5">
                                                    <span className="size-2 rounded-full bg-primary flex-shrink-0"></span>
                                                    {ingredient}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                {/* Cooking Preference */}
                                {!activeItem.isDeal && activeItem.cookingOptions && activeItem.cookingOptions.length > 0 && (
                                    <div>
                                        <h3 className="text-main font-bold text-lg mb-3">Cooking Preference</h3>
                                        <div className="flex flex-wrap gap-2">
                                            {activeItem.cookingOptions.map((option) => (
                                                <label key={option} className={`cursor-pointer ${isOutOfStock ? 'pointer-events-none opacity-50' : ''}`}>
                                                    <input
                                                        type="radio"
                                                        name="cooking_pref"
                                                        value={option}
                                                        disabled={isOutOfStock}
                                                        checked={cookingPref === option}
                                                        onChange={(e) => setCookingPref(e.target.value)}
                                                        className="peer sr-only"
                                                    />
                                                    <div className="px-5 py-2.5 rounded-full border border-dark/10 bg-surface text-muted text-sm font-medium hover:border-primary peer-checked:bg-primary peer-checked:text-white peer-checked:border-primary transition-all">
                                                        {option}
                                                    </div>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Add to Cart Area */}
                            <div className={`mt-auto bg-surface rounded-[2.5rem] p-6 md:p-8 border border-dark/10 shadow-2xl relative overflow-hidden ${(isOutOfStock || isStoreClosed || isTableInvalid) ? 'opacity-50 grayscale pointer-events-none' : ''}`}>
                                <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>
                                <div className="relative z-10 flex flex-col sm:flex-row gap-4 md:gap-6">
                                    {/* Quantity Selector */}
                                    <div className="flex items-center justify-between bg-dark rounded-full border border-dark/10 h-20 w-full sm:w-56 px-4 shrink-0">
                                        <button
                                            disabled={isOutOfStock || isTableInvalid}
                                            onClick={() => setQuantity(Math.max(1, quantity - 1))}
                                            className="size-14 flex items-center justify-center text-muted hover:text-primary transition-colors active:scale-90 cursor-pointer disabled:cursor-not-allowed"
                                        >
                                            <span className="material-symbols-outlined text-2xl font-black">remove</span>
                                        </button>
                                        <input
                                            type="number"
                                            disabled={isOutOfStock || isTableInvalid}
                                            value={quantity}
                                            onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                                            className="w-16 bg-transparent border-none text-center text-main font-black focus:ring-0 p-0 text-2xl disabled:cursor-not-allowed"
                                        />
                                        <button
                                            disabled={isOutOfStock || isTableInvalid}
                                            onClick={() => setQuantity(quantity + 1)}
                                            className="size-14 flex items-center justify-center text-muted hover:text-primary transition-colors active:scale-90 cursor-pointer disabled:cursor-not-allowed"
                                        >
                                            <span className="material-symbols-outlined text-2xl font-black">add</span>
                                        </button>
                                    </div>

                                    {/* Add to Cart Button */}
                                    <button
                                        disabled={isOutOfStock || isAdded || isStoreClosed || isTableInvalid}
                                        onClick={handleAddToCart}
                                        className={`w-full sm:flex-1 h-20 font-black uppercase tracking-[0.2em] text-sm rounded-full flex items-center justify-center gap-4 transition-all duration-300 shadow-xl relative overflow-hidden ${isOutOfStock || isStoreClosed || isTableInvalid
                                            ? 'bg-dark/20 text-muted cursor-not-allowed shadow-none'
                                            : isAdded
                                                ? 'bg-primary text-white scale-105 animate-pop shadow-primary/30'
                                                : 'bg-gradient-to-r from-primary to-primary-light text-white shadow-primary/20 hover:shadow-primary/40 cursor-pointer active:scale-95'
                                            }`}
                                    >
                                        <span className="text-sm md:text-base">
                                            {isStoreClosed ? 'Store Closed' : isOutOfStock ? 'Out of Stock' : isTableInvalid ? (isCounterOrder ? 'Counter OFF' : 'Table OFF') : isAdded ? 'Added to Cart!' : 'Add to Order'}
                                        </span>
                                        {!isAdded && !isStoreClosed && !isOutOfStock && !isTableInvalid && (
                                            <div className="bg-white/20 rounded-full p-2 shrink-0">
                                                <span className="material-symbols-outlined text-2xl block">shopping_cart</span>
                                            </div>
                                        )}
                                        {isAdded && <span className="material-symbols-outlined text-2xl animate-success-check shrink-0">check_circle</span>}
                                        {isAdded && <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]"></div>}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Perfect Pairings */}
                    {recommendations.length > 0 && (
                        <div className="mt-20 md:mt-24 pt-12 border-t border-white/10">
                            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
                                <div className="max-w-xl">
                                    <h2 className="text-2xl md:text-3xl font-bold text-main mb-2">Perfect Pairings</h2>
                                    <p className="text-muted text-sm leading-relaxed">Complete your dining experience with these recommendations.</p>
                                </div>
                                <Link to="/menu" className="inline-flex items-center gap-2 text-primary hover:text-white text-xs font-black uppercase tracking-widest transition-all cursor-pointer group whitespace-nowrap bg-primary/10 sm:bg-transparent px-4 py-2 sm:p-0 rounded-full border border-primary/20 sm:border-0 w-fit">
                                    View Full Menu
                                    <span className="material-symbols-outlined text-lg group-hover:translate-x-1 transition-transform">arrow_forward</span>
                                </Link>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                                {recommendations.map((item) => (
                                    <Link key={item.id} to={`/menu/${item.title.toLowerCase().replace(/\s+/g, '-')}`} className="group bg-surface rounded-3xl overflow-hidden border border-white/5 hover:border-primary/40 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 flex flex-col cursor-pointer">
                                        <div className="aspect-[16/10] overflow-hidden relative">
                                            <OptimizedImage
                                                src={item.imageUrl}
                                                alt={item.title}
                                                className="w-full h-full transition-transform duration-700 group-hover:scale-110"
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-80 group-hover:opacity-60 transition-opacity"></div>
                                        </div>
                                        <div className="p-5 flex flex-col flex-1">
                                            <div className="flex justify-between items-start gap-3 mb-2">
                                                <h3 className="text-lg font-bold text-main group-hover:text-primary transition-colors truncate flex-1 min-w-0">{item.title}</h3>
                                                <span className="text-primary font-bold text-lg shrink-0">{item.variants && item.variants.length > 0 ? Math.min(...item.variants.map(v => v.price)) + '+' : item.price}</span>
                                            </div>
                                            <p className="text-muted text-xs leading-relaxed mb-4 flex-1 line-clamp-2">{item.description}</p>
                                            <button className="w-full py-2.5 rounded-full border border-dark/10 text-main text-xs font-bold hover:bg-primary hover:text-white hover:border-primary transition-all bg-dark/5 group-hover:bg-primary group-hover:text-white cursor-pointer">
                                                View Details
                                            </button>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
