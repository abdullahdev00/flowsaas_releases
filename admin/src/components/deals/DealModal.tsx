import { useState, useEffect, useRef, type FormEvent } from 'react';
import { db, dynamicEnv } from '../../firebase';
import { collection, addDoc, updateDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { X, Gift, Minus, Plus, Image, CheckCircle2, DollarSign, Trash2, Search, Link } from 'lucide-react';
import { uploadToFirebase } from '../../utils/firebaseStorage';
import { useAuth } from '../../context/AuthContext';
import { useMenuStore } from '../../store/useMenuStore';
import VariantSelectionModal from '../ordertaker/VariantSelectionModal';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface DealModalProps {
    onClose: () => void;
    editingDeal: any;
}

interface Variant {
    id: string;
    label: string;
    price: number;
    costPrice: number;
    isAvailable: boolean;
}

interface Flavor {
    id: string;
    label: string;
    isAvailable: boolean;
}

interface Product {
    id: string;
    title: string;
    price: number;
    costPrice: number;
    imageUrl: string;
    category: string;
    variants?: Variant[];
    flavors?: Flavor[];
}

export default function DealModal({ onClose, editingDeal }: DealModalProps) {
    const { activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const [loading, setLoading] = useState(false);
    const {
        products: storeProducts,
        loading: storeLoading,
        sync: syncMenu
    } = useMenuStore();
    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();

    const products = storeProducts;
    const productsLoading = storeLoading;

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

    useEffect(() => {
        // Ensure menu data is synced for the modal
        syncMenu('deal-modal', activeBranchId, businessId, isFirebaseLegacy);
    }, [activeBranchId, businessId, isFirebaseLegacy]);

    const [formData, setFormData] = useState({
        title: editingDeal?.title || '',
        price: editingDeal?.price || 0,
        costPrice: editingDeal?.costPrice || 0,
        originalPrice: editingDeal?.originalPrice || 0,
        description: editingDeal?.description || '',
        imageUrl: editingDeal?.imageUrl || '',
        isActive: editingDeal ? editingDeal.isActive : true,
        items: editingDeal?.items || [] as {
            productId: string;
            productTitle: string;
            quantity: number;
            price: number;
            costPrice: number;
            isFree?: boolean;
            variantLabel?: string;
            variantId?: string;
            flavorLabel?: string;
            flavorId?: string;
            selectionType?: 'fixed' | 'category';
            isFlavorDynamic?: boolean;
            isEditable?: boolean;
        }[],
        branchIds: editingDeal?.branchIds || (editingDeal?.branchId ? [editingDeal.branchId] : (activeBranchId === 'all' ? [] : [activeBranchId])),
        showOnAllBranches: editingDeal
            ? ((editingDeal.branchIds || []).includes('all') || (!editingDeal.branchIds?.length && editingDeal.branchId === 'all'))
            : true,
        branchOverrides: editingDeal?.branchOverrides || {} as Record<string, { price?: number; costPrice?: number; isAvailable?: boolean }>
    });

    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProductForOptions, setSelectedProductForOptions] = useState<Product | null>(null);
    const [activeCategory, setActiveCategory] = useState<string>('all');
    const [isSearchMode, setIsSearchMode] = useState(false);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const { branches, categories } = useMenuStore();

    useEffect(() => {
        if (isSearchMode && searchInputRef.current) {
            searchInputRef.current.focus();
        }
    }, [isSearchMode]);

    const filteredProducts = products.filter(p => {
        const matchesSearch = p.title.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = activeCategory === 'all' || p.category === activeCategory;
        return matchesSearch && matchesCategory;
    });

    const calculateTotals = (items: any[]) => {
        const originalPrice = items.reduce((total, item) => total + (item.price * item.quantity), 0);
        const costPrice = items.reduce((total, item) => total + (item.costPrice * item.quantity), 0);
        return { originalPrice, costPrice };
    };

    const handleAddItem = (product: Product, variant?: Variant, flavor?: Flavor) => {
        const existingItem = formData.items.find((i: any) => {
            const variantMatch = variant ? (i.variantId === variant.id) : !i.variantId;
            const flavorMatch = flavor ? (i.flavorId === flavor.id) : !i.flavorId;
            return i.productId === product.id && variantMatch && flavorMatch && i.selectionType !== 'category';
        });

        let newItems;
        if (existingItem) {
            newItems = formData.items.map((i: any) => {
                const variantMatch = variant ? (i.variantId === variant.id) : !i.variantId;
                const flavorMatch = flavor ? (i.flavorId === flavor.id) : !i.flavorId;
                const isMatch = i.productId === product.id && variantMatch && flavorMatch && i.selectionType !== 'category';
                return isMatch ? { ...i, quantity: i.quantity + 1 } : i;
            });
        } else {
            newItems = [...formData.items, {
                productId: product.id,
                productTitle: product.title,
                quantity: 1,
                price: variant ? (variant.price || 0) : (product.price || 0),
                costPrice: variant ? (variant.costPrice || 0) : (product.costPrice || 0),
                isFree: false,
                variantLabel: variant?.label || null,
                variantId: variant?.id || null,
                flavorLabel: flavor?.label || null,
                flavorId: flavor?.id || null,
                selectionType: 'fixed',
                isEditable: false
            }];
        }

        const totals = calculateTotals(newItems);
        setFormData({
            ...formData,
            items: newItems,
            originalPrice: totals.originalPrice,
            costPrice: totals.costPrice,
            price: formData.price === 0 ? totals.originalPrice : formData.price
        });
    };

    const handleAddCategoryChoice = (category: any) => {
        const newItems = [...formData.items, {
            selectionType: 'category',
            categoryId: category.id,
            categoryName: category.label,
            quantity: 1,
            price: 0,
            costPrice: 0,
            isFree: false
        }];

        setFormData({
            ...formData,
            items: newItems
        });
    };

    const handleToggleDynamicFlavor = (index: number) => {
        const newItems = [...formData.items];
        newItems[index] = {
            ...newItems[index],
            isFlavorDynamic: !newItems[index].isFlavorDynamic
        };
        setFormData({ ...formData, items: newItems });
    };

    const handleToggleSwappable = (index: number) => {
        const newItems = [...formData.items];
        newItems[index] = {
            ...newItems[index],
            isEditable: !newItems[index].isEditable
        };
        setFormData({ ...formData, items: newItems });
    };

    const handleRemoveItemByIndex = (index: number) => {
        const newItems = formData.items.filter((_: any, i: number) => i !== index);
        const totals = calculateTotals(newItems);
        setFormData({
            ...formData,
            items: newItems,
            originalPrice: totals.originalPrice,
            costPrice: totals.costPrice
        });
    };

    const handleQuantityChangeByIndex = (index: number, quantity: number) => {
        if (quantity < 1) {
            handleRemoveItemByIndex(index);
            return;
        }
        const newItems = formData.items.map((item: any, i: number) =>
            i === index ? { ...item, quantity } : item
        );
        const totals = calculateTotals(newItems);
        setFormData({
            ...formData,
            items: newItems,
            originalPrice: totals.originalPrice,
            costPrice: totals.costPrice
        });
    };

    const handleToggleFreeByIndex = (index: number) => {
        const newItems = formData.items.map((item: any, i: number) =>
            i === index ? { ...item, isFree: !item.isFree } : item
        );
        const totals = calculateTotals(newItems);
        setFormData({
            ...formData,
            items: newItems,
            originalPrice: totals.originalPrice,
        });
    };


    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Auto-detect if storage is available
    const isStorageAvailable = !!dynamicEnv.storageBucket && dynamicEnv.storageBucket.trim() !== '';

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!isStorageAvailable) return;

        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);

        try {
            const url = await uploadToFirebase(file, 'deals');
            setFormData(prev => ({ ...prev, imageUrl: url }));
        } catch (error: any) {
            alert(`Upload failed: ${error.message}`);
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (formData.items.length === 0) {
            alert("Please add at least one item to the deal.");
            return;
        }
        setLoading(true);

        try {
            // Helper to clean data for Firestore (recursively removes undefined, null, and NaN)
            const cleanData = (data: any): any => {
                if (data === null || data === undefined) return undefined;
                if (typeof data !== 'object' || data instanceof Date) return (typeof data === 'number' && isNaN(data)) ? undefined : data;

                if (Array.isArray(data)) {
                    return data.map(v => cleanData(v)).filter(v => v !== undefined);
                }

                const clean: any = {};
                Object.entries(data).forEach(([key, value]) => {
                    const sanitized = cleanData(value);
                    if (sanitized !== undefined) {
                        clean[key] = sanitized;
                    }
                });
                return Object.keys(clean).length > 0 ? clean : undefined;
            };

            const dataToSave = { ...formData };
            delete (dataToSave as any).showOnAllBranches;

            if (formData.showOnAllBranches) {
                dataToSave.branchIds = ['all'];
                (dataToSave as any).branchId = 'all';
            } else {
                // Remove 'all' (case-insensitive and trimmed) to ensure no conflicts
                dataToSave.branchIds = (dataToSave.branchIds || []).filter((id: any) => 
                    id && String(id).trim().toLowerCase() !== 'all'
                );
                (dataToSave as any).branchId = dataToSave.branchIds[0] || (activeBranchId !== 'all' ? activeBranchId : '');
            }

            if (dataToSave.branchIds.length === 0) {
                alert("Please select at least one branch for this deal.");
                setLoading(false);
                return;
            }

            // Explicitly filter branchOverrides to match current selection
            if (dataToSave.branchOverrides) {
                const filteredOverrides: Record<string, any> = {};
                Object.entries(dataToSave.branchOverrides).forEach(([branchId, overrides]: [string, any]) => {
                    const isSelected = formData.showOnAllBranches ? true : formData.branchIds.includes(branchId);
                    if (isSelected) filteredOverrides[branchId] = overrides;
                });
                dataToSave.branchOverrides = filteredOverrides;
            }

            const dealData = {
                ...cleanData(dataToSave),
                businessId: isFirebaseLegacy ? null : (editingDeal?.businessId || businessId),
                firebaseLegacy: isFirebaseLegacy,
                updatedAt: serverTimestamp(),
            };

            let success = false;
            
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    const dealId = editingDeal?.id || `deal_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const localDealData = {
                        id: dealId,
                        ...cleanData(dataToSave),
                        businessId: isFirebaseLegacy ? null : (editingDeal?.businessId || businessId),
                        firebaseLegacy: isFirebaseLegacy,
                        updatedAt: new Date().toISOString(),
                        createdAt: editingDeal?.createdAt || new Date().toISOString()
                    };

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const fbData = {
                                ...cleanData(dataToSave),
                                businessId: isFirebaseLegacy ? null : (editingDeal?.businessId || businessId),
                                firebaseLegacy: isFirebaseLegacy,
                            };
                            if (editingDeal) {
                                await updateDoc(doc(db, 'deals', editingDeal.id), fbData);
                            } else {
                                await setDoc(doc(db, 'deals', dealId), {
                                    ...fbData,
                                    createdAt: serverTimestamp()
                                });
                            }
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Deals SQLite Sync] Firestore save failed, leaving pending:', fbErr);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO deals (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [dealId, JSON.stringify(localDealData), new Date().toISOString(), syncStatus]
                    );

                    // Force immediate sync
                    useMenuStore.getState().sync('deals-page', activeBranchId, businessId, isFirebaseLegacy, true);

                    onClose();
                    return;
                } catch (err: any) {
                    console.error("SQLite deal save failed:", err);
                    alert(`Failed to save deal locally: ${err.message}`);
                    setLoading(false);
                    return;
                }
            }

            if (isMongoLocalEnabled) {
                try {
                    const finalDealData = {
                        ...dealData,
                        id: editingDeal?.id || `deal_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        updatedAt: new Date().toISOString(),
                        createdAt: editingDeal?.createdAt || new Date().toISOString()
                    };

                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.updateOne('deals', { id: finalDealData.id }, finalDealData, true);

                        useMenuStore.setState(state => {
                            if (editingDeal) {
                                return {
                                    deals: state.deals.map(d => d.id === editingDeal.id ? finalDealData : d)
                                };
                            } else {
                                return {
                                    deals: [...state.deals, finalDealData]
                                };
                            }
                        });
                        success = true;
                        useMenuStore.getState().sync('deals-page', activeBranchId, businessId, isFirebaseLegacy, true);
                    } else {
                        const activeIp = mongoIp || '127.0.0.1';
                        const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                        const controller = new AbortController();
                        const timeoutId = setTimeout(() => controller.abort(), 3000);

                        const response = await fetch(`http://${targetIp}:3001/api/deals`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(finalDealData),
                            signal: controller.signal
                        });
                        clearTimeout(timeoutId);

                        if (response.ok) {
                            const result = await response.json();
                            const savedDeal = result.data || finalDealData;

                            useMenuStore.setState(state => {
                                if (editingDeal) {
                                    return {
                                        deals: state.deals.map(d => d.id === editingDeal.id ? savedDeal : d)
                                    };
                                } else {
                                    return {
                                        deals: [...state.deals, savedDeal]
                                    };
                                }
                            });
                            success = true;
                            useMenuStore.getState().sync('deals-page', activeBranchId, businessId, isFirebaseLegacy, true);
                        }
                    }
                } catch (e: any) {
                    console.error("⚠️ Failed to save to local MongoDB:", e);
                    alert(`Failed to save deal locally: ${e.message || 'Local server offline'}`);
                    setLoading(false);
                    return;
                }

                if (!success) {
                    alert("Local server returned failure.");
                    setLoading(false);
                    return;
                }
            }

            if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                if (editingDeal) {
                    await updateDoc(doc(db, 'deals', editingDeal.id), dealData);
                } else {
                    await addDoc(collection(db, 'deals'), {
                        ...dealData,
                        createdAt: serverTimestamp()
                    });
                }
            }

            onClose();
        } catch (error) {
            console.error("Error saving deal:", error);
            alert("Error saving deal.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-xl" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-6xl max-h-[92vh] sm:rounded-[3rem] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                {/* Fixed Header Section */}
                <div className="flex justify-between items-center p-6 sm:p-8 border-b border-border-subtle/30 bg-surface-light/50 backdrop-blur-sm shrink-0">
                    <div className="flex flex-col">
                        <h2 className="text-base sm:text-xl font-black text-text-main uppercase tracking-tighter leading-none">
                            {editingDeal ? 'Update Master Deal' : 'Compose New Deal'}
                        </h2>
                        <p className="text-[8px] font-bold text-text-muted uppercase tracking-widest mt-1">Premium Engine • v2.0</p>
                    </div>
                    <button onClick={onClose} className="size-8 sm:size-10 rounded-full hover:bg-surface-lighter text-text-muted hover:text-danger transition-all cursor-pointer flex items-center justify-center border border-border-subtle">
                        <X className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                </div>

                {/* Main Scrollable Content */}
                <div className="flex-1 overflow-y-auto no-scrollbar p-6 sm:p-8">
                    <form id="deal-form" onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10">
                        {/* Left Column: Product Selection (7 cols) */}
                        <div className="lg:col-span-7 space-y-6">
                            {/* Unified Search & Category Bar */}
                            <div className="bg-surface-light border border-border-subtle shadow-sm rounded-full relative overflow-hidden group">
                                <div className="absolute -inset-1 bg-gradient-to-r from-primary/0 via-primary/5 to-primary/0 opacity-0 group-hover:opacity-100 transition-opacity duration-1000 pointer-events-none"></div>
                                <div className="flex items-center relative z-10 w-full min-h-[44px]">
                                    {isSearchMode ? (
                                        <div className="flex-1 flex items-center gap-3 px-4 animate-in slide-in-from-right-4 duration-300">
                                            <Search size={18} className="text-primary shrink-0" />
                                            <input
                                                ref={searchInputRef}
                                                type="text"
                                                value={searchTerm}
                                                onChange={(e) => setSearchTerm(e.target.value)}
                                                placeholder="Search products..."
                                                className="flex-1 bg-transparent text-text-main text-sm font-bold outline-none placeholder:text-text-muted/40 uppercase tracking-widest"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSearchTerm('');
                                                    setIsSearchMode(false);
                                                }}
                                                className="size-8 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface transition-all cursor-pointer"
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex-1 overflow-hidden">
                                            <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-2 items-center py-1 px-2">
                                                <button
                                                    type="button"
                                                    onClick={() => { setActiveCategory('all'); setSearchTerm(''); }}
                                                    className={`px-5 py-2 rounded-full font-bold text-[10px] md:text-xs transition-all cursor-pointer whitespace-nowrap shrink-0 border uppercase tracking-widest ${activeCategory === 'all' && !searchTerm
                                                        ? "bg-primary text-black border-primary shadow-[0_0_15px_rgba(212,175,55,0.3)] scale-105"
                                                        : "bg-surface border-border-subtle text-text-muted hover:border-primary/50 hover:text-primary"
                                                        }`}
                                                >
                                                    All
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => { setActiveCategory('dynamic_choices'); setSearchTerm(''); }}
                                                    className={`px-5 py-2 rounded-full font-bold text-[10px] md:text-xs transition-all cursor-pointer whitespace-nowrap shrink-0 border uppercase tracking-widest ${activeCategory === 'dynamic_choices' && !searchTerm
                                                        ? "bg-amber-500 text-black border-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.3)] scale-105"
                                                        : "bg-surface border-border-subtle text-text-muted hover:border-primary/50 hover:text-primary"
                                                        }`}
                                                >
                                                    🎁 Dynamic Choices
                                                </button>
                                                {categories.map((cat) => (
                                                    <button
                                                        key={cat.id}
                                                        type="button"
                                                        onClick={() => { setActiveCategory(cat.id); setSearchTerm(''); }}
                                                        className={`px-5 py-2 rounded-full font-bold text-[10px] md:text-xs transition-all cursor-pointer whitespace-nowrap shrink-0 border uppercase tracking-widest ${activeCategory === cat.id && !searchTerm
                                                            ? "bg-primary text-black border-primary shadow-[0_0_15px_rgba(212,175,55,0.3)] scale-105"
                                                            : "bg-surface border-border-subtle text-text-muted hover:border-primary/50 hover:text-primary"
                                                            }`}
                                                    >
                                                        {cat.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex items-center ml-1 border-l border-border-subtle/50 pl-1 shrink-0 gap-1 mr-1">
                                        {!isSearchMode && (
                                            <button
                                                type="button"
                                                onClick={() => setIsSearchMode(true)}
                                                className="size-10 flex items-center justify-center rounded-full text-text-muted hover:text-primary hover:bg-surface transition-all cursor-pointer"
                                                title="Search Menu"
                                            >
                                                <Search size={18} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Catalog Tabs & Grid */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-end px-1">
                                    <span className="text-[8px] font-bold text-text-muted bg-surface-lighter py-0.5 px-2 rounded-full border border-border-subtle">
                                        {activeCategory === 'dynamic_choices' ? categories.length : filteredProducts.length} Items
                                    </span>
                                </div>
                                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2">
                                    {productsLoading ? (
                                        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => (
                                            <div key={i} className="aspect-square bg-surface-light border border-border-subtle rounded-2xl animate-pulse"></div>
                                        ))
                                    ) : activeCategory !== 'dynamic_choices' ? (
                                        filteredProducts.map(product => {
                                            const itemsInCategory = formData.items.filter((i: any) => i.productId === product.id);
                                            const itemCount = itemsInCategory.reduce((sum: number, i: any) => sum + i.quantity, 0);
                                            const hasOptions = (product.variants && product.variants.length > 0) || (product.flavors && product.flavors.length > 0);

                                            return (
                                                <div key={product.id} className="relative group/card">
                                                    <button
                                                        type="button"
                                                        onClick={() => hasOptions ? setSelectedProductForOptions(product) : handleAddItem(product)}
                                                        className={`w-full aspect-square bg-surface border border-border-subtle rounded-xl transition-all flex flex-col items-center justify-center p-1.5 gap-1 hover:border-primary hover:shadow-lg hover:shadow-primary/10 cursor-pointer ${itemCount > 0 ? 'border-primary/50' : ''}`}
                                                    >
                                                        <div className="size-8 sm:size-10 rounded-lg overflow-hidden border border-border-subtle shadow-sm bg-surface-lighter shrink-0">
                                                            <img src={product.imageUrl} alt={product.title} className="w-full h-full object-cover group-hover/card:scale-110 transition-transform" />
                                                        </div>
                                                        <div className="text-center min-w-0 w-full px-1">
                                                            <p className="text-[7.5px] sm:text-[8.5px] font-bold text-text-main truncate uppercase tracking-tighter leading-tight">{product.title}</p>
                                                            {!hasOptions ? (
                                                                <p className="text-[7.5px] text-primary font-black uppercase">{product.price.toFixed(0)}</p>
                                                            ) : (
                                                                <div className="mt-0.5 flex items-center justify-center gap-1">
                                                                    <div className="size-1 rounded-full bg-primary/30 animate-pulse"></div>
                                                                    <span className="text-[6px] font-black text-primary/60 uppercase tracking-widest italic tracking-wider">Options</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </button>
                                                    {itemCount > 0 && (
                                                        <div className="absolute -top-1 -right-1 size-4 rounded-full bg-primary text-black flex items-center justify-center text-[8px] font-black shadow-lg border border-surface z-20">
                                                            {itemCount}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    ) : (
                                        categories.filter(c => c.label.toLowerCase().includes(searchTerm.toLowerCase())).map(category => {
                                            const categoryItems = formData.items.filter((i: any) => i.selectionType === 'category' && i.categoryId === category.id);
                                            const categoryItemCount = categoryItems.reduce((sum: number, i: any) => sum + i.quantity, 0);

                                            return (
                                                <div key={category.id} className="relative group/card">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleAddCategoryChoice(category)}
                                                        className={`w-full aspect-square bg-surface border border-border-subtle rounded-xl transition-all flex flex-col items-center justify-center p-1.5 gap-1 hover:border-primary hover:shadow-lg hover:shadow-primary/10 cursor-pointer ${categoryItemCount > 0 ? 'border-primary/50' : ''}`}
                                                    >
                                                        <div className="size-8 sm:size-10 rounded-lg overflow-hidden border border-border-subtle shadow-sm bg-primary/5 flex items-center justify-center shrink-0">
                                                            <Gift className={`w-5 h-5 text-primary ${categoryItemCount > 0 ? 'opacity-100' : 'opacity-50'}`} />
                                                        </div>
                                                        <div className="text-center min-w-0 w-full px-1">
                                                            <p className="text-[7.5px] sm:text-[8.5px] font-bold text-text-main truncate uppercase tracking-tighter leading-tight">{category.label}</p>
                                                            <p className="text-[6px] font-black text-primary/60 uppercase tracking-[0.1em] italic">Pick Choice</p>
                                                        </div>
                                                    </button>
                                                    {categoryItemCount > 0 && (
                                                        <div className="absolute -top-1 -right-1 size-4 rounded-full bg-primary text-black flex items-center justify-center text-[8px] font-black shadow-lg border border-surface z-20">
                                                            {categoryItemCount}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>

                            {/* Included Items List */}
                            <div className="space-y-4 pt-4">
                                <div className="flex items-center justify-between px-1">
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Included Items</h3>
                                    <span className="text-[9px] font-bold text-text-muted bg-surface-lighter py-0.5 px-2 rounded-full border border-border-subtle">{formData.items.length} Items</span>
                                </div>
                                <div className="space-y-3">
                                    {formData.items.length === 0 ? (
                                        <div className="py-10 border-2 border-dashed border-border-subtle rounded-3xl flex flex-col items-center justify-center text-text-muted/40 gap-3">
                                            <Plus size={24} className="opacity-20" />
                                            <p className="text-[10px] font-bold uppercase tracking-widest">No products in your deal</p>
                                        </div>
                                    ) : (
                                        formData.items.map((item: any, index: number) => (
                                            <div key={index} className="flex flex-col sm:flex-row sm:items-center gap-4 bg-surface-light p-4 rounded-[1.5rem] border border-border-subtle hover:border-primary/20 transition-all shadow-sm">
                                                <div className="flex items-center gap-4 flex-1">
                                                    <div className="size-10 rounded-xl overflow-hidden border border-border-subtle bg-black/5 shrink-0 shadow-sm flex items-center justify-center">
                                                        {item.selectionType === 'category' ? (
                                                            <Gift className="w-5 h-5 text-primary opacity-40" />
                                                        ) : (
                                                            <img src={products.find(p => p.id === item.productId)?.imageUrl} alt={item.productTitle} className="w-full h-full object-cover" />
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <p className="text-xs font-black text-text-main uppercase tracking-tighter truncate">
                                                                {item.selectionType === 'category' ? `Choice from ${item.categoryName}` : item.productTitle}
                                                            </p>
                                                            {item.selectionType === 'category' && (
                                                                <span className="text-[7px] px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary font-black uppercase italic">Dynamic Choice</span>
                                                            )}
                                                            {item.selectionType === 'category' ? (
                                                                <div className="flex gap-2">
                                                                    <input
                                                                        type="text"
                                                                        placeholder="Variant (e.g. Small)"
                                                                        className="w-28 bg-surface-lighter border border-border-subtle rounded-md px-2 py-1 text-[9px] font-bold text-text-main focus:ring-1 focus:ring-primary outline-none uppercase placeholder:normal-case"
                                                                        value={item.variantLabel || ''}
                                                                        onChange={e => {
                                                                            const newItems = [...formData.items];
                                                                            newItems[index].variantLabel = e.target.value;
                                                                            setFormData({ ...formData, items: newItems });
                                                                        }}
                                                                    />
                                                                    <input
                                                                        type="text"
                                                                        placeholder="Flavor (e.g. Classic)"
                                                                        className="w-28 bg-surface-lighter border border-border-subtle rounded-md px-2 py-1 text-[9px] font-bold text-text-main focus:ring-1 focus:ring-primary outline-none uppercase placeholder:normal-case"
                                                                        value={item.flavorLabel || ''}
                                                                        onChange={e => {
                                                                            const newItems = [...formData.items];
                                                                            newItems[index].flavorLabel = e.target.value;
                                                                            setFormData({ ...formData, items: newItems });
                                                                        }}
                                                                    />
                                                                </div>
                                                            ) : (
                                                                (item.variantLabel || item.flavorLabel) && (
                                                                    <div className="flex gap-1">
                                                                        {item.variantLabel && <span className="text-[7px] px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary font-black uppercase">{item.variantLabel}</span>}
                                                                        {item.flavorLabel && <span className="text-[7px] px-1.5 py-0.5 rounded-full bg-surface-lighter border border-border-subtle text-text-muted font-black uppercase">{item.flavorLabel}</span>}
                                                                    </div>
                                                                )
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2 mt-0.5">
                                                            {item.isFree ? (
                                                                <span className="text-primary font-black uppercase text-[7px] bg-primary/20 border border-primary/30 px-1.5 py-0.5 rounded-full">FREE GIFT</span>
                                                            ) : (
                                                                <p className="text-[9px] font-mono font-bold text-text-muted">{item.price.toFixed(0)} × {item.quantity}</p>
                                                            )}
                                                            {item.selectionType !== 'category' && products.find(p => p.id === item.productId)?.flavors?.length ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleToggleDynamicFlavor(index)}
                                                                    className={`text-[7px] px-1.5 py-0.5 rounded-full border font-black uppercase transition-all ${item.isFlavorDynamic ? 'bg-orange-500/20 border-orange-500/30 text-orange-500' : 'bg-surface-lighter border-border-subtle text-text-muted'}`}
                                                                >
                                                                    {item.isFlavorDynamic ? 'Dynamic Flavor: ON' : 'Dynamic Flavor: OFF'}
                                                                </button>
                                                            ) : null}
                                                            {item.selectionType !== 'category' ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleToggleSwappable(index)}
                                                                    className={`text-[7px] px-1.5 py-0.5 rounded-full border font-black uppercase transition-all ${item.isEditable ? 'bg-green-500/20 border-green-500/30 text-green-500' : 'bg-surface-lighter border-border-subtle text-text-muted'}`}
                                                                >
                                                                    {item.isEditable ? 'Swappable: YES' : 'Swappable: NO'}
                                                                </button>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                                    <div className="flex items-center gap-1.5 bg-surface-lighter p-1 rounded-xl border border-border-subtle">
                                                        <button type="button" onClick={() => handleToggleFreeByIndex(index)} className={`size-7 flex items-center justify-center rounded-lg transition-all ${item.isFree ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main hover:bg-surface-light'}`}>{item.isFree ? <Gift size={12} /> : <DollarSign size={12} />}</button>
                                                        <div className="w-px h-4 bg-border-subtle mx-0.5"></div>
                                                        <button type="button" onClick={() => handleQuantityChangeByIndex(index, item.quantity - 1)} className="size-7 flex items-center justify-center text-text-muted hover:text-danger rounded-lg"><Minus size={12} /></button>
                                                        <span className="text-[10px] font-black text-text-main w-6 text-center font-mono">{item.quantity}</span>
                                                        <button type="button" onClick={() => handleQuantityChangeByIndex(index, item.quantity + 1)} className="size-7 flex items-center justify-center text-text-muted hover:text-primary rounded-lg"><Plus size={12} /></button>
                                                    </div>
                                                    <button type="button" onClick={() => handleRemoveItemByIndex(index)} className="size-8 flex items-center justify-center text-danger/30 hover:text-danger hover:bg-danger/10 rounded-lg transition-all"><Trash2 size={16} /></button>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Right Column: Deal Details (5 cols) */}
                        <div className="lg:col-span-5 space-y-6">
                            {/* Thumbnail Section */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between px-1">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Media Assets</label>
                                    {!isStorageAvailable && (
                                        <span className="text-[8px] font-black bg-danger/10 text-danger px-2 py-0.5 rounded-full uppercase tracking-tighter">Link Only Mode</span>
                                    )}
                                </div>

                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleFileUpload}
                                    accept="image/*"
                                    className="hidden"
                                />

                                <div
                                    onClick={() => {
                                        if (!isStorageAvailable) {
                                            if (!formData.imageUrl) {
                                                alert("Cloud Storage is not configured. Please paste a direct image link below.");
                                            }
                                            return;
                                        }
                                        if (!isUploading) fileInputRef.current?.click();
                                    }}
                                    className={`aspect-video w-full rounded-xl sm:rounded-2xl border border-border-subtle overflow-hidden relative bg-surface-lighter group transition-all flex items-center justify-center 
                                        ${!isStorageAvailable ? (formData.imageUrl ? 'cursor-default' : 'cursor-not-allowed') : 'cursor-pointer hover:border-primary/50'} 
                                        ${isUploading ? 'cursor-wait opacity-70' : ''} `}
                                >
                                    {isUploading ? (
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="size-10 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Uploading...</p>
                                        </div>
                                    ) : formData.imageUrl ? (
                                        <>
                                            <img src={formData.imageUrl} className="w-full h-full object-cover transition-opacity" alt="Preview" />
                                            {isStorageAvailable && (
                                                <div className="absolute inset-0 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
                                                    <Plus className="w-8 h-8 text-primary mb-2" />
                                                    <span className="text-[10px] font-bold uppercase text-white">Change Image</span>
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center text-text-muted gap-4 transition-colors">
                                            <div className={`size-16 rounded-full bg-surface-light flex items-center justify-center border border-border-subtle ${isStorageAvailable ? 'group-hover:border-primary/20 group-hover:text-primary' : ''} `}>
                                                {isStorageAvailable ? <Image className="w-8 h-8 opacity-50" /> : <Link className="w-8 h-8 opacity-20" />}
                                            </div>
                                            <div className="text-center px-4">
                                                <p className="text-[11px] font-black uppercase tracking-widest">
                                                    {isStorageAvailable ? 'Select Image' : 'Paste Image Link'}
                                                </p>
                                                <p className="text-[9px] text-text-muted/70 mt-1 uppercase italic">
                                                    {isStorageAvailable ? 'Browse or Drag & Drop' : 'Direct links will preview here'}
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Image URL</label>
                                    <input
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 sm:py-3 px-4 text-text-main text-[11px] sm:text-xs focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50"
                                        value={formData.imageUrl}
                                        onChange={e => setFormData({ ...formData, imageUrl: e.target.value })}
                                        placeholder="Paste direct image link here..."
                                    />
                                </div>
                            </div>

                            {/* Core Fields */}
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Deal Title</label>
                                    <input required className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3.5 px-4 text-sm font-bold placeholder:text-text-muted/50 outline-none focus:ring-1 focus:ring-primary/20" value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} placeholder="Weekend Feast" />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Included Summary <span className="lowercase text-[8px] opacity-70 italic">(optional)</span></label>
                                    <textarea rows={2} className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3.5 px-4 text-xs font-medium resize-none outline-none focus:ring-1 focus:ring-primary/20" value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} placeholder="Briefly list items..." />
                                </div>
                            </div>

                            {/* Financial Dashboard */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-surface-lighter p-4 rounded-2xl border border-border-subtle">
                                    <label className="text-[8px] font-black text-text-muted uppercase tracking-tighter">Market Value</label>
                                    <p className="text-xl font-mono font-black text-text-muted/70">{formData.originalPrice.toFixed(0)}</p>
                                </div>
                                <div className="bg-primary/5 p-4 rounded-2xl border border-primary/20 flex flex-col justify-center">
                                    <div className="flex items-center justify-between mb-1">
                                        <label className="text-[8px] font-black text-primary uppercase tracking-tighter">Deal Price</label>
                                        {formData.price > 0 && formData.costPrice > 0 && (
                                            <span className={`text-[8px] font-black uppercase ${(formData.price - formData.costPrice) >= 0 ? 'text-green-500' : 'text-danger'} `}>
                                                Profit: {(formData.price - formData.costPrice).toFixed(0)}
                                            </span>
                                        )}
                                    </div>
                                    <input required type="number" className="w-full bg-transparent p-0 text-xl font-mono font-black text-text-main outline-none" value={formData.price || ''} onChange={e => setFormData({ ...formData, price: e.target.value === '' ? 0 : parseFloat(e.target.value) })} />
                                </div>
                            </div>

                            {/* Visibility Grid */}
                            <div className="space-y-3 bg-surface-lighter p-1.5 rounded-2xl border border-border-subtle">
                                <div className="flex items-center justify-between p-3 rounded-xl bg-surface border border-border-subtle/50">
                                    <div className="flex flex-col"><span className="text-[9px] font-black text-text-main uppercase">Show on All Branches</span><span className="text-[7px] text-text-muted uppercase">Visible everywhere</span></div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="sr-only peer"
                                            checked={formData.showOnAllBranches}
                                            onChange={e => {
                                                const isGlobal = e.target.checked;
                                                setFormData(prev => ({
                                                    ...prev,
                                                    showOnAllBranches: isGlobal,
                                                    branchIds: isGlobal ? ['all'] : prev.branchIds.filter((id: string) => id !== 'all')
                                                }));
                                            }}
                                        />
                                        <div className="w-8 h-4.5 bg-border-subtle rounded-full peer peer-checked:bg-primary after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:after:translate-x-3.5"></div>
                                    </label>
                                </div>

                                {!formData.showOnAllBranches && (
                                    <div className="grid grid-cols-2 gap-1.5 max-h-[120px] overflow-y-auto no-scrollbar p-1.5 bg-black/5 rounded-xl border border-border-subtle/30 animate-in fade-in zoom-in-95 duration-200">
                                        {branches.map(b => (
                                            <button
                                                key={b.id}
                                                type="button"
                                                onClick={() => {
                                                    const newIds = formData.branchIds.includes(b.id)
                                                        ? formData.branchIds.filter((id: string) => id !== b.id && id !== 'all')
                                                        : [...formData.branchIds.filter((id: string) => id !== 'all'), b.id];
                                                    setFormData({ ...formData, branchIds: newIds });
                                                }}
                                                className={`flex items-center gap-2 p-2.5 rounded-lg border transition-all text-left ${formData.branchIds.includes(b.id) ? 'bg-primary/10 border-primary text-primary' : 'bg-surface border-border-subtle/50 text-text-muted'}`}
                                            >
                                                <div className={`size-3 rounded border shrink-0 flex items-center justify-center ${formData.branchIds.includes(b.id) ? 'bg-primary border-primary' : 'bg-surface-lighter border-border-subtle'}`}>{formData.branchIds.includes(b.id) && <Plus size={8} className="text-black" />}</div>
                                                <span className="text-[8px] font-black uppercase tracking-tight truncate">{b.name}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Branch Specific Pricing Overrides */}
                            {((formData.showOnAllBranches && branches.length > 1) || (!formData.showOnAllBranches && formData.branchIds.length > 1)) && (
                                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex items-center justify-between px-1">
                                        <div className="flex flex-col">
                                            <h3 className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Location Overrides</h3>
                                            <p className="text-[7px] text-text-muted font-bold uppercase mt-1">Configure unique pricing for specific branches</p>
                                        </div>
                                        <div className="size-6 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
                                            <DollarSign size={10} className="text-primary" />
                                        </div>
                                    </div>

                                    <div className="space-y-2 bg-surface-lighter/50 p-3 rounded-2xl border border-border-subtle/50">
                                        {(formData.showOnAllBranches ? branches : branches.filter(b => formData.branchIds.includes(b.id))).map(branch => (
                                            <div key={branch.id} className="bg-surface border border-border-subtle rounded-xl p-3 flex flex-col gap-3 group/branch hover:border-primary/30 transition-all">
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2">
                                                        <div className="size-2 rounded-full bg-primary/50 group-hover/branch:bg-primary transition-colors"></div>
                                                        <span className="text-[9px] font-black text-text-main uppercase tracking-tight">{branch.name}</span>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[7px] font-bold text-text-muted uppercase">Status:</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const overrides = { ...formData.branchOverrides };
                                                                const current = overrides[branch.id] || {};
                                                                overrides[branch.id] = { ...current, isAvailable: current.isAvailable === false };
                                                                setFormData({ ...formData, branchOverrides: overrides });
                                                            }}
                                                            className={`px-2 py-0.5 rounded-full text-[7px] font-black uppercase transition-all ${formData.branchOverrides[branch.id]?.isAvailable !== false
                                                                    ? 'bg-green-500/10 text-green-500 border border-green-500/20'
                                                                    : 'bg-danger/10 text-danger border border-danger/20'
                                                                }`}
                                                        >
                                                            {formData.branchOverrides[branch.id]?.isAvailable !== false ? 'Active' : 'Hidden'}
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-2 gap-2">
                                                    <div className="relative">
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[8px] font-black text-text-muted">PKR</span>
                                                        <input
                                                            type="number"
                                                            placeholder={`Price: ${formData.price}`}
                                                            className="w-full bg-surface-light border border-border-subtle rounded-lg py-2 pl-9 pr-3 text-[10px] font-bold text-text-main focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/30"
                                                            value={formData.branchOverrides[branch.id]?.price || ''}
                                                            onChange={e => {
                                                                const overrides = { ...formData.branchOverrides };
                                                                const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                                                                overrides[branch.id] = { ...overrides[branch.id], price: val };
                                                                setFormData({ ...formData, branchOverrides: overrides });
                                                            }}
                                                        />
                                                    </div>
                                                    <div className="relative">
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[8px] font-black text-text-muted">COST</span>
                                                        <input
                                                            type="number"
                                                            placeholder={`Cost: ${formData.costPrice}`}
                                                            className="w-full bg-surface-light border border-border-subtle rounded-lg py-2 pl-9 pr-3 text-[10px] font-bold text-text-main focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/30"
                                                            value={formData.branchOverrides[branch.id]?.costPrice || ''}
                                                            onChange={e => {
                                                                const overrides = { ...formData.branchOverrides };
                                                                const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                                                                overrides[branch.id] = { ...overrides[branch.id], costPrice: val };
                                                                setFormData({ ...formData, branchOverrides: overrides });
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </form>
                </div>

                {/* Fixed Footer Bar */}
                <div className="p-6 sm:p-8 bg-surface-light border-t border-border-subtle/50 flex gap-4 shrink-0">
                    <button type="button" onClick={onClose} className="flex-1 px-8 py-4 rounded-2xl bg-surface-lighter border border-border-subtle text-text-muted font-black hover:text-text-main transition-all text-[10px] uppercase tracking-widest cursor-pointer">Discard</button>
                    <button form="deal-form" type="submit" disabled={loading || (!formData.showOnAllBranches && formData.branchIds.length === 0)} className="flex-[2] py-4 bg-primary text-black font-black rounded-2xl shadow-xl shadow-primary/20 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-30">
                        {loading ? <div className="size-5 border-2 border-black/30 border-t-black rounded-full animate-spin"></div> : <CheckCircle2 size={18} />}
                        <span className="uppercase tracking-widest text-xs">
                            {(!formData.showOnAllBranches && formData.branchIds.length === 0) ? 'Assign Branch' : (editingDeal ? 'Update' : 'Create')}
                        </span>
                    </button>
                </div>

                {/* Options Selection Modal Integration */}
                {selectedProductForOptions && (
                    <VariantSelectionModal
                        item={selectedProductForOptions as any}
                        onClose={() => setSelectedProductForOptions(null)}
                        cart={formData.items.map((item: any) => ({
                            id: item.productId,
                            title: item.productTitle,
                            quantity: item.quantity,
                            selectedVariant: item.variantId ? { id: item.variantId, label: item.variantLabel } : undefined,
                            selectedFlavor: item.flavorId ? { id: item.flavorId, label: item.flavorLabel } : undefined
                        }))}
                        onSelect={(variant, flavor) => {
                            handleAddItem(selectedProductForOptions, variant as any, flavor as any);
                            // We don't auto-close so they can fast-add multiple flavors
                        }}
                    />
                )}
            </div>
        </div>
    );
}
