import { useState, useRef, type FormEvent } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { X, Image, List, Plus, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import { uploadToCloudinary } from '../../utils/cloudinary';

interface Variant {
    id: string;
    label: string;
    price: number;
    isAvailable: boolean;
}

interface MenuModalProps {
    onClose: () => void;
    editingItem: any;
    categories: any[];
}

export default function MenuModal({ onClose, editingItem, categories }: MenuModalProps) {
    const [loading, setLoading] = useState(false);

    const [formData, setFormData] = useState({
        title: editingItem?.title || '',
        price: editingItem?.price || 0,
        category: editingItem?.category || (categories.length > 0 ? categories[0].id : ''),
        description: editingItem?.description || '',
        imageUrl: editingItem?.imageUrl || '',
        isAvailable: editingItem ? editingItem.isAvailable : true,
        variants: (editingItem?.variants || []) as Variant[]
    });

    const addVariant = () => {
        const newVariant: Variant = {
            id: Math.random().toString(36).substr(2, 9),
            label: '',
            price: 0,
            isAvailable: true
        };
        setFormData(prev => ({
            ...prev,
            variants: [...prev.variants, newVariant]
        }));
    };

    const removeVariant = (id: string) => {
        setFormData(prev => ({
            ...prev,
            variants: prev.variants.filter(v => v.id !== id)
        }));
    };

    const updateVariant = (id: string, field: keyof Variant, value: any) => {
        setFormData(prev => ({
            ...prev,
            variants: prev.variants.map(v => v.id === id ? { ...v, [field]: value } : v)
        }));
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
        setLoading(true);

        try {
            const itemData = {
                ...formData,
                updatedAt: serverTimestamp()
            };

            if (editingItem) {
                await updateDoc(doc(db, 'products', editingItem.id), itemData);
            } else {
                await addDoc(collection(db, 'products'), {
                    ...itemData,
                    createdAt: serverTimestamp()
                });
            }

            onClose();
        } catch (error) {
            console.error("Error saving menu item:", error);
            alert("Error saving item.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
            <div className="absolute inset-0 bg-black/90 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-white/10 w-full max-w-4xl rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 shadow-2xl overflow-y-auto max-h-[95vh] no-scrollbar">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-lg sm:text-2xl font-black text-white uppercase tracking-widest">
                        {editingItem ? 'Edit Menu Item' : 'Add New Item'}
                    </h2>
                    <button onClick={onClose} className="size-8 rounded-full bg-white/5 flex items-center justify-center text-gray-500 hover:text-white transition-all cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest ml-1">Product Media</label>

                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleFileUpload}
                                accept="image/*"
                                className="hidden"
                            />

                            <div
                                onClick={() => !isUploading && fileInputRef.current?.click()}
                                className={`aspect-video md:aspect-square w-full rounded-xl sm:rounded-2xl border border-white/10 overflow-hidden relative bg-black/50 group cursor-pointer hover:border-primary/50 transition-all flex items-center justify-center ${isUploading ? 'cursor-wait opacity-70' : ''}`}
                            >
                                {isUploading ? (
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="size-10 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Optimizing...</p>
                                    </div>
                                ) : formData.imageUrl ? (
                                    <>
                                        <img src={formData.imageUrl} className="w-full h-full object-cover group-hover:opacity-40 transition-opacity" alt="Preview" />
                                        <div className="absolute inset-0 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/20">
                                            <Plus className="w-8 h-8 text-primary mb-2" />
                                            <span className="text-[10px] font-bold uppercase text-white">Change Image</span>
                                        </div>
                                    </>
                                ) : (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-500 gap-4 group-hover:text-primary transition-colors">
                                        <div className="size-16 rounded-full bg-white/5 flex items-center justify-center border border-white/10 group-hover:border-primary/20">
                                            <Image className="w-8 h-8" />
                                        </div>
                                        <div className="text-center">
                                            <p className="text-[11px] font-black uppercase tracking-widest">Select Image</p>
                                            <p className="text-[9px] text-gray-600 mt-1 uppercase italic">Browse or Drag & Drop</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Image URL (Optional)</label>
                                <input
                                    className="w-full bg-dark border border-white/10 rounded-xl py-2.5 sm:py-3 px-4 text-white text-[11px] sm:text-xs focus:ring-1 focus:ring-primary outline-none"
                                    value={formData.imageUrl}
                                    onChange={e => setFormData({ ...formData, imageUrl: e.target.value })}
                                    placeholder="Upload above or paste link..."
                                />
                            </div>
                        </div>

                        <div className="space-y-4 sm:space-y-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest ml-1">Title</label>
                                <input
                                    required
                                    className="w-full bg-dark border border-white/10 rounded-xl py-2.5 sm:py-3 px-4 text-white text-sm focus:ring-1 focus:ring-primary outline-none"
                                    value={formData.title}
                                    onChange={e => setFormData({ ...formData, title: e.target.value })}
                                    placeholder="e.g. Signature Ribeye"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3 sm:gap-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest ml-1">Base Price</label>
                                    <input
                                        required
                                        type="number"
                                        step="0.01"
                                        className="w-full bg-dark border border-white/10 rounded-xl py-2.5 sm:py-3 px-4 text-white text-sm focus:ring-1 focus:ring-primary outline-none"
                                        value={formData.price || ''}
                                        onChange={e => {
                                            const val = e.target.value;
                                            setFormData({ ...formData, price: val === '' ? 0 : parseFloat(val) });
                                        }}
                                    />
                                    <p className="text-[8px] text-gray-500 italic mt-1">*Used if no variants are added</p>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest ml-1">Category</label>
                                    <select
                                        className="w-full bg-dark border border-white/10 rounded-xl py-2.5 sm:py-3 px-4 text-white text-sm focus:ring-1 focus:ring-primary outline-none"
                                        value={formData.category}
                                        onChange={e => setFormData({ ...formData, category: e.target.value })}
                                    >
                                        {categories.map(cat => (
                                            <option key={cat.id} value={cat.id}>
                                                {cat.label}
                                            </option>
                                        ))}
                                        <option value="uncategorized">Uncategorized</option>
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest ml-1">Description</label>
                                <textarea
                                    required
                                    rows={3}
                                    className="w-full bg-dark border border-white/10 rounded-xl py-2.5 sm:py-3 px-4 text-white text-sm focus:ring-1 focus:ring-primary outline-none resize-none"
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    placeholder="Describe the item..."
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="inline-flex items-center cursor-pointer">
                                    <input
                                        className="sr-only peer"
                                        type="checkbox"
                                        checked={formData.isAvailable}
                                        onChange={e => setFormData({ ...formData, isAvailable: e.target.checked })}
                                    />
                                    <div className="relative w-9 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-green-600"></div>
                                    <span className="ms-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Item Available Globally</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4 pt-6 border-t border-white/5">
                        <div className="flex justify-between items-center">
                            <h3 className="text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
                                <List className="w-5 h-5 text-primary" />
                                Item Variants
                            </h3>
                            <button
                                type="button"
                                onClick={addVariant}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider hover:bg-primary hover:text-black transition-all cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                Add Variant
                            </button>
                        </div>

                        {formData.variants.length === 0 ? (
                            <div className="py-8 text-center bg-black/20 rounded-2xl border border-dashed border-white/10">
                                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">No variants added.</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {formData.variants.map((v) => (
                                    <div key={v.id} className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-black/40 p-3 rounded-2xl border border-white/5 items-center">
                                        <div className="sm:col-span-1 flex justify-center">
                                            <button
                                                type="button"
                                                onClick={() => updateVariant(v.id, 'isAvailable', !v.isAvailable)}
                                                className={`size-8 rounded-lg border flex items-center justify-center transition-all cursor-pointer ${v.isAvailable ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500'}`}
                                                title={v.isAvailable ? 'Available' : 'Unavailable'}
                                            >
                                                {v.isAvailable ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                            </button>
                                        </div>
                                        <div className="sm:col-span-5">
                                            <input
                                                required
                                                placeholder="Label (e.g. Half Plate)"
                                                className="w-full bg-dark border border-white/5 rounded-xl py-2 px-4 text-white text-xs focus:ring-1 focus:ring-primary outline-none"
                                                value={v.label}
                                                onChange={e => updateVariant(v.id, 'label', e.target.value)}
                                            />
                                        </div>
                                        <div className="sm:col-span-4">
                                            <div className="relative">
                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gray-500">Rs.</span>
                                                <input
                                                    required
                                                    type="number"
                                                    placeholder="Price"
                                                    className="w-full bg-dark border border-white/5 rounded-xl py-2 pl-9 pr-4 text-white text-xs focus:ring-1 focus:ring-primary outline-none font-mono"
                                                    value={v.price || ''}
                                                    onChange={e => updateVariant(v.id, 'price', parseFloat(e.target.value) || 0)}
                                                />
                                            </div>
                                        </div>
                                        <div className="sm:col-span-1 text-center">
                                            <span className={`text-[8px] font-black uppercase tracking-tighter ${v.isAvailable ? 'text-green-500' : 'text-red-500'}`}>
                                                {v.isAvailable ? 'Live' : 'Hidden'}
                                            </span>
                                        </div>
                                        <div className="sm:col-span-1 flex justify-center">
                                            <button
                                                type="button"
                                                onClick={() => removeVariant(v.id)}
                                                className="size-8 rounded-lg bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center cursor-pointer"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row justify-end gap-3 pt-8 border-t border-white/5">
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full sm:w-auto px-6 py-3 rounded-xl border border-white/10 text-gray-400 font-bold hover:text-white hover:bg-white/5 transition-all text-xs sm:text-sm cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full sm:w-auto px-8 py-3 bg-primary text-black font-black rounded-xl shadow-lg hover:shadow-primary/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 text-xs sm:text-sm"
                        >
                            {loading && <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>}
                            {editingItem ? 'Update Item' : 'Create Item'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
