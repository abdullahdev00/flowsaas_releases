import { useState, type FormEvent } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { X, ArrowLeftRight } from 'lucide-react';

interface CategoryModalProps {
    onClose: () => void;
    editingCategory: any;
    categories: any[];
}

export default function CategoryModal({ onClose, editingCategory, categories }: CategoryModalProps) {
    const [loading, setLoading] = useState(false);
    const [showConflictConfirm, setShowConflictConfirm] = useState(false);
    const [conflictInfo, setConflictInfo] = useState<{ target: any; newOrder: number; currentOrder: number } | null>(null);

    const maxOrder = categories.length + (editingCategory ? 0 : 1);

    const [formData, setFormData] = useState({
        label: editingCategory?.label || '',
        order: editingCategory?.order || (categories.length + 1)
    });

    const checkConflictAndSubmit = (e: FormEvent) => {
        e.preventDefault();

        // 1. Boundary Check: Ensure order isn't higher than possible
        let finalOrder = formData.order;
        if (finalOrder > maxOrder) finalOrder = maxOrder;
        if (finalOrder < 1) finalOrder = 1;

        // 2. Conflict Check
        const conflictingCategory = categories.find(c => c.order === finalOrder && c.id !== editingCategory?.id);

        if (conflictingCategory) {
            setConflictInfo({
                target: conflictingCategory,
                newOrder: finalOrder,
                currentOrder: editingCategory?.order || maxOrder
            });
            setShowConflictConfirm(true);
        } else {
            executeSubmit(finalOrder);
        }
    };

    const executeSubmit = async (finalOrder: number, conflictData?: any) => {
        setLoading(true);
        try {
            const timestamp = serverTimestamp();

            // If conflict exists, swap the other category first
            if (conflictData) {
                await updateDoc(doc(db, 'categories', conflictData.target.id), {
                    order: conflictData.currentOrder,
                    updatedAt: timestamp
                });
            }

            const categoryData = {
                label: formData.label,
                order: finalOrder,
                updatedAt: timestamp
            };

            if (editingCategory) {
                await updateDoc(doc(db, 'categories', editingCategory.id), categoryData);
            } else {
                await addDoc(collection(db, 'categories'), {
                    ...categoryData,
                    createdAt: timestamp
                });
            }

            onClose();
        } catch (error) {
            console.error("Error saving category:", error);
            alert("Error saving category.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-2xl overflow-y-auto max-h-[90vh] no-scrollbar">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-lg sm:text-2xl font-black text-text-main uppercase tracking-widest">
                        {editingCategory ? 'Edit Category' : 'Add New Category'}
                    </h2>
                    <button onClick={onClose} className="size-8 rounded-full bg-surface-lighter flex items-center justify-center text-text-muted hover:text-text-main transition-all cursor-pointer hover:bg-surface-light">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={checkConflictAndSubmit} className="space-y-4 sm:space-y-6">
                    <div className="space-y-2">
                        <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Category Name</label>
                        <input
                            required
                            className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50"
                            value={formData.label}
                            onChange={e => setFormData({ ...formData, label: e.target.value })}
                            placeholder="e.g. Pasta"
                        />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-between items-center ml-1">
                            <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Display Order</label>
                            <span className="text-[9px] text-text-muted font-mono">Max: {maxOrder}</span>
                        </div>
                        <input
                            required
                            type="number"
                            min="1"
                            max={maxOrder}
                            className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none"
                            value={formData.order}
                            onChange={e => {
                                let val = parseInt(e.target.value);
                                if (isNaN(val)) val = 1;
                                if (val > maxOrder) val = maxOrder;
                                setFormData({ ...formData, order: val });
                            }}
                        />
                        <p className="text-[9px] text-text-muted/70 ml-1 italic">Controls the position in the menu bar.</p>
                    </div>

                    {showConflictConfirm && conflictInfo && (
                        <div className="p-4 bg-primary/5 border border-primary/20 rounded-2xl animate-in fade-in zoom-in-95 duration-200">
                            <div className="flex gap-3">
                                <ArrowLeftRight className="w-5 h-5 text-primary" />
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-text-main mb-1">Position Swap Required</p>
                                    <p className="text-[10px] text-text-muted leading-relaxed">
                                        Position <span className="text-primary">#{conflictInfo.newOrder}</span> is currently held by <span className="text-text-main">"{conflictInfo.target.label}"</span>.
                                        They will move to position <span className="text-primary">#{conflictInfo.currentOrder}</span>.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => executeSubmit(conflictInfo.newOrder, conflictInfo)}
                                        className="mt-3 text-[10px] font-black uppercase text-primary hover:underline cursor-pointer"
                                    >
                                        I Understand, Confirm Swap
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 sm:pt-6 border-t border-border-subtle">
                        {!showConflictConfirm && (
                            <>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="w-full sm:w-auto px-6 py-3 rounded-xl border border-border-subtle text-text-muted font-bold hover:text-text-main hover:bg-surface-lighter transition-all text-xs sm:text-sm cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto px-8 py-3 bg-primary text-black font-black rounded-xl shadow-lg hover:shadow-primary/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 text-xs sm:text-sm"
                                >
                                    {loading && <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>}
                                    {editingCategory ? 'Update' : 'Create'}
                                </button>
                            </>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}
