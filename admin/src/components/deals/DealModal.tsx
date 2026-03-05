import { useState, useEffect, useRef, type FormEvent } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, updateDoc, doc, serverTimestamp, getDocs, query, where } from 'firebase/firestore';
import { X, Gift, Minus, Plus, Image, CheckCircle2, DollarSign, Link, Trash2, Search } from 'lucide-react';
import { uploadToFirebase } from '../../utils/firebaseStorage';
import { useAuth } from '../../context/AuthContext';
import { useMenuStore } from '../../store/useMenuStore';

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

interface Product {
    id: string;
    title: string;
    price: number;
    costPrice: number;
    imageUrl: string;
    variants?: Variant[];
}

export default function DealModal({ onClose, editingDeal }: DealModalProps) {
    const { activeBranchId } = useAuth();
    const [loading, setLoading] = useState(false);
    const [products, setProducts] = useState<Product[]>([]);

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
        }[],
        branchIds: editingDeal?.branchIds || (editingDeal?.branchId ? [editingDeal.branchId] : (activeBranchId === 'all' ? [] : [activeBranchId])),
        showOnAllBranches: editingDeal
            ? ((editingDeal.branchIds || []).includes('all') || editingDeal.branchId === 'all')
            : true
    });

    const [searchTerm, setSearchTerm] = useState('');
    const [isSelectionCollapsed, setIsSelectionCollapsed] = useState(false);
    const [isIncludedCollapsed, setIsIncludedCollapsed] = useState(false);
    const [productsLoading, setProductsLoading] = useState(true);
    const { branches } = useMenuStore();

    // Simple session-level cache for products
    const PRODUCTS_CACHE_KEY = 'admin_products_cache';

    useEffect(() => {
        const fetchProducts = async () => {
            setProductsLoading(true);
            try {
                // Try to get from session storage first for "instant" load
                const cached = sessionStorage.getItem(PRODUCTS_CACHE_KEY);
                if (cached) {
                    setProducts(JSON.parse(cached));
                    setProductsLoading(false);
                }

                let q = collection(db, 'products');
                const branchToUse = activeBranchId;
                if (branchToUse && branchToUse !== 'all') {
                    q = query(q, where('branchIds', 'array-contains', branchToUse)) as any;
                }

                const querySnapshot = await getDocs(q);
                const productsData = querySnapshot.docs.map(doc => ({
                    id: doc.id,
                    title: doc.data().title || '',
                    price: doc.data().price || 0,
                    costPrice: doc.data().costPrice || 0,
                    imageUrl: doc.data().imageUrl || '',
                    variants: doc.data().variants || []
                })) as Product[];

                setProducts(productsData);
                sessionStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(productsData));
            } catch (error) {
                console.error("Error fetching products:", error);
            } finally {
                setProductsLoading(false);
            }
        };
        fetchProducts();
    }, []);

    const filteredProducts = products.filter(p =>
        p.title.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const calculateTotals = (items: any[]) => {
        const originalPrice = items.reduce((total, item) => total + (item.price * item.quantity), 0);
        const costPrice = items.reduce((total, item) => total + (item.costPrice * item.quantity), 0);
        return { originalPrice, costPrice };
    };

    const handleAddItem = (product: Product, variant?: Variant) => {
        const existingItem = formData.items.find((i: any) =>
            variant ? (i.productId === product.id && i.variantId === variant.id) : (i.productId === product.id && !i.variantId)
        );

        let newItems;
        if (existingItem) {
            newItems = formData.items.map((i: any) => {
                const isMatch = variant
                    ? (i.productId === product.id && i.variantId === variant.id)
                    : (i.productId === product.id && !i.variantId);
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
                variantId: variant?.id || null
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

    const handleRemoveItem = (productId: string, variantId?: string) => {
        const newItems = formData.items.filter((i: any) =>
            variantId ? !(i.productId === productId && i.variantId === variantId) : !(i.productId === productId && !i.variantId)
        );
        const totals = calculateTotals(newItems);
        setFormData({
            ...formData,
            items: newItems,
            originalPrice: totals.originalPrice,
            costPrice: totals.costPrice
        });
    };

    const handleQuantityChange = (productId: string, quantity: number, variantId?: string) => {
        if (quantity < 1) return;
        const newItems = formData.items.map((i: any) => {
            const isMatch = variantId
                ? (i.productId === productId && i.variantId === variantId)
                : (i.productId === productId && !i.variantId);
            return isMatch ? { ...i, quantity } : i;
        });
        const totals = calculateTotals(newItems);
        setFormData({
            ...formData,
            items: newItems,
            originalPrice: totals.originalPrice,
            costPrice: totals.costPrice
        });
    };

    const handleToggleFree = (productId: string, variantId?: string) => {
        const newItems = formData.items.map((i: any) => {
            const isMatch = variantId
                ? (i.productId === productId && i.variantId === variantId)
                : (i.productId === productId && !i.variantId);
            return isMatch ? { ...i, isFree: !i.isFree } : i;
        });
        const totals = calculateTotals(newItems);
        setFormData({
            ...formData,
            items: newItems,
            originalPrice: totals.originalPrice,
            // Cost price doesn't change if item is free for customer
            // costPrice: totals.costPrice 
        });
    };

    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Auto-detect if storage is available
    const isStorageAvailable = !!import.meta.env.VITE_FIREBASE_STORAGE_BUCKET && import.meta.env.VITE_FIREBASE_STORAGE_BUCKET.trim() !== '';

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
            const dataToSave = { ...formData };
            delete (dataToSave as any).showOnAllBranches;

            if (formData.showOnAllBranches) {
                dataToSave.branchIds = ['all'];
            }

            if (dataToSave.branchIds.length === 0) {
                alert("Please select at least one branch for this deal.");
                setLoading(false);
                return;
            }

            const dealData = {
                ...dataToSave,
                updatedAt: serverTimestamp(),
            };

            if (editingDeal) {
                await updateDoc(doc(db, 'deals', editingDeal.id), dealData);
            } else {
                await addDoc(collection(db, 'deals'), {
                    ...dealData,
                    createdAt: serverTimestamp()
                });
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
            <div className="relative bg-surface border border-border-subtle w-full max-w-6xl h-full sm:h-[95vh] sm:rounded-[3rem] p-4 sm:p-8 shadow-2xl overflow-hidden flex flex-col">
                <div className="flex justify-between items-center mb-4 sm:mb-5 px-1">
                    <div className="flex flex-col">
                        <h2 className="text-base sm:text-xl font-black text-text-main uppercase tracking-tighter leading-none">
                            {editingDeal ? 'Update Master Deal' : 'Compose New Deal'}
                        </h2>
                        <p className="text-[8px] font-bold text-text-muted uppercase tracking-widest mt-1">Premium Engine • v2.0</p>
                    </div>
                    <button onClick={onClose} className="size-8 sm:size-10 rounded-full hover:bg-surface-lighter text-text-muted hover:text-red-500 transition-all cursor-pointer flex items-center justify-center border border-border-subtle">
                        <X className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 overflow-hidden flex-1">
                    {/* Left Column: Product Selection & Current Items (7 cols) */}
                    <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-6 overflow-hidden">
                        {/* Search & Header Section */}
                        <div className="flex items-center gap-3 px-1">
                            <div className="flex-1 relative group">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-primary transition-colors">
                                    <Search size={16} />
                                </span>
                                <input
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl py-3 pl-12 pr-5 text-sm outline-none focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-text-muted"
                                    placeholder="Search products by name..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        </div>

                        {/* Product Catalog Section */}
                        <div className={`bg-surface-light rounded-3xl border border-border-subtle flex flex-col overflow-hidden transition-all duration-300 ${isSelectionCollapsed ? 'max-h-[60px]' : 'max-h-[400px] flex-1'}`}>
                            <div
                                onClick={() => setIsSelectionCollapsed(!isSelectionCollapsed)}
                                className="p-5 flex justify-between items-center cursor-pointer hover:bg-white/5 transition-colors border-b border-border-subtle/50"
                            >
                                <div className="flex items-center gap-2">
                                    <h3 className="text-xs font-black text-primary uppercase tracking-[0.2em]">Product Catalog</h3>
                                    <span className="text-[10px] font-bold text-text-muted bg-surface py-0.5 px-2 rounded-full border border-border-subtle">{filteredProducts.length} Found</span>
                                </div>
                                <button type="button" className={`transition-transform duration-300 ${isSelectionCollapsed ? 'rotate-180' : ''}`}>
                                    <Minus className="w-4 h-4 text-text-muted" />
                                </button>
                            </div>

                            {!isSelectionCollapsed && (
                                <div className="p-4 sm:p-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 overflow-y-auto no-scrollbar">
                                    {productsLoading ? (
                                        [1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                                            <div key={i} className="aspect-square bg-surface border border-border-subtle rounded-2xl animate-pulse"></div>
                                        ))
                                    ) : filteredProducts.length === 0 ? (
                                        <div className="col-span-full py-10 text-center text-text-muted uppercase text-[10px] font-black tracking-widest italic opacity-50">
                                            No products match your search
                                        </div>
                                    ) : (
                                        filteredProducts.map(product => {
                                            const itemsInCategory = formData.items.filter((i: any) => i.productId === product.id);
                                            const itemCount = itemsInCategory.reduce((sum: number, i: any) => sum + i.quantity, 0);
                                            return (
                                                <div key={product.id} className="relative group/card">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (product.variants && product.variants.length > 0) return;
                                                            handleAddItem(product);
                                                        }}
                                                        className={`w-full aspect-square bg-surface border border-border-subtle rounded-2xl transition-all flex flex-col items-center justify-center p-3 gap-2 
                                                            ${product.variants && product.variants.length > 0 ? 'cursor-default transition-none' : 'hover:border-primary hover:shadow-lg hover:shadow-primary/5 cursor-pointer'}
                                                            ${itemCount > 0 ? 'border-primary/50' : ''}`}
                                                    >
                                                        <div className="size-10 sm:size-14 rounded-xl overflow-hidden border border-border-subtle shadow-sm bg-surface-lighter">
                                                            <img src={product.imageUrl} alt={product.title} className="w-full h-full object-cover group-hover/card:scale-110 transition-transform" />
                                                        </div>
                                                        <div className="text-center min-w-0 w-full">
                                                            <p className="text-[9px] sm:text-[11px] font-bold text-text-main truncate uppercase tracking-tighter">{product.title}</p>
                                                            {(!product.variants || product.variants.length === 0) && (
                                                                <p className="text-[9px] text-primary font-black uppercase">{product.price.toFixed(0)}</p>
                                                            )}
                                                        </div>
                                                    </button>

                                                    {itemCount > 0 && (
                                                        <div className="absolute -top-1.5 -right-1.5 size-5 sm:size-6 rounded-full bg-primary text-black flex items-center justify-center text-[10px] font-black shadow-lg border-2 border-surface animate-in zoom-in-50 duration-300">
                                                            {itemCount}
                                                        </div>
                                                    )}

                                                    {/* Variants Overlay Selection */}
                                                    {product.variants && product.variants.length > 0 && (
                                                        <div className="absolute inset-0 bg-surface/95 opacity-0 group-hover/card:opacity-100 transition-opacity rounded-2xl flex flex-col p-2 gap-1 overflow-y-auto no-scrollbar border border-primary/20 backdrop-blur-sm">
                                                            <p className="text-[8px] font-black text-text-muted uppercase text-center mb-1 py-1 border-b border-border-subtle tracking-widest">Select Variant</p>
                                                            {product.variants.map(v => (
                                                                <button
                                                                    key={v.id}
                                                                    type="button"
                                                                    onClick={() => handleAddItem(product, v)}
                                                                    className="w-full py-1.5 px-2 bg-primary/5 border border-primary/10 rounded-lg text-[8px] font-bold text-primary hover:bg-primary hover:text-black transition-all uppercase tracking-tighter text-center"
                                                                >
                                                                    {v.label} - {v.price.toFixed(0)}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Included Items Section */}
                        <div className={`bg-surface-light rounded-3xl border border-border-subtle flex flex-col overflow-hidden transition-all duration-300 ${isIncludedCollapsed ? 'max-h-[60px]' : 'flex-1 min-h-[300px]'}`}>
                            <div
                                onClick={() => setIsIncludedCollapsed(!isIncludedCollapsed)}
                                className="p-5 flex justify-between items-center cursor-pointer hover:bg-white/5 transition-colors border-b border-border-subtle/50"
                            >
                                <div className="flex items-center gap-2">
                                    <h3 className="text-xs font-black text-primary uppercase tracking-[0.2em]">Included Items</h3>
                                    <span className="text-[10px] font-bold text-text-muted bg-surface py-0.5 px-2 rounded-full border border-border-subtle">{formData.items.length} Items</span>
                                </div>
                                <button type="button" className={`transition-transform duration-300 ${isIncludedCollapsed ? 'rotate-180' : ''}`}>
                                    <Minus className="w-4 h-4 text-text-muted" />
                                </button>
                            </div>

                            {!isIncludedCollapsed && (
                                <div className="p-4 sm:p-6 space-y-3 overflow-y-auto no-scrollbar scroll-smooth">
                                    {formData.items.length === 0 ? (
                                        <div className="h-full flex flex-col items-center justify-center text-text-muted/40 italic py-20 text-center gap-4">
                                            <div className="size-20 rounded-full border-2 border-dashed border-border-subtle flex items-center justify-center opacity-20">
                                                <Plus className="w-10 h-10" />
                                            </div>
                                            <p className="text-xs font-bold uppercase tracking-widest">No products in your deal</p>
                                        </div>
                                    ) : (
                                        formData.items.map((item: any) => {
                                            const productImg = products.find(p => p.id === item.productId)?.imageUrl;
                                            return (
                                                <div key={item.variantId ? `${item.productId}-${item.variantId}` : item.productId} className="flex flex-col sm:flex-row sm:items-center gap-4 bg-surface p-4 rounded-[1.5rem] border border-border-subtle group hover:border-primary/20 transition-all shadow-sm relative animate-in slide-in-from-left duration-300">
                                                    <div className="flex items-center gap-4 flex-1">
                                                        <div className="size-12 rounded-2xl overflow-hidden border border-border-subtle bg-black/5 shrink-0 shadow-lg">
                                                            <img src={productImg} alt={item.productTitle} className="w-full h-full object-cover" />
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <p className="text-sm font-black text-text-main tracking-tight line-clamp-1">{item.productTitle}</p>
                                                                {item.variantLabel && (
                                                                    <span className="text-[8px] px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary font-black uppercase tracking-tighter">{item.variantLabel}</span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-2 mt-1">
                                                                {item.isFree ? (
                                                                    <span className="text-primary font-black uppercase text-[8px] bg-primary/20 border border-primary/30 px-2 py-0.5 rounded-full tracking-widest">FREE GIFT</span>
                                                                ) : (
                                                                    <p className="text-[10px] font-mono font-bold text-text-muted">{item.price.toFixed(0)} × {item.quantity}</p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center justify-between sm:justify-end gap-3 px-1 sm:px-0">
                                                        <div className="flex items-center gap-1.5 bg-surface-lighter p-1.5 rounded-2xl border border-border-subtle">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleToggleFree(item.productId, item.variantId)}
                                                                className={`size-8 flex items-center justify-center rounded-xl transition-all ${item.isFree ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main hover:bg-surface-light border border-transparent hover:border-border-subtle'}`}
                                                                title={item.isFree ? "Mark as Paid" : "Mark as FREE GIFT"}
                                                            >
                                                                {item.isFree ? <Gift size={16} /> : <DollarSign size={16} />}
                                                            </button>
                                                            <div className="w-px h-5 bg-border-subtle mx-1"></div>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleQuantityChange(item.productId, item.quantity - 1, item.variantId)}
                                                                className="size-8 flex items-center justify-center text-text-muted hover:text-red-500 transition-colors hover:bg-red-500/10 rounded-xl"
                                                            >
                                                                <Minus className="w-4 h-4" />
                                                            </button>
                                                            <span className="text-sm font-black text-text-main w-8 text-center font-mono">{item.quantity}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleQuantityChange(item.productId, item.quantity + 1, item.variantId)}
                                                                className="size-8 flex items-center justify-center text-text-muted hover:text-primary transition-colors hover:bg-primary/10 rounded-xl"
                                                            >
                                                                <Plus className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveItem(item.productId, item.variantId)}
                                                            className="size-10 flex items-center justify-center text-red-500/20 hover:text-red-500 hover:bg-red-500/10 rounded-2xl transition-all border border-transparent hover:border-red-500/20"
                                                        >
                                                            <Trash2 size={20} />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right Column: Deal Details (5 cols) */}
                    <div className="lg:col-span-5 space-y-6 overflow-y-auto no-scrollbar pb-6">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between px-1">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Deal Thumbnail</label>
                                {!isStorageAvailable && (
                                    <span className="text-[8px] font-black bg-red-500/10 text-red-500 px-2 py-0.5 rounded-full uppercase tracking-tighter">Only Links Supported</span>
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
                                className={`aspect-video w-full rounded-3xl border border-border-subtle overflow-hidden relative group transition-all flex items-center justify-center 
                                    ${!isStorageAvailable ? (formData.imageUrl ? 'cursor-default' : 'cursor-not-allowed') : 'cursor-pointer hover:border-primary/50'} 
                                    ${isUploading ? 'cursor-wait opacity-70' : ''}`}
                            >
                                {isUploading ? (
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="size-10 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Uploading...</p>
                                    </div>
                                ) : formData.imageUrl ? (
                                    <>
                                        <img src={formData.imageUrl} className="w-full h-full object-cover transition-opacity" alt="Deal Preview" />
                                        {isStorageAvailable && (
                                            <div className="absolute inset-0 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/20">
                                                <Plus className="w-8 h-8 text-primary mb-2" />
                                                <span className="text-[10px] font-bold uppercase text-white tracking-widest">Change Media</span>
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center text-text-muted gap-4 transition-colors">
                                        <div className={`size-16 rounded-full bg-surface-lighter flex items-center justify-center border border-border-subtle ${isStorageAvailable ? 'group-hover:border-primary/20 group-hover:text-primary' : ''}`}>
                                            {isStorageAvailable ? <Image className="w-10 h-10 opacity-50" /> : <Link className="w-10 h-10 opacity-20" />}
                                        </div>
                                        <div className="text-center px-4">
                                            <p className="text-[11px] font-black uppercase tracking-widest">
                                                {isStorageAvailable ? 'Capture Media' : 'Paste Image Link'}
                                            </p>
                                            <p className="text-[9px] text-text-muted/70 mt-1 uppercase italic">
                                                {isStorageAvailable ? 'Browse or Drag & Drop' : 'Direct links will preview here'}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Thumbnail URL</label>
                                <input
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-4 px-5 text-text-main text-xs focus:ring-2 focus:ring-primary/20 outline-none transition-all placeholder:text-text-muted"
                                    value={formData.imageUrl}
                                    onChange={e => setFormData({ ...formData, imageUrl: e.target.value })}
                                    placeholder="Paste direct image link here..."
                                />
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Deal Title</label>
                                <input
                                    required
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-4 px-5 text-text-main focus:ring-2 focus:ring-primary/20 outline-none transition-all placeholder:text-text-muted"
                                    value={formData.title}
                                    onChange={e => setFormData({ ...formData, title: e.target.value })}
                                    placeholder="e.g. Weekend Feast"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Summary Description</label>
                                <textarea
                                    required
                                    rows={3}
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-4 px-5 text-text-main focus:ring-2 focus:ring-primary/20 outline-none transition-all resize-none text-sm placeholder:text-text-muted"
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    placeholder="Briefly explain what's in the deal..."
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4 bg-primary/5 p-6 rounded-3xl border border-primary/10">
                                <div className="space-y-1">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest">Total Value</label>
                                    <p className="text-2xl font-mono font-black text-text-muted">{formData.originalPrice.toFixed(2)}</p>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[9px] font-black text-primary uppercase tracking-widest">Deal Price</label>
                                    <input
                                        required
                                        type="number"
                                        step="0.01"
                                        className="w-full bg-transparent border-b-2 border-primary/30 py-1 text-2xl font-mono font-black text-text-main focus:border-primary outline-none transition-all placeholder:text-text-muted"
                                        value={formData.price || ''}
                                        onChange={e => {
                                            const val = e.target.value;
                                            setFormData({ ...formData, price: val === '' ? 0 : parseFloat(val) });
                                        }}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 bg-red-500/5 p-6 rounded-3xl border border-red-500/10">
                                <div className="space-y-1">
                                    <div className="flex justify-between items-center">
                                        <label className="text-[9px] font-black text-text-muted uppercase tracking-widest">Total Cost</label>
                                        <span className={`text-[9px] font-black uppercase ${(formData.price - formData.costPrice) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                            Profit: {(formData.price - formData.costPrice).toFixed(0)}
                                        </span>
                                    </div>
                                    <input
                                        required
                                        type="number"
                                        step="0.01"
                                        className="w-full bg-transparent border-b-2 border-red-500/30 py-1 text-2xl font-mono font-black text-text-main focus:border-red-500 outline-none transition-all placeholder:text-text-muted"
                                        value={formData.costPrice || ''}
                                        onChange={e => {
                                            const val = e.target.value;
                                            setFormData({ ...formData, costPrice: val === '' ? 0 : parseFloat(val) });
                                        }}
                                    />
                                </div>
                                <div className="space-y-1 flex flex-col justify-center">
                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest">Margin</label>
                                    <p className={`text-2xl font-mono font-black ${(formData.price - formData.costPrice) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                        {formData.price > 0 ? (((formData.price - formData.costPrice) / formData.price) * 100).toFixed(1) : 0}%
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 p-4 bg-surface-light rounded-2xl border border-border-subtle">
                                <label className="inline-flex items-center cursor-pointer">
                                    <input
                                        className="sr-only peer"
                                        type="checkbox"
                                        checked={formData.isActive}
                                        onChange={e => setFormData({ ...formData, isActive: e.target.checked })}
                                    />
                                    <div className="relative w-11 h-6 bg-gray-300 dark:bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                    <span className="ms-3 text-[10px] font-black text-text-muted uppercase tracking-widest">Active Status</span>
                                </label>
                            </div>

                            <div className="space-y-4">
                                <div className="flex items-center justify-between bg-surface-lighter p-3 rounded-xl border border-border-subtle">
                                    <div className="flex flex-col gap-0.5">
                                        <label className="text-[10px] font-black text-text-main uppercase tracking-widest leading-none">Show on All Branches</label>
                                        <p className="text-[9px] text-text-muted font-bold uppercase tracking-tighter">Will be visible at every location</p>
                                    </div>
                                    <label className="inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="sr-only peer"
                                            checked={formData.showOnAllBranches}
                                            onChange={e => setFormData({ ...formData, showOnAllBranches: e.target.checked })}
                                        />
                                        <div className="relative w-9 h-5 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                                    </label>
                                </div>

                                {!formData.showOnAllBranches && (
                                    <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                                        <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1 text-primary">Target Branches</label>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-1 max-h-40 overflow-y-auto no-scrollbar p-1">
                                            {branches.map(b => (
                                                <label key={b.id} className={`flex items-center gap-2 p-3 bg-surface-lighter border rounded-xl cursor-pointer hover:border-primary/50 transition-all ${formData.branchIds.includes(b.id) ? 'border-primary bg-primary/5' : 'border-border-subtle'} `}>
                                                    <input
                                                        type="checkbox"
                                                        className="sr-only"
                                                        checked={formData.branchIds.includes(b.id)}
                                                        onChange={(e) => {
                                                            const newIds = e.target.checked
                                                                ? [...formData.branchIds, b.id]
                                                                : formData.branchIds.filter((id: string) => id !== b.id);
                                                            setFormData({ ...formData, branchIds: newIds });
                                                        }}
                                                    />
                                                    <div className={`size-3.5 rounded border flex items-center justify-center transition-all ${formData.branchIds.includes(b.id) ? 'bg-primary border-primary' : 'bg-surface border-border-subtle'} `}>
                                                        {formData.branchIds.includes(b.id) && <X size={10} className="text-black rotate-45" />}
                                                    </div>
                                                    <span className="text-[10px] font-bold text-text-main uppercase tracking-tight line-clamp-1">{b.name}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="flex gap-3 pt-4">
                            <button
                                type="button"
                                onClick={onClose}
                                className="flex-1 px-6 py-4 rounded-2xl bg-surface-lighter border border-border-subtle text-text-muted font-bold hover:text-text-main hover:bg-surface-light transition-all text-xs uppercase tracking-widest cursor-pointer"
                            >
                                Discard
                            </button>
                            <button
                                type="submit"
                                disabled={loading || (activeBranchId === 'all' && formData.branchIds.length === 0)}
                                className="flex-[2] py-4 bg-primary text-black font-black rounded-2xl shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                {loading ? (
                                    <div className="size-5 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>
                                ) : (
                                    <CheckCircle2 className="w-5 h-5" />
                                )}
                                <span className="uppercase tracking-widest text-sm">
                                    {(activeBranchId === 'all' && formData.branchIds.length === 0) ? 'Select Branch' : (editingDeal ? 'Update Master Deal' : 'Publish Master Deal')}
                                </span>
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
