import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useMenu } from '../hooks/useMenu';
import { useDeals } from '../hooks/useDeals';
import { useCategories } from '../hooks/useCategories';
import { useCartStore } from '../store/useCartStore';
import { AlertCircle } from 'lucide-react';
import MenuHero from '../components/modules/menu/MenuHero';
import MenuFilters from '../components/modules/menu/MenuFilters';
import MenuItemCard from '../components/modules/menu/MenuItemCard';
import DealCard from '../components/modules/menu/DealCard';
import MenuSkeleton from '../components/modules/menu/MenuSkeleton';
import MenuEmptyState from '../components/modules/menu/MenuEmptyState';
import { useSettingsStore } from '../store/useSettingsStore';
import { useBranchStore } from '../store/useBranchStore';
import { useConfig } from '../context/ConfigContext';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';

export default function Menu() {
    const { features } = useConfig();
    const menuGridMode = features?.menuGridMode || false;
    const [layout, setLayout] = useState<'list' | 'grid' | 'table'>(menuGridMode ? 'grid' : 'list');

    // Sync layout with config if it changes
    useEffect(() => {
        setLayout(menuGridMode ? 'grid' : 'list');
    }, [menuGridMode]);

    const location = useLocation();
    const [searchTerm, setSearchTerm] = useState("");
    const [activeCategory, setActiveCategory] = useState("all");
    const { branches, setSelectedBranch, selectedBranch } = useBranchStore();


    // Read search param from URL (from bottom nav search)
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const searchQuery = params.get('search');
        if (searchQuery) {
            setSearchTerm(searchQuery);
            setActiveCategory('all');
        }
    }, [location.search]);

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const tableToken = params.get('t');
        const kioskToken = params.get('kiosk');
        const urlBranchId = params.get('bid'); // Direct branch ID from URL
        const urlBranchName = params.get('branch'); // Direct branch name from URL

        if (tableToken) {
            try {
                const decoded = atob(tableToken);
                if (decoded.startsWith('hs-table-')) {
                    const withoutPrefix = decoded.replace('hs-table-', '');
                    let tableNum = withoutPrefix;
                    let tokenBranchId: string | null = urlBranchId;

                    const branchIndex = withoutPrefix.indexOf('-branch-');
                    if (branchIndex !== -1) {
                        tableNum = withoutPrefix.substring(0, branchIndex);
                        const extractedId = withoutPrefix.substring(branchIndex + '-branch-'.length);
                        if (!tokenBranchId) tokenBranchId = extractedId;
                    }

                    useCartStore.getState().setTableNumber(tableNum);
                    useCartStore.getState().setIsCounterOrder(false);
                    useBranchStore.getState().setIsBranchLocked(true);

                    // Branch Detection from URL
                    const detectBranch = async () => {
                        try {
                            const targetId = tokenBranchId || urlBranchId;
                            if (targetId) {
                                const success = await useBranchStore.getState().detectAndSetBranchFromId(targetId, urlBranchName);
                                if (success) return;
                            }

                            // Fallback to table data query
                            const q = query(collection(db, 'tables'), where('number', '==', tableNum), limit(1));
                            const snapshot = await getDocs(q);
                            if (!snapshot.empty) {
                                const tableData = snapshot.docs[0].data();
                                const tableBranchId = tableData.branchId;
                                if (tableBranchId) {
                                    await useBranchStore.getState().detectAndSetBranchFromId(tableBranchId);
                                }
                            }
                        } catch (err) {
                            console.error("Branch detection from URL failed:", err);
                        }
                    };
                    detectBranch();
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
    }, [location.search, branches, setSelectedBranch]);

    const { data: products = [], isLoading: productsLoading, error: productsError } = useMenu();
    const { data: deals = [], isLoading: dealsLoading } = useDeals();
    const { data: categories = [], isLoading: categoriesLoading, error: categoriesError } = useCategories();
    const { pendingBranchId } = useBranchStore();
    const addItem = useCartStore(state => state.addItem);
    const { settings } = useSettingsStore();

    // Context-aware Branch Filtering
    const branchSpecificProducts = useMemo(() => {
        const bid = selectedBranch?.id || pendingBranchId;
        if (!bid) return products;
        
        return products.filter(p => 
            p.branchId === 'all' || 
            p.branchId === bid || 
            p.branchIds?.includes('all') || 
            p.branchIds?.includes(bid)
        );
    }, [products, selectedBranch, pendingBranchId]);

    const branchSpecificDeals = useMemo(() => {
        const bid = selectedBranch?.id || pendingBranchId;
        if (!bid) return deals;
        
        return deals.filter(d => 
            d.branchId === 'all' || 
            d.branchId === bid || 
            d.branchIds?.includes('all') || 
            d.branchIds?.includes(bid)
        );
    }, [deals, selectedBranch, pendingBranchId]);

    // Search Logic (Applied to Branch-Filtered items)
    const filteredProducts = useMemo(() => {
        if (!searchTerm.trim()) return branchSpecificProducts;
        const term = searchTerm.toLowerCase();
        return branchSpecificProducts.filter(p =>
            p.title.toLowerCase().includes(term) ||
            p.description?.toLowerCase().includes(term) ||
            categories.find(c => c.id === p.category)?.label.toLowerCase().includes(term)
        );
    }, [searchTerm, branchSpecificProducts, categories]);

    const filteredDeals = useMemo(() => {
        if (!searchTerm.trim()) return branchSpecificDeals;
        const term = searchTerm.toLowerCase();
        return branchSpecificDeals.filter(d =>
            d.title.toLowerCase().includes(term) ||
            d.description?.toLowerCase().includes(term)
        );
    }, [searchTerm, branchSpecificDeals]);

    // Dynamic Category Filtering (Hide empty categories for this branch)
    const availableCategories = useMemo(() => {
        if (!selectedBranch && !pendingBranchId) return categories;
        return categories.filter(cat => 
            branchSpecificProducts.some(p => p.category === cat.id)
        );
    }, [categories, branchSpecificProducts, selectedBranch, pendingBranchId]);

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
                    <AlertCircle className="text-red-500 mb-4 mx-auto" size={60} />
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
    const showSection = (catId: string) => {
        if (searchTerm) return filteredProducts.some(p => p.category === catId);
        return activeCategory === 'all' || activeCategory === catId;
    };

    // Empty State Calculation
    const hasProductsInActive = searchTerm
        ? filteredProducts.length > 0
        : (activeCategory === 'all' ? branchSpecificProducts.length > 0 : branchSpecificProducts.some(p => p.category === activeCategory));

    const hasDealsInActive = searchTerm
        ? filteredDeals.length > 0
        : ((activeCategory === 'all' || activeCategory === 'deals') && branchSpecificDeals.length > 0);

    const showEmptyState = !isLoading && !hasProductsInActive && !hasDealsInActive;
    const isGrid = layout === 'grid';
    const isTable = layout === 'table';

    return (
        <div className="w-full bg-dark">
            <MenuHero />

            <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-12 md:py-20 relative z-20 -mt-10">
                <MenuFilters
                    categories={availableCategories}
                    activeCategory={activeCategory}
                    onCategoryChange={setActiveCategory}
                    hasDeals={branchSpecificDeals.length > 0}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    layout={layout}
                    onLayoutChange={setLayout}
                    showLayoutToggle={menuGridMode}
                />

                {/* Deals Section */}
                {filteredDeals.length > 0 && (searchTerm || activeCategory === 'all' || activeCategory === 'deals') && (
                        <div className="mb-24 animate-in fade-in slide-in-from-bottom-8 duration-700">
                            <SectionHeader title="Master Deals" />
                            {isTable && (
                                <div className="grid grid-cols-[3rem_1fr_4rem_5rem] md:grid-cols-[4rem_1fr_6rem_8rem] gap-4 px-4 py-3 mb-2 bg-surface/40 rounded-xl border border-white/5 text-[7px] md:text-[9px] font-black text-muted uppercase tracking-[0.25em] italic opacity-60">
                                    <span className="flex items-center justify-center">Visual</span>
                                    <span>Signature Deal</span>
                                    <span className="text-right">Investment</span>
                                    <span className="text-center">Action</span>
                                </div>
                            )}
                            <div className={`grid ${isTable ? 'gap-2' : 'gap-4 md:gap-8'} ${isGrid ? 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : (isTable ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3')}`}>
                            {filteredDeals.map((deal) => (
                                <DealCard key={deal.id} deal={deal} variant={layout} />
                            ))}
                        </div>
                    </div>
                )}

                {/* Empty State */}
                {showEmptyState && (
                    <MenuEmptyState
                        categoryLabel={searchTerm ? `results for "${searchTerm}"` : (activeCategory !== 'all' ? (availableCategories.find(c => c.id === activeCategory)?.label || 'Deals') : undefined)}
                        onReset={() => {
                            setSearchTerm("");
                            setActiveCategory("all");
                        }}
                    />
                )}

                {/* Dynamic Category Sections */}
                {availableCategories.map((category) => {
                    if (!showSection(category.id)) return null;

                    const categoryProducts = (searchTerm ? filteredProducts : branchSpecificProducts).filter(p => p.category === category.id);
                    if (categoryProducts.length === 0) return null;



                    return (
                        <div key={category.id} className="mb-24 animate-in fade-in slide-in-from-bottom-8 duration-700">
                            <SectionHeader title={category.label} />
                            {isTable && (
                                <div className="grid grid-cols-[3rem_1fr_4rem_5rem] md:grid-cols-[4rem_1fr_6rem_8rem] gap-4 px-4 py-3 mb-2 bg-surface/40 rounded-xl border border-white/5 text-[7px] md:text-[9px] font-black text-muted uppercase tracking-[0.25em] italic opacity-60">
                                    <span className="flex items-center justify-center">Visual</span>
                                    <span>Dish Name</span>
                                    <span className="text-right">Price</span>
                                    <span className="text-center">Action</span>
                                </div>
                            )}
                            <div className={`grid ${isTable ? 'gap-2' : 'gap-4 md:gap-8'} ${isGrid ? 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : (isTable ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3')}`}>
                                {categoryProducts.map((item) => (
                                    <MenuItemCard
                                        key={item.id}
                                        id={item.id}
                                        title={item.title}
                                        price={item.price}
                                        description={item.description}
                                        image={item.imageUrl}
                                        isAvailable={item.isAvailable}
                                        variants={item.variants}
                                        flavors={item.flavors}
                                        variant={layout}
                                        onAdd={(variant, flavor) => {
                                            if (settings && !settings.isOpen) {
                                                alert("Sorry, we are currently closed.");
                                                return;
                                            }
                                            addItem(item, 1, variant, undefined, flavor);
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function SectionHeader({ title }: { title: string }) {
    return (
        <div className="flex items-center gap-4 mb-10 border-b border-dark/10 pb-6 overflow-hidden">
            <div className="flex flex-col">
                <h2 className="text-2xl md:text-4xl font-black text-main tracking-tight uppercase italic shrink-0 whitespace-nowrap">{title}</h2>
                <div className="flex items-center gap-2 mt-1">
                    <div className="h-0.5 w-8 bg-primary shadow-[0_0_8px_rgba(212,175,55,0.4)]" />
                    <span className="text-[7px] font-black text-muted uppercase tracking-[0.3em] italic opacity-60">Hafiz Sons Signature</span>
                </div>
            </div>
            <div className="flex-1 h-px bg-gradient-to-r from-primary/20 via-dark/10 to-transparent"></div>
            <div className="size-1.5 rounded-full bg-primary/20 border border-primary/20 hidden md:block"></div>
        </div>
    );
}
