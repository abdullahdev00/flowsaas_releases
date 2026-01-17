import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, updateDoc, doc, Timestamp } from 'firebase/firestore';
import { X } from 'lucide-react';

interface SupplierFormModalProps {
    onClose: () => void;
    onSuccess: () => void;
    editingSupplier?: any;
}

export default function SupplierFormModal({ onClose, onSuccess, editingSupplier }: SupplierFormModalProps) {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        contactPerson: '',
        phone: '',
        category: 'General',
        initialBalance: 0
    });

    useEffect(() => {
        if (editingSupplier) {
            setFormData({
                name: editingSupplier.name,
                contactPerson: editingSupplier.contactPerson || '',
                phone: editingSupplier.phone || '',
                category: editingSupplier.category || 'General',
                initialBalance: 0 // Not used in edit
            });
        }
    }, [editingSupplier]);

    const categories = ['General', 'Meat', 'Vegetables', 'Beverages', 'Grocery', 'Packaging', 'Utility', 'Maintenance', 'Other'];

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            if (editingSupplier) {
                await updateDoc(doc(db, 'suppliers', editingSupplier.id), {
                    name: formData.name,
                    contactPerson: formData.contactPerson,
                    phone: formData.phone,
                    category: formData.category,
                    updatedAt: Timestamp.now()
                });
            } else {
                await addDoc(collection(db, 'suppliers'), {
                    name: formData.name,
                    contactPerson: formData.contactPerson,
                    phone: formData.phone,
                    category: formData.category,
                    currentBalance: Number(formData.initialBalance),
                    createdAt: Timestamp.now(),
                    updatedAt: Timestamp.now()
                });
            }
            onSuccess();
            onClose();
        } catch (error) {
            console.error("Error saving supplier:", error);
            alert("Failed to save supplier");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative w-full max-w-lg bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300">
                <div className="p-6 sm:p-8 border-b border-border-subtle flex items-center justify-between bg-surface-light/20">
                    <h2 className="text-2xl font-black text-text-main uppercase tracking-tighter">
                        {editingSupplier ? 'Edit Supplier' : 'New Supplier'}
                    </h2>
                    <button onClick={onClose} className="size-10 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Business Name</label>
                        <input
                            required
                            type="text"
                            placeholder="e.g. Al-Madina Traders"
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-sm focus:outline-none focus:border-primary transition-all"
                            value={formData.name}
                            onChange={e => setFormData({ ...formData, name: e.target.value })}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Contact Person</label>
                            <input
                                type="text"
                                placeholder="e.g. Aslam Bhai"
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-sm focus:outline-none focus:border-primary transition-all"
                                value={formData.contactPerson}
                                onChange={e => setFormData({ ...formData, contactPerson: e.target.value })}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Phone Number</label>
                            <input
                                type="tel"
                                placeholder="0300-1234567"
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-sm focus:outline-none focus:border-primary transition-all"
                                value={formData.phone}
                                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Category</label>
                        <select
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-sm focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer"
                            value={formData.category}
                            onChange={e => setFormData({ ...formData, category: e.target.value })}
                        >
                            {categories.map(cat => (
                                <option key={cat} value={cat} className="bg-surface">{cat}</option>
                            ))}
                        </select>
                    </div>

                    {!editingSupplier && (
                        <div className="p-4 bg-primary/5 border border-primary/10 rounded-2xl space-y-2">
                            <label className="text-[10px] font-black text-primary uppercase tracking-widest ml-1 flex justify-between">
                                <span>Opening Balance (Rs.)</span>
                                <span className="opacity-50 italic">Positive = Payable</span>
                            </label>
                            <input
                                type="number"
                                placeholder="0"
                                className="w-full bg-dark/40 border border-border-subtle rounded-xl px-5 py-3 text-sm focus:outline-none focus:border-primary transition-all font-mono"
                                value={formData.initialBalance}
                                onChange={e => setFormData({ ...formData, initialBalance: Number(e.target.value) })}
                            />
                            <p className="text-[9px] text-text-muted italic px-1">
                                Enter existing debt if any. Usually 0 for new suppliers.
                            </p>
                        </div>
                    )}

                    <button
                        disabled={isSubmitting}
                        type="submit"
                        className="w-full py-5 bg-primary text-black rounded-full font-black uppercase tracking-widest hover:scale-[1.01] active:scale-[0.99] transition-all shadow-xl shadow-primary/20 mt-4 disabled:opacity-70 disabled:cursor-wait cursor-pointer"
                    >
                        {isSubmitting ? 'Processing...' : (editingSupplier ? 'Update Supplier' : 'Create Supplier Profile')}
                    </button>
                </form>
            </div>
        </div>
    );
}
