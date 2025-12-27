import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useMenu } from '../hooks/useMenu';
import { useDeals } from '../hooks/useDeals';
import { useCategories } from '../hooks/useCategories';
import { useCartStore } from '../store/useCartStore';
import MenuHero from '../components/modules/menu/MenuHero';
import MenuFilters from '../components/modules/menu/MenuFilters';
import MenuItemCard from '../components/modules/menu/MenuItemCard';
import DealCard from '../components/modules/menu/DealCard';
import MenuSkeleton from '../components/modules/menu/MenuSkeleton';
import MenuEmptyState from '../components/modules/menu/MenuEmptyState';
import { useSettingsStore } from '../store/useSettingsStore';

export default function Menu() {
    const location = useLocation();
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const tableToken = params.get('t');
        const kioskToken = params.get('kiosk');

        if (tableToken) {
            try {
                const decoded = atob(tableToken);
                if (decoded.startsWith('hs-table-')) {
                    const tableNum = decoded.replace('hs-table-', '');
                    useCartStore.getState().setTableNumber(tableNum);
                    useCartStore.getState().setIsCounterOrder(false);
                }
            } catch (err) {
                console.error("Invalid Table QR Token", err);
            }
        } else if (kioskToken) {
            try {
                const decoded = atob(kioskToken);
                if (decoded === 'hs-counter') {
                    useCartStore.getState().setTableNumber('Counter');
                    useCartStore.getState().setIsCounterOrder(true);
                }
            } catch (err) {
                console.error("Invalid Kiosk QR Token", err);
            }
        }
    }, [location.search]);

    const { data: products = [], isLoading: productsLoading, error: productsError } = useMenu();
    const { data: deals = [], isLoading: dealsLoading } = useDeals();
    const { data: categories = [], isLoading: categoriesLoading, error: categoriesError } = useCategories();
    const addItem = useCartStore(state => state.addItem);
    const { settings } = useSettingsStore();
    const [activeCategory, setActiveCategory] = useState("all");

    const isLoading = productsLoading || categoriesLoading || dealsLoading;
    const error = productsError || categoriesError;

    const showSkeleton = isLoading && products.length === 0 && deals.length === 0;

    if (showSkeleton) {
        return <MenuSkeleton />;
    }

    if (error) {
        return (
            <div className="min-h-screen bg-dark w-full flex items-center justify-center text-center p-4">
                <div className="max-w-md">
                    <span className="material-symbols-outlined text-red-500 text-6xl mb-4">error</span>
                    <h2 className="text-2xl font-bold text-main mb-2">Failed to load menu</h2>
                    <p className="text-muted mb-6">{error.message}</p>
                    <button onClick={() => window.location.reload()} className="bg-primary text-white px-8 py-3 rounded-xl font-bold hover:bg-primary-light transition-all shadow-lg shadow-primary/20 cursor-pointer">
                        Try Again
                    </button>
                </div>
            </div>
        );
    }

    // Filter Logic
    // If activeCategory is 'all', we show all sections (filtered by their specific IDs below)
    // If activeCategory is specific, we only show that section
    const showSection = (catId: string) => activeCategory === 'all' || activeCategory === catId;

    // Empty State Calculation
    const activeCategoryData = categories.find(c => c.id === activeCategory);
    const hasProductsInActive = activeCategory === 'all'
        ? products.length > 0
        : products.some(p => p.category === activeCategory);
    const hasDealsInActive = (activeCategory === 'all' || activeCategory === 'deals') && deals.length > 0;

    const showEmptyState = !isLoading && !hasProductsInActive && !hasDealsInActive;

    return (
        <div className="w-full bg-dark">
            <MenuHero />

            <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-12 md:py-20 relative z-20 -mt-10">
                <MenuFilters
                    categories={categories}
                    activeCategory={activeCategory}
                    onCategoryChange={setActiveCategory}
                    hasDeals={deals.length > 0}
                />

                {/* Deals Section */}
                {deals.length > 0 && (activeCategory === 'all' || activeCategory === 'deals') && (
                    <div className="mb-24 animate-in fade-in slide-in-from-bottom-8 duration-700">
                        <SectionHeader title="Master Deals" />
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
                            {deals.map((deal) => (
                                <DealCard key={deal.id} deal={deal} />
                            ))}
                        </div>
                    </div>
                )}

                {/* Empty State */}
                {showEmptyState && (
                    <MenuEmptyState
                        categoryLabel={activeCategory !== 'all' ? (activeCategoryData?.label || 'Deals') : undefined}
                        onReset={activeCategory !== 'all' ? () => setActiveCategory('all') : undefined}
                    />
                )}

                {/* Dynamic Category Sections */}
                {categories.map((category) => {
                    if (!showSection(category.id)) return null;

                    const categoryProducts = products.filter(p => p.category === category.id);
                    if (categoryProducts.length === 0) return null;

                    return (
                        <div key={category.id} className="mb-24 animate-in fade-in slide-in-from-bottom-8 duration-700">
                            <SectionHeader title={category.label} />
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                                {categoryProducts.map((item) => (
                                    <MenuItemCard
                                        key={item.id}
                                        id={item.id}
                                        title={item.title}
                                        price={item.price}
                                        description={item.description}
                                        image={item.imageUrl}
                                        badge={item.tags && item.tags.length > 0 ? item.tags[0] : undefined}
                                        isAvailable={item.isAvailable}
                                        variants={item.variants}
                                        onAdd={(variant) => {
                                            if (settings && !settings.isOpen) {
                                                alert("Sorry, we are currently closed.");
                                                return;
                                            }
                                            addItem(item, 1, variant);
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Quality & Support Section */}
            <div className="w-full bg-surface border-t border-dark/5 py-24 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-primary/5 rounded-full blur-[100px] pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-primary/5 rounded-full blur-[100px] pointer-events-none"></div>

                <div className="max-w-5xl mx-auto px-6 relative z-10">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                        <div className="flex flex-col gap-6 text-center lg:text-left">
                            <span className="text-primary font-bold uppercase tracking-[0.3em] text-xs">Quality & Satisfaction</span>
                            <h2 className="text-3xl md:text-5xl font-bold text-main leading-tight">Your Health and Taste, Our Top Priority</h2>
                            <p className="text-muted text-lg leading-relaxed">
                                At {settings?.restaurantName || 'Hafiz Sons'}, we use 100% Halal and fresh ingredients. If you have specific allergies, dietary requirements, or want to customize your meal, we are just a call away.
                            </p>
                            <div className="flex flex-wrap gap-4 justify-center lg:justify-start">
                                {settings?.phone && (
                                    <a
                                        href={`tel:${settings.phone}`}
                                        className="inline-flex items-center justify-center px-8 py-4 rounded-full bg-primary text-white font-bold hover:bg-primary-light transition-all shadow-xl shadow-primary/20 cursor-pointer gap-3 group"
                                    >
                                        <span className="material-symbols-outlined group-hover:rotate-12 transition-transform">call</span>
                                        Order Assistance
                                    </a>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            {[
                                { icon: 'verified', title: '100% Halal', desc: 'Certified sourcing' },
                                { icon: 'eco', title: 'Always Fresh', desc: 'Daily ingredients' },
                                { icon: 'skillet', title: 'Hygenic', desc: 'Standard kitchen' },
                                { icon: 'support_agent', title: 'Support', desc: 'For all allergies' }
                            ].map((item, idx) => (
                                <div key={idx} className="bg-darker/50 border border-dark/5 p-6 rounded-[2rem] flex flex-col gap-3 hover:border-primary/30 transition-all group">
                                    <span className="material-symbols-outlined text-primary text-3xl group-hover:scale-110 transition-transform">{item.icon}</span>
                                    <h4 className="font-bold text-main text-sm">{item.title}</h4>
                                    <p className="text-muted text-xs leading-relaxed">{item.desc}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function SectionHeader({ title }: { title: string }) {
    return (
        <div className="flex items-center gap-6 mb-12 border-b border-white/5 pb-8 overflow-hidden">
            <h2 className="text-4xl md:text-6xl font-black text-main tracking-tighter uppercase italic shrink-0 whitespace-nowrap">{title}</h2>
            <div className="flex-1 h-px bg-gradient-to-r from-primary/30 via-white/5 to-transparent"></div>
            <div className="size-2 rounded-full bg-primary/40 shadow-[0_0_15px_rgba(212,175,55,0.4)] hidden md:block"></div>
        </div>
    );
}
