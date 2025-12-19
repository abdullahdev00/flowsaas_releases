import { useState } from 'react';
import { collection, writeBatch, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { INITIAL_PRODUCTS, INITIAL_CATEGORIES } from '../utils/initialProducts';
import { useMenu } from '../hooks/useMenu';
import { useCategories } from '../hooks/useCategories';
import { useCartStore } from '../store/useCartStore';
import MenuHero from '../components/modules/menu/MenuHero';
import MenuFilters from '../components/modules/menu/MenuFilters';
import MenuItemCard from '../components/modules/menu/MenuItemCard';
import MenuSkeleton from '../components/modules/menu/MenuSkeleton';

export default function Menu() {
    const { data: products = [], isLoading: productsLoading, error: productsError } = useMenu();
    const { data: categories = [], isLoading: categoriesLoading, error: categoriesError } = useCategories();
    const addItem = useCartStore(state => state.addItem);
    const [seeding, setSeeding] = useState(false);
    const [activeCategory, setActiveCategory] = useState("all");

    // Temporary Seeder Function
    const seedDatabase = async () => {
        if (!confirm("This will add default products and categories to your Firebase database. Continue?")) return;
        setSeeding(true);
        try {
            const batch = writeBatch(db);

            // Seed Categories
            INITIAL_CATEGORIES.forEach((cat) => {
                const catRef = doc(db, "categories", cat.id);
                batch.set(catRef, cat);
            });

            // Seed Products
            INITIAL_PRODUCTS.forEach((product) => {
                const newDocRef = doc(collection(db, "products"));
                batch.set(newDocRef, {
                    ...product,
                    createdAt: new Date()
                });
            });

            await batch.commit();
            alert("Database seeded successfully! Please refresh the page.");
            window.location.reload();
        } catch (err) {
            console.error("Error seeding database:", err);
            alert("Failed to seed database.");
        } finally {
            setSeeding(false);
        }
    };

    const isLoading = productsLoading || categoriesLoading;
    const error = productsError || categoriesError;


    if (isLoading) {
        return <MenuSkeleton />;
    }

    if (error) {
        return (
            <div className="min-h-screen bg-dark w-full flex items-center justify-center text-center p-4">
                <div className="max-w-md">
                    <span className="material-symbols-outlined text-red-500 text-6xl mb-4">error</span>
                    <h2 className="text-2xl font-bold text-white mb-2">Failed to load menu</h2>
                    <p className="text-gray-400 mb-6">{error.message}</p>
                    <button onClick={() => window.location.reload()} className="bg-primary text-black px-6 py-2 rounded-full font-bold hover:bg-white transition-colors cursor-pointer">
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

    return (
        <div className="w-full bg-dark">
            <MenuHero />

            <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-12 md:py-20 relative z-20 -mt-10">
                <MenuFilters
                    categories={categories}
                    activeCategory={activeCategory}
                    onCategoryChange={setActiveCategory}
                />

                {/* Show Seeder Button if Database is Empty */}
                {products.length === 0 && (
                    <div className="bg-surface border border-dashed border-white/20 rounded-xl p-8 text-center mb-12">
                        <span className="material-symbols-outlined text-4xl text-gray-500 mb-4">database</span>
                        <h3 className="text-xl font-bold text-white mb-2">No Menu Items Found</h3>
                        <p className="text-gray-400 mb-6 max-w-lg mx-auto">Your menu database is currently empty. Would you like to seed it with the default menu items?</p>
                        <button
                            onClick={seedDatabase}
                            disabled={seeding}
                            className="bg-primary text-black px-8 py-3 rounded-xl font-bold hover:bg-white transition-colors disabled:opacity-50 flex items-center gap-2 mx-auto cursor-pointer"
                        >
                            {seeding ? (
                                <>
                                    <span className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin"></span>
                                    Seeding...
                                </>
                            ) : (
                                <>
                                    <span className="material-symbols-outlined">cloud_upload</span>
                                    Seed Database
                                </>
                            )}
                        </button>
                    </div>
                )}

                {/* Show Category Fix Button if Products Exist but Categories Don't */}
                {products.length > 0 && categories.length === 0 && (
                    <div className="bg-surface border border-dashed border-red-500/30 rounded-xl p-8 text-center mb-12">
                        <span className="material-symbols-outlined text-4xl text-red-400 mb-4">category</span>
                        <h3 className="text-xl font-bold text-white mb-2">Missing Categories</h3>
                        <p className="text-gray-400 mb-6 max-w-lg mx-auto">Products found, but categories are missing. This usually happens if you seeded products before the category update.</p>
                        <button
                            onClick={async () => {
                                if (!confirm("Initialize missing categories?")) return;
                                setSeeding(true);
                                try {
                                    const batch = writeBatch(db);
                                    INITIAL_CATEGORIES.forEach((cat) => {
                                        const catRef = doc(db, "categories", cat.id);
                                        batch.set(catRef, cat);
                                    });
                                    await batch.commit();
                                    alert("Categories initialized! Reloading...");
                                    window.location.reload();
                                } catch (e) {
                                    alert("Error: " + e);
                                } finally {
                                    setSeeding(false);
                                }
                            }}
                            disabled={seeding}
                            className="bg-red-500 text-white px-8 py-3 rounded-xl font-bold hover:bg-red-600 transition-colors disabled:opacity-50 flex items-center gap-2 mx-auto cursor-pointer"
                        >
                            {seeding ? "Fixing..." : "Initialize Categories"}
                        </button>
                    </div>
                )}

                {/* Dynamic Category Sections */}
                {categories.map((category) => {
                    if (!showSection(category.id)) return null;

                    const categoryProducts = products.filter(p => p.category === category.id);
                    if (categoryProducts.length === 0) return null;

                    return (
                        <div key={category.id} className="mb-24 animate-in fade-in slide-in-from-bottom-8 duration-700">
                            <SectionHeader title={category.label} subtitle="" />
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
                                        onAdd={() => addItem(item)}
                                    />
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Dietary Info CTA */}
            <div className="w-full bg-[#0a0a0a] border-t border-white/5 py-20 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-primary/5 rounded-full blur-[80px] pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-primary/5 rounded-full blur-[80px] pointer-events-none"></div>
                <div className="max-w-4xl mx-auto px-4 text-center relative z-10">
                    <span className="text-primary font-bold uppercase tracking-widest text-xs mb-4 block">Dietary Information</span>
                    <h2 className="text-3xl md:text-4xl font-bold text-white mb-6">Have allergies or special requirements?</h2>
                    <p className="text-gray-400 mb-10 max-w-2xl mx-auto text-lg leading-relaxed">Please inform our staff or leave a note with your online order. We strive to accommodate all dietary needs to ensure a safe dining experience.</p>
                    <a className="inline-flex items-center justify-center px-8 py-4 rounded-full bg-white/5 border border-white/10 text-white font-bold hover:bg-primary hover:text-black hover:border-primary transition-all shadow-lg hover:shadow-primary/20 cursor-pointer" href="#">
                        View Allergen Guide
                    </a>
                </div>
            </div>
        </div>
    );
}

function SectionHeader({ title, subtitle }: { title: string, subtitle: string }) {
    return (
        <div className="flex flex-col md:flex-row items-end justify-between mb-10 border-b border-white/10 pb-6 gap-4">
            <div>
                <h2 className="text-3xl font-bold text-white mb-2 tracking-tight">{title}</h2>
                <p className="text-gray-400 text-sm">{subtitle}</p>
            </div>
            <div className="hidden md:block h-px flex-1 bg-white/10 mx-6 mb-2"></div>
        </div>
    );
}
