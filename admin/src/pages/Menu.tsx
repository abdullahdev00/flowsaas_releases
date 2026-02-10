import { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    deleteDoc,
    doc,
    updateDoc,
    query,
    orderBy
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { AlertCircle, UtensilsCrossed } from 'lucide-react';

import MenuStats from '../components/menu/MenuStats';
import MenuFilters from '../components/menu/MenuFilters';
import MenuItemCard from '../components/menu/MenuItemCard';
import MenuModal from '../components/menu/MenuModal';
import CategoryModal from '../components/menu/CategoryModal';
import MenuSkeleton from '../components/menu/MenuSkeleton';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import StockDetailModal from '../components/menu/StockDetailModal';
import MenuAnalyticsView from '../components/menu/MenuAnalyticsView';


interface MenuItem {
    id: string;
    title: string;
    description: string;
    price: number;
    imageUrl: string;
    category: string;
    isAvailable: boolean;
    inventoryConfig?: {
        mode: 'none' | 'stock' | 'recipe' | 'ready';
        currentStock?: number;
        totalStock?: number;
        recipe: { ingredientId: string, quantity: number }[];
    };
    variants?: {
        id: string;
        label: string;
        price: number;
        isAvailable: boolean;
        inventoryConfig?: {
            mode: 'none' | 'stock' | 'recipe' | 'ready';
            currentStock?: number;
            totalStock?: number;
            recipe: { ingredientId: string, quantity: number }[];
        };
    }[];
    order?: number;
    createdAt?: any;
    updatedAt?: any;
}

interface Category {
    id: string;
    label: string;
    order: number;
}

export default function Menu() {
    const { searchQuery } = useSearch();
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [inventoryMap, setInventoryMap] = useState<Record<string, number>>({});
    const [fullInventory, setFullInventory] = useState<any[]>([]);
    const [isAnalyticsMode, setIsAnalyticsMode] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
    const [editingCategory, setEditingCategory] = useState<Category | null>(null);
    const [isStockModalOpen, setIsStockModalOpen] = useState(false);
    const [selectedStockItem, setSelectedStockItem] = useState<MenuItem | null>(null);

    // Confirmation Modal States
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        type: 'delete' | 'toggle' | 'deleteCategory';
        itemId: string;
        currentStatus?: boolean;
        title: string;
        message: string;
        btnText: string;
        variant: 'danger' | 'primary';
        extraData?: any;
    }>({
        isOpen: false,
        type: 'delete',
        itemId: '',
        title: '',
        message: '',
        btnText: '',
        variant: 'danger'
    });
    const [isActionLoading, setIsActionLoading] = useState(false);

    useEffect(() => {
        const qProducts = query(collection(db, 'products'), orderBy('createdAt', 'desc'));
        const qCategories = query(collection(db, 'categories'), orderBy('order', 'asc'));

        const unsubProducts = onSnapshot(qProducts, (snapshot) => {
            const items = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as MenuItem[];
            setMenuItems(items);
            if (loading) setLoading(false);
        }, (err) => {
            console.error("Firestore error:", err);
            setError("Failed to stream menu items.");
        });

        const unsubCategories = onSnapshot(qCategories, (snapshot) => {
            const cats = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Category[];
            setCategories(cats);
        });

        const unsubInventory = onSnapshot(collection(db, 'inventory'), (snapshot) => {
            const invMap: Record<string, number> = {};
            const invList: any[] = [];
            snapshot.docs.forEach(doc => {
                const data = doc.data();
                invMap[doc.id] = data.quantity || 0;
                invList.push({ id: doc.id, ...data });
            });
            setInventoryMap(invMap);
            setFullInventory(invList);
        });

        return () => {
            unsubProducts();
            unsubCategories();
            unsubInventory();
        };
    }, []);

    const filteredItems = useMemo(() => {
        return menuItems.filter(item => {
            const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
            const title = item.title || '';
            const description = item.description || '';
            const matchesSearch = title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                description.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesCategory && matchesSearch;
        }).sort((a, b) => (a.order || 0) - (b.order || 0));
    }, [menuItems, selectedCategory, searchQuery]);

    const stats = useMemo(() => ({
        total: menuItems.length,
        categories: new Set(menuItems.map(i => i.category)).size,
        soldOut: menuItems.filter(i => !i.isAvailable).length
    }), [menuItems]);

    const handleDelete = (id: string) => {
        setConfirmModal({
            isOpen: true,
            type: 'delete',
            itemId: id,
            title: "Delete Menu Item",
            message: "This action is permanent. Are you sure you want to remove this masterpiece from the menu?",
            btnText: "Delete Now",
            variant: 'danger'
        });
    };

    const handleToggleAvailability = (id: string, currentStatus: boolean) => {
        setConfirmModal({
            isOpen: true,
            type: 'toggle',
            itemId: id,
            currentStatus: currentStatus,
            title: currentStatus ? "Make Unavailable" : "Mark as Available",
            message: currentStatus
                ? "This item will be hidden from the customer menu. Proceed?"
                : "This item will be visible to customers again. Proceed?",
            btnText: currentStatus ? "Deactivate" : "Activate",
            variant: 'primary'
        });
    };

    const processConfirm = async () => {
        setIsActionLoading(true);
        try {
            if (confirmModal.type === 'delete') {
                await deleteDoc(doc(db, 'products', confirmModal.itemId));
            } else if (confirmModal.type === 'toggle') {
                await updateDoc(doc(db, 'products', confirmModal.itemId), {
                    isAvailable: !confirmModal.currentStatus
                });
            } else if (confirmModal.type === 'deleteCategory') {
                const categoryId = confirmModal.itemId;
                const batchSize = 100;
                const affectedProducts = menuItems.filter(p => p.category === categoryId);

                // Delete Category
                await deleteDoc(doc(db, 'categories', categoryId));

                // Auto-update products to 'uncategorized'
                for (let i = 0; i < affectedProducts.length; i += batchSize) {
                    const chunk = affectedProducts.slice(i, i + batchSize);
                    await Promise.all(chunk.map(p =>
                        updateDoc(doc(db, 'products', p.id), { category: 'uncategorized' })
                    ));
                }

                if (selectedCategory === categoryId) setSelectedCategory('all');
            }
            setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
            console.error("Action error:", err);
            alert("Failed to perform action.");
        } finally {
            setIsActionLoading(false);
        }
    };

    const handleDeleteCategory = (cat: Category) => {
        setConfirmModal({
            isOpen: true,
            type: 'deleteCategory',
            itemId: cat.id,
            extraData: cat,
            title: "Delete Category",
            message: `Are you sure you want to delete "${cat.label}"? All products in this category will be moved to "Uncategorized".`,
            btnText: "Delete Category",
            variant: 'danger'
        });
    };

    const handleEdit = (item: MenuItem) => {
        setEditingItem(item);
        setIsModalOpen(true);
    };

    if (error) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="text-center p-8 bg-red-500/10 border border-red-500/20 rounded-2xl max-w-md">
                    <AlertCircle className="w-12 h-12 text-red-500 mb-4 mx-auto" />
                    <h2 className="text-xl font-bold text-text-main mb-2">Error Loading Menu</h2>
                    <p className="text-text-muted">{error}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-4 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 px-2 sm:px-4 md:px-0 w-full overflow-hidden min-w-0">
            {/* Stats Header */}
            <MenuStats
                {...stats}
                isAnalyticsMode={isAnalyticsMode}
                onAnalyticsToggle={setIsAnalyticsMode}
            />

            {isAnalyticsMode ? (
                <MenuAnalyticsView
                    items={menuItems}
                    inventoryItems={fullInventory}
                    categories={categories}
                />
            ) : (
                <>
                    {/* Filters and Search - Global Search is in Header */}
                    <MenuFilters

                        categories={categories}
                        selectedCategory={selectedCategory}
                        onCategoryChange={setSelectedCategory}
                        onAddNew={() => {
                            setEditingItem(null);
                            setIsModalOpen(true);
                        }}
                        onAddCategory={() => {
                            setEditingCategory(null);
                            setIsCategoryModalOpen(true);
                        }}
                        onEditCategory={(cat) => {
                            setEditingCategory(cat);
                            setIsCategoryModalOpen(true);
                        }}
                        onDeleteCategory={handleDeleteCategory}
                    />

                    {/* Menu Grid */}
                    {loading ? (
                        <MenuSkeleton />
                    ) : filteredItems.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-24 bg-surface rounded-3xl border border-border-subtle space-y-4 shadow-xl">
                            <div className="size-20 rounded-full bg-surface-light flex items-center justify-center">
                                <UtensilsCrossed className="w-10 h-10 text-text-muted" />
                            </div>
                            <div className="text-center">
                                <h3 className="text-xl font-bold text-text-main">No items found</h3>
                                <p className="text-text-muted max-w-xs mx-auto">Try adjusting your filters or search criteria.</p>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 md:gap-6 pb-10">
                            {filteredItems.map((item) => {
                                const categoryLabel = categories.find(c => c.id === item.category)?.label || 'Uncategorized';
                                return (
                                    <MenuItemCard
                                        key={item.id}
                                        item={item}
                                        categoryLabel={categoryLabel}
                                        inventory={inventoryMap}
                                        onDelete={handleDelete}
                                        onEdit={handleEdit}
                                        onToggle={handleToggleAvailability}
                                        onViewStock={(it) => {
                                            setSelectedStockItem(it);
                                            setIsStockModalOpen(true);
                                        }}
                                    />
                                );
                            })}
                        </div>
                    )}
                </>
            )}


            {/* Add/Edit Modal */}
            {isModalOpen && (
                <MenuModal
                    editingItem={editingItem}
                    categories={categories}
                    menuItems={menuItems}
                    onClose={() => setIsModalOpen(false)}
                />
            )}

            {/* Category Modal */}
            {isCategoryModalOpen && (
                <CategoryModal
                    editingCategory={editingCategory}
                    categories={categories}
                    onClose={() => setIsCategoryModalOpen(false)}
                />
            )}

            {/* Stock Detail Modal */}
            {isStockModalOpen && selectedStockItem && (
                <StockDetailModal
                    item={selectedStockItem}
                    inventory={inventoryMap}
                    onClose={() => setIsStockModalOpen(false)}
                />
            )}

            {/* Universal Confirmation Modal */}
            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                onConfirm={processConfirm}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText={confirmModal.btnText}
                isLoading={isActionLoading}
                variant={confirmModal.variant}
            />
        </div>
    );
}
