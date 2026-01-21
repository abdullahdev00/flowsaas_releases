import { useState, useEffect, useRef, type FormEvent } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, updateDoc, doc, serverTimestamp, getDocs } from 'firebase/firestore';
import { X, Gift, Minus, Plus, Image, CheckCircle2, DollarSign } from 'lucide-react';
import { uploadToCloudinary } from '../../utils/cloudinary';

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
        }[]
    });

    useEffect(() => {
        const fetchProducts = async () => {
            const querySnapshot = await getDocs(collection(db, 'products'));
            const productsData = querySnapshot.docs.map(doc => ({
                id: doc.id,
                title: doc.data().title || '',
                price: doc.data().price || 0,
                costPrice: doc.data().costPrice || 0,
                imageUrl: doc.data().imageUrl || '',
                variants: doc.data().variants || []
            })) as Product[];
            setProducts(productsData);
        };
        fetchProducts();
    }, []);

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

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);

        try {
            const optimizedUrl = await uploadToCloudinary(file);
            setFormData(prev => ({ ...prev, imageUrl: optimizedUrl }));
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
            const dealData = {
                ...formData,
                updatedAt: serverTimestamp()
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
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-5xl rounded-[2.5rem] p-8 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="flex justify-between items-center mb-8">
                    <h2 className="text-3xl font-black text-text-main uppercase tracking-tighter">
                        {editingDeal ? 'Update Master Deal' : 'Compose New Deal'}
                    </h2>
                    <button onClick={onClose} className="p-2 rounded-full hover:bg-surface-lighter text-text-muted transition-colors cursor-pointer">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10 overflow-hidden">
                    {/* Left Column: Product Selection & Current Items (7 cols) */}
                    <div className="lg:col-span-7 flex flex-col gap-6 overflow-hidden">
                        <div className="bg-surface-light rounded-3xl p-6 border border-border-subtle flex flex-col overflow-hidden max-h-[400px]">
                            <h3 className="text-xs font-black text-primary uppercase tracking-[0.2em] mb-4">Select Products</h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 overflow-y-auto no-scrollbar pr-2">
                                {products.map(product => (
                                    <div key={product.id} className="flex flex-col gap-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (product.variants && product.variants.length > 0) return;
                                                handleAddItem(product);
                                            }}
                                            className={`p-3 bg-surface border border-border-subtle rounded-2xl transition-all flex flex-col items-center gap-2 group ${product.variants && product.variants.length > 0 ? 'cursor-default' : 'hover:border-primary/50 cursor-pointer'}`}
                                        >
                                            <div className="size-12 rounded-lg overflow-hidden border border-border-subtle shadow-sm">
                                                <img src={product.imageUrl} alt={product.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform" />
                                            </div>
                                            <div className="text-center">
                                                <p className="text-[10px] font-bold text-text-main line-clamp-1">{product.title}</p>
                                                <p className="text-[10px] text-primary font-bold">{product.price.toFixed(2)}</p>
                                            </div>
                                        </button>

                                        {/* Variants Dropdown Selection */}
                                        {product.variants && product.variants.length > 0 && (
                                            <div className="px-1 space-y-1">
                                                {product.variants.map(v => (
                                                    <button
                                                        key={v.id}
                                                        type="button"
                                                        onClick={() => handleAddItem(product, v)}
                                                        className="w-full py-1.5 px-2 bg-primary/5 border border-primary/10 rounded-lg text-[8.5px] font-bold text-primary-light hover:bg-primary hover:text-black transition-all uppercase tracking-tighter text-center"
                                                    >
                                                        + {v.label}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="bg-surface-light rounded-3xl p-6 border border-border-subtle flex flex-col overflow-hidden flex-1 min-h-[250px]">
                            <h3 className="text-xs font-black text-primary uppercase tracking-[0.2em] mb-4">Included Items</h3>
                            <div className="space-y-2 overflow-y-auto no-scrollbar pr-2">
                                {formData.items.length === 0 ? (
                                    <div className="h-32 flex items-center justify-center text-gray-600 italic text-sm">
                                        No items added yet. Click a product above.
                                    </div>
                                ) : (
                                    formData.items.map((item: any) => {
                                        const productImg = products.find(p => p.id === item.productId)?.imageUrl;
                                        return (
                                            <div key={item.variantId ? `${item.productId}-${item.variantId}` : item.productId} className="flex items-center gap-4 bg-surface p-3 rounded-2xl border border-border-subtle group hover:border-primary/20 transition-colors shadow-sm">
                                                <div className="size-10 rounded-lg overflow-hidden border border-border-subtle bg-black/5 shrink-0">
                                                    <img src={productImg} alt={item.productTitle} className="w-full h-full object-cover" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-xs font-bold text-text-main truncate">{item.productTitle}</p>
                                                        {item.variantLabel && (
                                                            <span className="text-[8px] px-1.5 py-0.5 rounded-md bg-surface-lighter border border-border-subtle text-text-muted font-bold uppercase">{item.variantLabel}</span>
                                                        )}
                                                    </div>
                                                    <p className="text-[10px] text-text-muted font-mono tracking-wider flex items-center gap-2">
                                                        {item.isFree ? (
                                                            <span className="text-primary font-black uppercase text-[8px] bg-primary/10 px-1.5 py-0.5 rounded-sm">FREE ITEM</span>
                                                        ) : (
                                                            <span>{item.price.toFixed(2)} per unit</span>
                                                        )}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-1.5 bg-surface-lighter p-1 rounded-xl border border-border-subtle">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleFree(item.productId, item.variantId)}
                                                        className={`size-7 flex items-center justify-center rounded-lg transition-all ${item.isFree ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main hover:bg-surface-light'}`}
                                                        title={item.isFree ? "Mark as Paid" : "Mark as FREE GIFT"}
                                                    >
                                                        <span className="">{item.isFree ? <Gift size={16} /> : <DollarSign size={16} />}</span>
                                                    </button>
                                                    <div className="w-px h-4 bg-border-subtle mx-1"></div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleQuantityChange(item.productId, item.quantity - 1, item.variantId)}
                                                        className="size-7 flex items-center justify-center text-text-muted hover:text-text-main transition-colors hover:bg-surface-light rounded-lg"
                                                    >
                                                        <Minus className="w-4 h-4" />
                                                    </button>
                                                    <span className="text-xs font-mono font-black text-text-main w-6 text-center">{item.quantity}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleQuantityChange(item.productId, item.quantity + 1, item.variantId)}
                                                        className="size-7 flex items-center justify-center text-text-muted hover:text-text-main transition-colors hover:bg-surface-light rounded-lg"
                                                    >
                                                        <Plus className="w-4 h-4" />
                                                    </button>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveItem(item.productId, item.variantId)}
                                                    className="size-9 flex items-center justify-center text-red-500/30 hover:text-red-500 hover:bg-red-500/5 rounded-xl transition-all"
                                                >
                                                    <X className="w-5 h-5" />
                                                </button>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Deal Details (5 cols) */}
                    <div className="lg:col-span-5 space-y-6 overflow-y-auto no-scrollbar pb-6">
                        <div className="space-y-4">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest ml-1">Deal Thumbnail</label>

                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleFileUpload}
                                accept="image/*"
                                className="hidden"
                            />

                            <div
                                onClick={() => !isUploading && fileInputRef.current?.click()}
                                className={`aspect-video w-full rounded-3xl border border-border-subtle overflow-hidden bg-surface-lighter relative group cursor-pointer hover:border-primary/50 transition-all flex items-center justify-center ${isUploading ? 'cursor-wait opacity-70' : ''}`}
                            >
                                {isUploading ? (
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="size-10 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Optimizing...</p>
                                    </div>
                                ) : formData.imageUrl ? (
                                    <>
                                        <img src={formData.imageUrl} className="w-full h-full object-cover group-hover:opacity-40 transition-opacity" alt="Deal Preview" />
                                        <div className="absolute inset-0 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/20">
                                            <Plus className="w-8 h-8 text-primary mb-2" />
                                            <span className="text-[10px] font-bold uppercase text-white tracking-widest">Change Media</span>
                                        </div>
                                    </>
                                ) : (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center text-text-muted gap-4 group-hover:text-primary transition-colors">
                                        <div className="size-16 rounded-full bg-surface-light flex items-center justify-center border border-border-subtle group-hover:border-primary/20">
                                            <Image className="w-10 h-10 opacity-50" />
                                        </div>
                                        <div className="text-center">
                                            <p className="text-[11px] font-black uppercase tracking-widest">Capture Media</p>
                                            <p className="text-[9px] text-text-muted/70 mt-1 uppercase italic">Browse or Drag & Drop</p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Thumbnail URL (Optional)</label>
                                <input
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-4 px-5 text-text-main text-xs focus:ring-2 focus:ring-primary/20 outline-none transition-all placeholder:text-text-muted"
                                    value={formData.imageUrl}
                                    onChange={e => setFormData({ ...formData, imageUrl: e.target.value })}
                                    placeholder="Upload above or paste link..."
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
                                            Profit: Rs. {(formData.price - formData.costPrice).toFixed(0)}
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
                                disabled={loading}
                                className="flex-[2] py-4 bg-primary text-black font-black rounded-2xl shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                {loading ? (
                                    <div className="size-5 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>
                                ) : (
                                    <CheckCircle2 className="w-5 h-5" />
                                )}
                                <span className="uppercase tracking-widest text-sm">{editingDeal ? 'Update Master Deal' : 'Publish Master Deal'}</span>
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
