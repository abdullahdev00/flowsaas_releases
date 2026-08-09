import { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import {
    deleteDoc,
    doc,
    updateDoc
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { UtensilsCrossed } from 'lucide-react';

import MenuStats from '../components/menu/MenuStats';
import MenuFilters from '../components/menu/MenuFilters';
import MenuItemCard from '../components/menu/MenuItemCard';
import MenuSheetView from '../components/menu/MenuSheetView';
import MenuModal from '../components/menu/MenuModal';
import CategoryModal from '../components/menu/CategoryModal';
import CompanyManagementModal from '../components/menu/CompanyManagementModal';
import MenuSkeleton from '../components/menu/MenuSkeleton';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import StockDetailModal from '../components/menu/StockDetailModal';
import MoreActionsModal from '../components/menu/MoreActionsModal';
import DataImportModal from '../components/common/DataImportModal';
import DataUpdateModal from '../components/menu/DataUpdateModal';
import InventoryAddModal from '../components/menu/InventoryAddModal';
import { useMenuStore } from '../store/useMenuStore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import axios from 'axios';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';

interface MenuItem {
    id: string;
    title: string;
    titleUrdu?: string;
    nameUrdu?: string;
    description: string;
    price: number;
    wholesalePrice?: number;
    companyPrice?: number;
    costPrice?: number;
    isOpenPrice?: boolean;
    platformPrices?: Record<string, number>;
    imageUrl: string;
    category: string;
    isAvailable: boolean;
    discountType?: 'percentage' | 'fixed';
    discountValue?: number;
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
        wholesalePrice?: number;
        companyPrice?: number;
        costPrice?: number;
        platformPrices?: Record<string, number>;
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
    businessId?: string | null;
    barcode?: string;
    barcodes?: string[];
    qrcode?: string;
    models?: string[];
    formulas?: string[];
    batches?: string[];
}

interface Category {
    id: string;
    label: string;
    name?: string;
    order: number;
    businessId?: string | null;
}

export default function Menu() {
    const { searchQuery } = useSearch();
    const { activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const { features } = useConfig();
    const {
        products: menuItems,
        categories,
        companies,
        inventoryMap,
        loading: storeLoading,
        sync: syncMenu,
        unsync: unsyncMenu
    } = useMenuStore();

    const { isLocalFirst, isServerOnline, isMongoLocalEnabled, isMongoOnline, isSqliteLocalEnabled } = useLocalServerStore();

    const [isOnline, setIsOnline] = useState(navigator.onLine);

    useEffect(() => {
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    const [layout, setLayout] = useState<'grid' | 'table' | 'sheet'>('grid');
    const loading = storeLoading;
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [advancedFilter, setAdvancedFilter] = useState<'all' | 'low_stock' | 'near_expiry' | 'expired'>('all');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isMoreActionsModalOpen, setIsMoreActionsModalOpen] = useState(false);
    const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
    const [isInventoryAddModalOpen, setIsInventoryAddModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
    const [editingCategory, setEditingCategory] = useState<Category | null>(null);
    const [isStockModalOpen, setIsStockModalOpen] = useState(false);
    const [selectedStockItem, setSelectedStockItem] = useState<MenuItem | null>(null);
    const [displayLimit, setDisplayLimit] = useState(50);

    // Reset display limit when category, advanced filter, or search changes to keep rendering lightweight
    useEffect(() => {
        setDisplayLimit(50);
    }, [searchQuery, selectedCategory, advancedFilter]);

    const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);

    // Confirmation Modal States
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        type: 'delete' | 'toggle' | 'deleteCategory' | 'bulkDelete';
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
        syncMenu('menu-page', activeBranchId, businessId, isFirebaseLegacy);
        return () => unsyncMenu('menu-page');
    }, [syncMenu, unsyncMenu, activeBranchId, businessId, isFirebaseLegacy, isLocalFirst, isServerOnline, isMongoLocalEnabled, isMongoOnline, isSqliteLocalEnabled]);

    useBarcodeScanner((barcode) => {
        const cleanedBarcode = barcode.trim();
        if (!cleanedBarcode) return;

        // Try to find matching item in menuItems
        const matched = menuItems.find(item => 
            (item.barcode && String(item.barcode).toLowerCase().trim() === cleanedBarcode.toLowerCase()) ||
            (item.barcodes && Array.isArray(item.barcodes) && item.barcodes.some((bc: string) => String(bc).toLowerCase().trim() === cleanedBarcode.toLowerCase()))
        );

        if (matched) {
            handleEdit(matched);
        } else {
            // Open modal to create a new item with pre-filled barcode
            setEditingItem({
                id: '',
                title: '',
                description: '',
                price: 0,
                imageUrl: '',
                category: selectedCategory !== 'all' ? selectedCategory : '',
                isAvailable: true,
                barcode: cleanedBarcode
            } as any);
            setIsModalOpen(true);
        }
    });

    const getInventoryStatus = (item: MenuItem) => {
        let isLowStock = false;
        let isExpired = false;
        let isNearExpiry = false;

        if (!item) return { isLowStock, isExpired, isNearExpiry };

        const checkConfig = (config: any) => {
            if (!config || (config.mode !== 'stock' && config.mode !== 'ready')) return;
            
            // Check Low Stock
            const currentStock = config.currentStock ?? 0;
            const lowStockThreshold = config.lowStockThreshold ?? 5;
            if (currentStock <= lowStockThreshold) {
                isLowStock = true;
            }

            // Check Expiry
            if (config.expiryDate) {
                const expiry = new Date(config.expiryDate);
                expiry.setHours(0,0,0,0);
                const today = new Date();
                today.setHours(0,0,0,0);

                if (expiry < today) {
                    isExpired = true;
                } else {
                    const diffTime = expiry.getTime() - today.getTime();
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                    const nearExpiryDaysThreshold = config.nearExpiryDaysThreshold ?? 7;
                    if (diffDays >= 0 && diffDays <= nearExpiryDaysThreshold) {
                        isNearExpiry = true;
                    }
                }
            }
        };

        // Check main item config
        checkConfig(item.inventoryConfig);

        // Check variants configs
        if (item.variants && Array.isArray(item.variants)) {
            item.variants.forEach((v: any) => {
                checkConfig(v.inventoryConfig);
            });
        }

        return { isLowStock, isExpired, isNearExpiry };
    };

    const warningCounts = useMemo(() => {
        let lowStock = 0;
        let nearExpiry = 0;
        let expired = 0;

        menuItems.forEach(item => {
            const status = getInventoryStatus(item);
            if (status.isLowStock) lowStock++;
            if (status.isNearExpiry) nearExpiry++;
            if (status.isExpired) expired++;
        });

        return { lowStock, nearExpiry, expired };
    }, [menuItems]);

    const filteredItems = useMemo(() => {
        return (menuItems || []).filter(item => {
            if (!item) return false;
            const selectedCatObj = (categories || []).find(c => c && c.id === selectedCategory);
            const matchesCategory = selectedCategory === 'all' || 
                item.category === selectedCategory || 
                (selectedCatObj && (
                    (item.category || '').toLowerCase() === (selectedCatObj.id || '').toLowerCase() ||
                    (item.category || '').toLowerCase() === (selectedCatObj.label || selectedCatObj.name || '').toLowerCase()
                ));
            const title = item.title || '';
            const description = item.description || '';
            const matchesSearch = title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (item.barcode && String(item.barcode).toLowerCase().includes(searchQuery.toLowerCase())) ||
                (item.barcodes && Array.isArray(item.barcodes) && item.barcodes.some((bc: string) => String(bc).toLowerCase().includes(searchQuery.toLowerCase()))) ||
                (item.order !== undefined && item.order !== null && String(item.order).toLowerCase().includes(searchQuery.toLowerCase())) ||
                (item.models && Array.isArray(item.models) && item.models.some((m: string) => String(m).toLowerCase().includes(searchQuery.toLowerCase()))) ||
                (item.formulas && Array.isArray(item.formulas) && item.formulas.some((f: string) => String(f).toLowerCase().includes(searchQuery.toLowerCase()))) ||
                (item.batches && Array.isArray(item.batches) && item.batches.some((b: string) => String(b).toLowerCase().includes(searchQuery.toLowerCase())));
            
            if (!matchesCategory || !matchesSearch) return false;

            if (advancedFilter === 'all') return true;

            const status = getInventoryStatus(item);
            if (advancedFilter === 'low_stock') return status.isLowStock;
            if (advancedFilter === 'near_expiry') return status.isNearExpiry;
            if (advancedFilter === 'expired') return status.isExpired;

            return true;
        }).sort((a, b) => (a.order || 0) - (b.order || 0));
    }, [menuItems, selectedCategory, searchQuery, advancedFilter]);

    const stats = useMemo(() => ({
        total: menuItems.length,
        categories: new Set(menuItems.map(i => i.category)).size,
        soldOut: menuItems.filter(i => !i.isAvailable).length
    }), [menuItems]);

    const handleItemSelect = (id: string, selected: boolean) => {
        setSelectedItemIds(prev => 
            selected ? [...prev, id] : prev.filter(itemId => itemId !== id)
        );
    };

    const handleSelectAll = () => {
        const visibleIds = filteredItems.slice(0, displayLimit).map(item => item.id);
        const allVisibleSelected = visibleIds.every(id => selectedItemIds.includes(id));

        if (allVisibleSelected) {
            setSelectedItemIds(prev => prev.filter(id => !visibleIds.includes(id)));
        } else {
            setSelectedItemIds(prev => Array.from(new Set([...prev, ...visibleIds])));
        }
    };

    const handleBulkDelete = () => {
        if (selectedItemIds.length === 0) return;
        setConfirmModal({
            isOpen: true,
            type: 'bulkDelete',
            itemId: 'bulk',
            title: `Delete ${selectedItemIds.length} Selected Items`,
            message: `Are you sure you want to permanently delete all ${selectedItemIds.length} selected items from the menu?`,
            btnText: `Delete ${selectedItemIds.length} Items`,
            variant: 'danger'
        });
    };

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
        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

        try {
            let savedLocally = false;

            if (confirmModal.type === 'bulkDelete') {
                const idsToDelete = [...selectedItemIds];
                if (idsToDelete.length === 0) return;

                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    for (const id of idsToDelete) {
                        if (isSqliteCloudSyncEnabled && isOnline) {
                            try {
                                await deleteDoc(doc(db, 'products', id));
                            } catch (fbErr) {
                                console.error('[Menu SQLite Bulk Delete Sync] Firestore delete failed:', fbErr);
                            }
                        }
                        await sqliteService.run('DELETE FROM products WHERE id = ?', [id]);
                    }

                    const { products } = useMenuStore.getState();
                    useMenuStore.setState({
                        products: products.filter(p => !idsToDelete.includes(p.id))
                    });
                    savedLocally = true;
                    syncMenu('menu-page', activeBranchId, businessId, isFirebaseLegacy, true);
                } else if (isMongoLocalEnabled) {
                    await Promise.all(idsToDelete.map(id =>
                        axios.delete(`http://${mongoIp}:3001/api/products/${id}`, { timeout: 3000 }).catch(() => {})
                    ));
                    const { products } = useMenuStore.getState();
                    useMenuStore.setState({
                        products: products.filter(p => !idsToDelete.includes(p.id))
                    });
                    savedLocally = true;
                    syncMenu('menu-page', activeBranchId, businessId, isFirebaseLegacy, true);
                } else {
                    const batchSize = 50;
                    for (let i = 0; i < idsToDelete.length; i += batchSize) {
                        const chunk = idsToDelete.slice(i, i + batchSize);
                        await Promise.all(chunk.map(id => deleteDoc(doc(db, 'products', id))));
                    }
                }

                setSelectedItemIds([]);
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                return;
            }

            if (isSqliteLocalEnabled && (confirmModal.type === 'delete' || confirmModal.type === 'toggle' || confirmModal.type === 'deleteCategory')) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    if (confirmModal.type === 'delete') {
                        if (isSqliteCloudSyncEnabled && isOnline) {
                            try {
                                await deleteDoc(doc(db, 'products', confirmModal.itemId));
                            } catch (fbErr) {
                                console.error('[Menu SQLite Delete Sync] Firestore delete failed:', fbErr);
                            }
                        }

                        await sqliteService.run('DELETE FROM products WHERE id = ?', [confirmModal.itemId]);
                        
                        // Optimistic UI Update: Remove item from store immediately
                        const { products } = useMenuStore.getState();
                        useMenuStore.setState({ 
                            products: products.filter(p => p.id !== confirmModal.itemId) 
                        });
                        
                        savedLocally = true;
                    } else if (confirmModal.type === 'toggle') {
                        // Find the product in local SQLite
                        const rows = await sqliteService.query('SELECT data FROM products WHERE id = ?', [confirmModal.itemId]);
                        if (rows.length > 0) {
                            const productData = JSON.parse(rows[0].data);
                            productData.isAvailable = !confirmModal.currentStatus;
                            productData.updatedAt = new Date().toISOString();

                            let syncStatus = 'pending';
                            if (isSqliteCloudSyncEnabled && isOnline) {
                                try {
                                    await updateDoc(doc(db, 'products', confirmModal.itemId), {
                                        isAvailable: !confirmModal.currentStatus,
                                        businessId: isFirebaseLegacy ? null : businessId,
                                        firebaseLegacy: isFirebaseLegacy,
                                    });
                                    syncStatus = 'synced';
                                } catch (fbErr) {
                                    console.error('[Menu SQLite Toggle Sync] Firestore toggle failed:', fbErr);
                                }
                            }

                            await sqliteService.run(
                                'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [confirmModal.itemId, JSON.stringify(productData), new Date().toISOString(), syncStatus]
                            );

                            // Optimistic UI Update
                            const { products } = useMenuStore.getState();
                            useMenuStore.setState({ 
                                products: products.map(p => p.id === confirmModal.itemId ? { ...p, isAvailable: !confirmModal.currentStatus } : p) 
                            });
                            
                            savedLocally = true;
                        }
                    } else if (confirmModal.type === 'deleteCategory') {
                        const categoryId = confirmModal.itemId;
                        
                        if (isSqliteCloudSyncEnabled && isOnline) {
                            try {
                                await deleteDoc(doc(db, 'categories', categoryId));
                            } catch (fbErr) {
                                console.error('[Menu SQLite DeleteCategory Sync] Firestore delete category failed:', fbErr);
                            }
                        }

                        await sqliteService.run('DELETE FROM categories WHERE id = ?', [categoryId]);

                        // Update affected products in SQLite and Firestore
                        const productsRows = await sqliteService.query('SELECT id, data FROM products');
                        const affectedProducts = productsRows
                            .map(r => JSON.parse(r.data))
                            .filter(p => p.category === categoryId);

                        for (const p of affectedProducts) {
                            p.category = 'uncategorized';
                            p.updatedAt = new Date().toISOString();

                            let prodSyncStatus = 'pending';
                            if (isSqliteCloudSyncEnabled && isOnline) {
                                try {
                                    await updateDoc(doc(db, 'products', p.id), {
                                        category: 'uncategorized',
                                        businessId: isFirebaseLegacy ? null : businessId,
                                        firebaseLegacy: isFirebaseLegacy,
                                    });
                                    prodSyncStatus = 'synced';
                                } catch (fbErr) {
                                    console.error('[Menu SQLite Product Category Update Sync] failed:', fbErr);
                                }
                            }

                            await sqliteService.run(
                                'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [p.id, JSON.stringify(p), new Date().toISOString(), prodSyncStatus]
                            );
                        }

                        // Optimistic UI Update
                        const { products, categories } = useMenuStore.getState();
                        useMenuStore.setState({ 
                            categories: categories.filter(c => c.id !== categoryId),
                            products: products.map(p => p.category === categoryId ? { ...p, category: 'uncategorized' } : p)
                        });

                        if (selectedCategory === categoryId) setSelectedCategory('all');
                        savedLocally = true;
                    }

                    if (savedLocally) {
                        syncMenu('menu-page', activeBranchId, businessId, isFirebaseLegacy, true);
                    }
                    
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    return;
                } catch (err: any) {
                    console.error("Local SQLite action failed:", err);
                    alert(`Failed to perform local action: ${err.message}`);
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    return;
                }
            }

            if (isMongoLocalEnabled && (confirmModal.type === 'delete' || confirmModal.type === 'toggle' || confirmModal.type === 'deleteCategory')) {
                try {
                    if (confirmModal.type === 'delete') {
                        const resp = await axios.delete(`http://${mongoIp}:3001/api/products/${confirmModal.itemId}`, {
                            timeout: 3000
                        });
                        if (resp.data.success) {
                            savedLocally = true;
                            // Optimistic UI Update: Remove item from store immediately
                            const { products } = useMenuStore.getState();
                            useMenuStore.setState({ 
                                products: products.filter(p => p.id !== confirmModal.itemId) 
                            });
                        }
                    } else if (confirmModal.type === 'toggle') {
                        // For toggle, we use PUT as local server expects product data
                        const resp = await axios.put(`http://${mongoIp}:3001/api/products/${confirmModal.itemId}`, {
                            isAvailable: !confirmModal.currentStatus,
                            businessId: isFirebaseLegacy ? null : businessId,
                            firebaseLegacy: isFirebaseLegacy,
                            updatedAt: new Date().toISOString()
                        }, { timeout: 3000 });
                        if (resp.data.success) {
                            savedLocally = true;
                            // Optimistic UI Update: Toggle status in store immediately
                            const { products } = useMenuStore.getState();
                            useMenuStore.setState({ 
                                products: products.map(p => p.id === confirmModal.itemId ? { ...p, isAvailable: !confirmModal.currentStatus } : p) 
                            });
                        }
                    } else if (confirmModal.type === 'deleteCategory') {
                        const categoryId = confirmModal.itemId;
                        const affectedProducts = menuItems.filter(p => p.category === categoryId);

                        // Delete category locally
                        const resp = await axios.delete(`http://${mongoIp}:3001/api/categories/${categoryId}`, { timeout: 3000 });
                        
                        if (resp.data.success) {
                            // Update affected products locally to 'uncategorized'
                            await Promise.all(affectedProducts.map(p => 
                                axios.put(`http://${mongoIp}:3001/api/products/${p.id}`, { 
                                    category: 'uncategorized',
                                    businessId: isFirebaseLegacy ? null : businessId,
                                    firebaseLegacy: isFirebaseLegacy,
                                    updatedAt: new Date().toISOString()
                                }, { timeout: 3000 })
                            ));
                            savedLocally = true;
                            
                            // Optimistic UI Update: Update store immediately
                            const { products, categories } = useMenuStore.getState();
                            useMenuStore.setState({ 
                                categories: categories.filter(c => c.id !== categoryId),
                                products: products.map(p => p.category === categoryId ? { ...p, category: 'uncategorized' } : p)
                            });

                            if (selectedCategory === categoryId) setSelectedCategory('all');
                        }
                    }

                    if (savedLocally) {
                        // Trigger immediate sync
                        syncMenu('menu-page', activeBranchId, businessId, isFirebaseLegacy, true);
                    }
                } catch (err: any) {
                    console.error("Local product/category action failed:", err);
                    alert(`Failed to perform local action: ${err.message || 'Local server offline'}`);
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    return;
                }

                if (!savedLocally) {
                    alert("Local server returned failure.");
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    return;
                }
            }

            if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                if (confirmModal.type === 'delete') {
                    await deleteDoc(doc(db, 'products', confirmModal.itemId));
                } else if (confirmModal.type === 'toggle') {
                    await updateDoc(doc(db, 'products', confirmModal.itemId), {
                        isAvailable: !confirmModal.currentStatus,
                        businessId: isFirebaseLegacy ? null : businessId,
                        firebaseLegacy: isFirebaseLegacy,
                    });
                } else if (confirmModal.type === 'deleteCategory') {
                    const categoryId = confirmModal.itemId;
                    const batchSize = 100;
                    const affectedProducts = menuItems.filter(p => p.category === categoryId);

                    await deleteDoc(doc(db, 'categories', categoryId));

                    for (let i = 0; i < affectedProducts.length; i += batchSize) {
                        const chunk = affectedProducts.slice(i, i + batchSize);
                        await Promise.all(chunk.map(p =>
                            updateDoc(doc(db, 'products', p.id), { 
                                category: 'uncategorized',
                                businessId: isFirebaseLegacy ? null : businessId,
                                firebaseLegacy: isFirebaseLegacy,
                            })
                        ));
                    }

                    if (selectedCategory === categoryId) setSelectedCategory('all');
                }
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

    const handleBatchUpdateProducts = async (updatesMap: Record<string, Partial<MenuItem>>) => {
        const itemIds = Object.keys(updatesMap);
        if (itemIds.length === 0) return;

        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

        // 1. Optimistic Store Update
        const currentProducts = useMenuStore.getState().products;
        const updatedProducts = currentProducts.map(p => {
            if (!updatesMap[p.id]) return p;
            const itemUpdates = updatesMap[p.id];
            return {
                ...p,
                ...itemUpdates,
                inventoryConfig: itemUpdates.inventoryConfig
                    ? { ...(p.inventoryConfig || {}), ...itemUpdates.inventoryConfig }
                    : p.inventoryConfig
            };
        });
        useMenuStore.setState({ products: updatedProducts });

        // 2. Persist batch to DB
        if (isSqliteLocalEnabled) {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            for (const id of itemIds) {
                const itemUpdates = updatesMap[id];
                const rows = await sqliteService.query('SELECT data FROM products WHERE id = ?', [id]);
                if (rows.length > 0) {
                    const productData = { ...JSON.parse(rows[0].data), ...itemUpdates, updatedAt: new Date().toISOString() };
                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            await updateDoc(doc(db, 'products', id), itemUpdates);
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Menu Batch Edit Sync] Firestore update failed:', fbErr);
                        }
                    }
                    await sqliteService.run(
                        'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [id, JSON.stringify(productData), new Date().toISOString(), syncStatus]
                    );
                }
            }
        } else if (isMongoLocalEnabled) {
            await Promise.all(itemIds.map(id =>
                axios.put(`http://${mongoIp}:3001/api/products/${id}`, updatesMap[id], { timeout: 3000 })
            ));
        } else {
            await Promise.all(itemIds.map(id =>
                updateDoc(doc(db, 'products', id), updatesMap[id])
            ));
        }
    };

    return (
        <div className="space-y-4 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 px-2 sm:px-4 md:px-0 w-full overflow-hidden min-w-0">
            <MenuStats
                {...stats}
                layout={layout}
                onLayoutChange={setLayout}
            />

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
                        onManageCompanies={() => setIsCompanyModalOpen(true)}
                        onOpenMoreActions={features?.dataImport !== false ? () => setIsMoreActionsModalOpen(true) : undefined}
                        onImportData={features?.dataImport !== false ? () => setIsImportModalOpen(true) : undefined}
                        onEditCategory={(cat) => {
                            setEditingCategory(cat);
                            setIsCategoryModalOpen(true);
                        }}
                        onDeleteCategory={handleDeleteCategory}
                        advancedFilter={advancedFilter}
                        onAdvancedFilterChange={setAdvancedFilter}
                        counts={warningCounts}
                        selectedCount={selectedItemIds.length}
                        totalVisibleCount={Math.min(filteredItems.length, displayLimit)}
                        isAllSelected={
                            filteredItems.slice(0, displayLimit).length > 0 &&
                            filteredItems.slice(0, displayLimit).every(i => selectedItemIds.includes(i.id))
                        }
                        onSelectAll={handleSelectAll}
                        onClearSelection={() => setSelectedItemIds([])}
                        onBulkDelete={handleBulkDelete}
                    />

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
                    ) : layout === 'sheet' ? (
                        <MenuSheetView
                            items={filteredItems.slice(0, displayLimit)}
                            categories={categories}
                            companies={companies}
                            selectedItemIds={selectedItemIds}
                            onSelectAll={handleSelectAll}
                            onSelectItem={handleItemSelect}
                            onEditFull={handleEdit}
                            onDelete={handleDelete}
                            onToggleStatus={(id, currentStatus) => handleToggleAvailability(id, currentStatus)}
                            onBatchUpdate={handleBatchUpdateProducts}
                            hasMore={filteredItems.length > displayLimit}
                            remainingCount={filteredItems.length - displayLimit}
                            onLoadMore={() => setDisplayLimit(prev => prev + 50)}
                        />
                    ) : (
                        <>
                            <div className={layout === 'table' ? "space-y-3 pb-4" : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 md:gap-6 pb-4"}>
                                {filteredItems.slice(0, displayLimit).map((item) => {
                                    const categoryLabel = categories.find(c => c.id === item.category || ((c.label || c.name || '').toLowerCase() === (item.category || '').toLowerCase()))?.label || (item.category && item.category !== 'General' ? item.category : 'Uncategorized');
                                    const companyLabel = companies.find(c => c.id === item.company || (c.name && c.name.toLowerCase() === (item.company || '').toLowerCase()))?.name || item.company || '';
                                    return (
                                        <MenuItemCard
                                            key={item.id}
                                            item={item}
                                            categoryLabel={categoryLabel}
                                            companyLabel={companyLabel}
                                            inventory={inventoryMap}
                                            onDelete={handleDelete}
                                            onEdit={handleEdit}
                                            onToggle={handleToggleAvailability}
                                            isTable={layout === 'table'}
                                            isSelected={selectedItemIds.includes(item.id)}
                                            onSelect={handleItemSelect}
                                            onViewStock={(it) => {
                                                setSelectedStockItem(it);
                                                setIsStockModalOpen(true);
                                            }}
                                        />
                                    );
                                })}
                            </div>

                            {filteredItems.length > displayLimit && (
                                <div className="flex justify-center pt-4 pb-12">
                                    <button
                                        type="button"
                                        onClick={() => setDisplayLimit(prev => prev + 50)}
                                        className="flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-black text-[10px] font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-xl shadow-primary/20"
                                    >
                                        Load More Items ({filteredItems.length - displayLimit} remaining)
                                    </button>
                                </div>
                            )}
                        </>
                    )}

            {isModalOpen && (
                <MenuModal
                    editingItem={editingItem}
                    categories={categories}
                    menuItems={menuItems}
                    onClose={() => setIsModalOpen(false)}
                    onEditItem={(item) => setEditingItem(item)}
                />
            )}

            {isCategoryModalOpen && (
                <CategoryModal
                    editingCategory={editingCategory}
                    categories={categories}
                    onClose={() => setIsCategoryModalOpen(false)}
                />
            )}

            {isCompanyModalOpen && (
                <CompanyManagementModal
                    onClose={() => setIsCompanyModalOpen(false)}
                />
            )}

            {isStockModalOpen && selectedStockItem && (
                <StockDetailModal
                    item={selectedStockItem}
                    inventory={inventoryMap}
                    onClose={() => setIsStockModalOpen(false)}
                />
            )}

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

            <MoreActionsModal
                isOpen={isMoreActionsModalOpen}
                onClose={() => setIsMoreActionsModalOpen(false)}
                onNewData={() => setIsImportModalOpen(true)}
                onUpdateData={() => setIsUpdateModalOpen(true)}
                onAddInventory={() => setIsInventoryAddModalOpen(true)}
            />

            <DataImportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                targetEntity="items"
            />

            <DataUpdateModal
                isOpen={isUpdateModalOpen}
                onClose={() => setIsUpdateModalOpen(false)}
            />

            <InventoryAddModal
                isOpen={isInventoryAddModalOpen}
                onClose={() => setIsInventoryAddModalOpen(false)}
            />
        </div>
    );
}
