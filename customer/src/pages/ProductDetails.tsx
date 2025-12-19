import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMenu } from '../hooks/useMenu';
import { useCartStore } from '../store/useCartStore';
import { useUserProfileStore } from '../store/useUserProfileStore';
import type { MenuItem } from '../types/menu';

// Extended type to handle optional fields that might be in the DB but not in the core type yet
interface ExtendedMenuItem extends MenuItem {
    ingredients?: string[];
    cookingOptions?: string[];
}

export default function ProductDetails() {
    const { productSlug } = useParams();
    const { data: products = [], isLoading: productsLoading, error: productsError } = useMenu();
    const addItem = useCartStore(state => state.addItem);
    const { profile, toggleFavorite } = useUserProfileStore();

    const [quantity, setQuantity] = useState(1);
    const [activeProduct, setActiveProduct] = useState<ExtendedMenuItem | null>(null);
    const [cookingPref, setCookingPref] = useState('medium');

    const isFavorite = activeProduct && profile?.favorites?.includes(activeProduct.id);

    const handleToggleFavorite = () => {
        if (!activeProduct) return;
        if (!profile) {
            alert("Please login to save favorites");
            return;
        }
        toggleFavorite(activeProduct.id);
    };

    useEffect(() => {
        if (products.length > 0 && productSlug) {
            // Find product by slug (title match)
            // Using a simple slugification: lowercase and dashes for spaces
            const found = products.find(p => p.title.toLowerCase().replace(/\s+/g, '-') === productSlug);
            setActiveProduct(found || null);
        }
    }, [products, productSlug]);

    const handleAddToCart = () => {
        if (!activeProduct) return;

        let notes = "";
        if (activeProduct.cookingOptions && activeProduct.cookingOptions.length > 0) {
            notes = `Cooking Preference: ${cookingPref}`;
        }

        addItem(activeProduct, quantity, notes);
    };

    if (productsLoading) {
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
                    <h2 className="text-2xl font-bold text-white mb-2">Error Loading Product</h2>
                    <p className="text-gray-400 mb-6">{productsError.message}</p>
                    <Link to="/menu" className="bg-primary text-black px-6 py-2 rounded-full font-bold hover:bg-white transition-colors">
                        Back to Menu
                    </Link>
                </div>
            </div>
        );
    }

    if (!activeProduct) {
        return (
            <div className="min-h-screen bg-dark w-full flex items-center justify-center text-center p-4">
                <div className="max-w-md">
                    <span className="material-symbols-outlined text-gray-500 text-6xl mb-4">search_off</span>
                    <h2 className="text-2xl font-bold text-white mb-2">Product Not Found</h2>
                    <p className="text-gray-400 mb-6">We couldn't find the dish you're looking for.</p>
                    <Link to="/menu" className="bg-primary text-black px-6 py-2 rounded-full font-bold hover:bg-white transition-colors">
                        Back to Menu
                    </Link>
                </div>
            </div>
        );
    }

    // Get recommendations (items from same category, excluding current)
    const recommendations = products
        .filter(p => p.category === activeProduct.category && p.id !== activeProduct.id)
        .slice(0, 3);

    return (
        <div className="flex flex-1 relative w-full">
            <main className="flex-1 flex flex-col w-full bg-dark">
                <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-12 md:py-16">


                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-start">
                        {/* Product Image */}
                        <div className="relative">
                            <div className="aspect-[4/3] rounded-3xl overflow-hidden border border-white/10 shadow-2xl relative group bg-surface">
                                <div
                                    className="w-full h-full bg-cover bg-center transform transition-transform duration-700 group-hover:scale-105"
                                    style={{ backgroundImage: `url("${activeProduct.imageUrl}")` }}
                                ></div>
                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-60"></div>
                                <div className="absolute top-6 right-6 z-10">
                                    <button
                                        className={`size-12 backdrop-blur-md rounded-full flex items-center justify-center transition-all border border-white/10 shadow-lg cursor-pointer ${isFavorite ? 'bg-primary text-black hover:bg-white' : 'bg-black/40 text-white hover:bg-primary hover:text-black hover:border-primary'}`}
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
                                    <h1 className="text-4xl md:text-5xl font-black text-white tracking-tight leading-tight">{activeProduct.title}</h1>
                                    <div className="flex items-center gap-2">
                                        <span className="text-3xl font-bold text-primary">${activeProduct.price}</span>
                                    </div>
                                </div>

                                {/* Tags */}
                                {activeProduct.tags && activeProduct.tags.length > 0 && (
                                    <div className="flex flex-wrap gap-3 mb-6">
                                        {activeProduct.tags.map((tag, i) => (
                                            <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/10 bg-white/5 text-xs font-bold text-gray-300 uppercase tracking-wider hover:bg-primary/20 hover:text-primary transition-colors cursor-default">
                                                <span className="material-symbols-outlined text-sm">label</span> {tag}
                                            </span>
                                        ))}
                                    </div>
                                )}

                                <p className="text-gray-400 text-lg leading-relaxed font-light">
                                    {activeProduct.description}
                                </p>
                            </div>

                            {/* Ingredients & Options (Conditional) */}
                            {((activeProduct.ingredients && activeProduct.ingredients.length > 0) || (activeProduct.cookingOptions && activeProduct.cookingOptions.length > 0)) && (
                                <div className="mb-8 space-y-6">

                                    {/* Ingredients */}
                                    {activeProduct.ingredients && activeProduct.ingredients.length > 0 && (
                                        <div>
                                            <h3 className="text-white font-bold text-lg mb-4 flex items-center gap-2">
                                                <span className="material-symbols-outlined text-primary">skillet</span> Ingredients
                                            </h3>
                                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm text-gray-400">
                                                {activeProduct.ingredients.map((ingredient, i) => (
                                                    <li key={i} className="flex items-center gap-3 p-3 rounded-2xl bg-surface border border-white/5">
                                                        <span className="size-2 rounded-full bg-primary flex-shrink-0"></span>
                                                        {ingredient}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {/* Cooking Preference */}
                                    {activeProduct.cookingOptions && activeProduct.cookingOptions.length > 0 && (
                                        <div>
                                            <h3 className="text-white font-bold text-lg mb-3">Cooking Preference</h3>
                                            <div className="flex flex-wrap gap-2">
                                                {activeProduct.cookingOptions.map((option) => (
                                                    <label key={option} className="cursor-pointer">
                                                        <input
                                                            type="radio"
                                                            name="cooking_pref"
                                                            value={option}
                                                            checked={cookingPref === option}
                                                            onChange={(e) => setCookingPref(e.target.value)}
                                                            className="peer sr-only"
                                                        />
                                                        <div className="px-5 py-2.5 rounded-full border border-white/10 bg-surface text-gray-400 text-sm font-medium hover:border-primary peer-checked:bg-primary peer-checked:text-black peer-checked:border-primary transition-all">
                                                            {option}
                                                        </div>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Add to Cart */}
                            <div className="mt-auto bg-surface rounded-3xl p-6 border border-white/10 shadow-2xl relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl pointer-events-none -mr-10 -mt-10"></div>
                                <div className="relative z-10 flex flex-col sm:flex-row gap-4">
                                    {/* Quantity Selector */}
                                    <div className="flex items-center bg-dark rounded-full border border-white/10 h-14 w-full sm:w-auto px-1">
                                        <button
                                            onClick={() => setQuantity(Math.max(1, quantity - 1))}
                                            className="w-12 h-full flex items-center justify-center text-gray-400 hover:text-primary transition-colors active:scale-90 cursor-pointer"
                                        >
                                            <span className="material-symbols-outlined text-lg">remove</span>
                                        </button>
                                        <input
                                            type="number"
                                            value={quantity}
                                            onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                                            className="w-12 bg-transparent border-none text-center text-white font-bold focus:ring-0 p-0 text-lg"
                                        />
                                        <button
                                            onClick={() => setQuantity(quantity + 1)}
                                            className="w-12 h-full flex items-center justify-center text-gray-400 hover:text-primary transition-colors active:scale-90 cursor-pointer"
                                        >
                                            <span className="material-symbols-outlined text-lg">add</span>
                                        </button>
                                    </div>

                                    {/* Add to Cart Button */}
                                    <button
                                        onClick={handleAddToCart}
                                        className="flex-1 h-14 bg-gradient-to-r from-primary to-primary-light hover:from-primary-light hover:to-primary text-black font-bold text-lg rounded-full flex items-center justify-center gap-3 transition-all shadow-[0_0_20px_rgba(212,175,55,0.2)] hover:shadow-[0_0_30px_rgba(212,175,55,0.4)] transform hover:-translate-y-0.5 cursor-pointer"
                                    >
                                        Add to Order
                                        <span className="bg-black/10 rounded-full p-1">
                                            <span className="material-symbols-outlined text-xl block">shopping_cart</span>
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Perfect Pairings */}
                    {recommendations.length > 0 && (
                        <div className="mt-24 pt-12 border-t border-white/10">
                            <div className="flex items-end justify-between mb-8">
                                <div>
                                    <h2 className="text-2xl md:text-3xl font-bold text-white mb-2">Perfect Pairings</h2>
                                    <p className="text-gray-400 text-sm">Complete your dining experience with these recommendations.</p>
                                </div>
                                <Link to="/menu" className="text-primary hover:text-white text-sm font-bold flex items-center gap-1 transition-colors cursor-pointer">
                                    View Full Menu <span className="material-symbols-outlined text-lg">arrow_forward</span>
                                </Link>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                                {recommendations.map((item) => (
                                    <Link key={item.id} to={`/menu/${item.title.toLowerCase().replace(/\s+/g, '-')}`} className="group bg-surface rounded-3xl overflow-hidden border border-white/5 hover:border-primary/40 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 flex flex-col cursor-pointer">
                                        <div className="aspect-[16/10] overflow-hidden relative">
                                            <div
                                                className="w-full h-full bg-cover bg-center transition-transform duration-700 group-hover:scale-110"
                                                style={{ backgroundImage: `url("${item.imageUrl}")` }}
                                            ></div>
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-80 group-hover:opacity-60 transition-opacity"></div>
                                        </div>
                                        <div className="p-5 flex flex-col flex-1">
                                            <div className="flex justify-between items-start mb-2">
                                                <h3 className="text-lg font-bold text-white group-hover:text-primary transition-colors">{item.title}</h3>
                                                <span className="text-primary font-bold text-lg">${item.price}</span>
                                            </div>
                                            <p className="text-gray-400 text-xs leading-relaxed mb-4 flex-1 line-clamp-2">{item.description}</p>
                                            <button className="w-full py-2.5 rounded-full border border-white/10 text-white text-xs font-bold hover:bg-primary hover:text-black hover:border-primary transition-all bg-white/5 group-hover:bg-primary group-hover:text-black cursor-pointer">
                                                View Details
                                            </button>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Dietary Information */}
                <div className="w-full bg-[#0a0a0a] border-t border-white/5 py-12 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-primary/5 rounded-full blur-[80px] pointer-events-none"></div>
                    <div className="max-w-4xl mx-auto px-4 text-center relative z-10">
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-primary text-sm font-bold mb-4">
                            <span className="material-symbols-outlined text-lg">info</span> Dietary Information
                        </div>
                        <p className="text-gray-400 mb-6 max-w-2xl mx-auto text-base leading-relaxed">
                            Our kitchen handles nuts, gluten, and dairy. While we take every precaution to prevent cross-contamination, we cannot guarantee that any item is completely allergen-free.
                        </p>
                        <a href="#" className="text-white hover:text-primary underline decoration-white/20 hover:decoration-primary underline-offset-4 transition-colors text-sm cursor-pointer">
                            View Full Allergen Guide
                        </a>
                    </div>
                </div>
            </main>
        </div>
    );
}
