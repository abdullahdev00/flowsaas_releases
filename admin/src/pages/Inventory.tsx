import { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    query,
    orderBy,
    Timestamp
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import ConfirmationModal from '../components/ui/ConfirmationModal';

interface InventoryItem {
    id: string;
    name: string;
    quantity: number;
    unit: string;
    minStock: number;
    alertDays: number;
    expiryDate: Timestamp | null;
    updatedAt: Timestamp;
}

export default function Inventory() {
    const [items, setItems] = useState<InventoryItem[]>(() => {
        const cached = localStorage.getItem('inventory_cache');
        return cached ? JSON.parse(cached) : [];
    });
    const [loading, setLoading] = useState(!localStorage.getItem('inventory_cache'));
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const { searchQuery } = useSearch();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
    const [statusFilter, setStatusFilter] = useState('All');

    // Helper to safely convert Firebase Timestamp to Date (handles serialized objects from cache)
    const safeToDate = (timestamp: any): Date | null => {
        if (!timestamp) return null;
        if (typeof timestamp.toDate === 'function') return timestamp.toDate();
        if (timestamp.seconds !== undefined) return new Date(timestamp.seconds * 1000);
        return new Date(timestamp);
    };

    // Delete Confirmation State
    const [confirmAction, setConfirmAction] = useState<{
        isOpen: boolean;
        itemId: string;
    }>({
        isOpen: false,
        itemId: ''
    });

    function getStatus(item: InventoryItem) {
        const badges: { label: string, color: string }[] = [];

        // Expiry Status
        const expiryDate = safeToDate(item.expiryDate);
        const isExpired = expiryDate && expiryDate < new Date();
        const alertThreshold = (item.alertDays || 7) * 24 * 60 * 60 * 1000;
        const isExpiringSoon = expiryDate && !isExpired &&
            expiryDate < new Date(Date.now() + alertThreshold);

        if (isExpired) badges.push({ label: 'Expired', color: 'bg-red-500/20 text-red-500 border-red-500/20' });
        else if (isExpiringSoon) badges.push({ label: 'Expiring Soon', color: 'bg-orange-500/20 text-orange-500 border-orange-500/20' });

        // Stock Status
        if (item.quantity <= 0) badges.push({ label: 'Out of Stock', color: 'bg-red-500/20 text-red-500 border-red-500/20' });
        else if (item.quantity <= item.minStock) badges.push({ label: 'Low Stock', color: 'bg-yellow-500/20 text-yellow-500 border-yellow-500/20' });

        if (badges.length === 0) badges.push({ label: 'Normal', color: 'bg-green-500/20 text-green-500 border-green-500/20' });

        return badges;
    }

    // Form State
    const [formData, setFormData] = useState({
        name: '',
        quantity: 0,
        unit: 'kg',
        minStock: 5,
        alertDays: 7,
        expiryDate: ''
    });

    useEffect(() => {
        const q = query(collection(db, 'inventory'), orderBy('name', 'asc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const inventoryData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as InventoryItem[];
            setItems(inventoryData);
            localStorage.setItem('inventory_cache', JSON.stringify(inventoryData));
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    const filteredItems = useMemo(() => {
        return items.filter(item => {
            const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
            if (!matchesSearch) return false;

            if (statusFilter === 'All') return true;

            const badges = getStatus(item);
            return badges.some(b => b.label === statusFilter);
        });
    }, [items, searchQuery, statusFilter]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        const data = {
            ...formData,
            quantity: Number(formData.quantity),
            minStock: Number(formData.minStock),
            alertDays: Number(formData.alertDays),
            expiryDate: formData.expiryDate ? Timestamp.fromDate(new Date(formData.expiryDate)) : null,
            updatedAt: Timestamp.now()
        };

        try {
            if (editingItem) {
                await updateDoc(doc(db, 'inventory', editingItem.id), data);
            } else {
                await addDoc(collection(db, 'inventory'), data);
            }
            setIsModalOpen(false);
            resetForm();
        } catch (error) {
            console.error("Error saving item:", error);
            alert("Failed to save item");
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!confirmAction.itemId) return;
        setIsDeleting(true);
        try {
            await deleteDoc(doc(db, 'inventory', confirmAction.itemId));
            setConfirmAction({ isOpen: false, itemId: '' });
        } catch (error) {
            console.error("Error deleting item:", error);
            alert("Failed to delete item");
        } finally {
            setIsDeleting(false);
        }
    };

    const resetForm = () => {
        setFormData({
            name: '',
            quantity: 0,
            unit: 'kg',
            minStock: 5,
            alertDays: 7,
            expiryDate: ''
        });
        setEditingItem(null);
    };


    return (
        <div className="flex flex-col gap-6 md:gap-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                <div>
                    <h1 className="text-2xl md:text-4xl lg:text-5xl font-black text-white tracking-tighter uppercase leading-none">Inventory Control</h1>
                    <p className="text-gray-500 text-xs md:text-sm italic font-black uppercase tracking-widest opacity-40 mt-1">Resource & Stock Management Portal</p>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-4 w-full md:w-auto">
                    <div className="relative w-full sm:w-48">
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="appearance-none w-full bg-black/40 border border-white/10 text-white text-[10px] font-black uppercase tracking-[0.2em] rounded-full pl-6 pr-10 py-4 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-xl"
                        >
                            {['All', 'Normal', 'Low Stock', 'Expiring Soon', 'Expired', 'Out of Stock'].map(status => (
                                <option key={status} value={status} className="bg-[#121212]">{status}</option>
                            ))}
                        </select>
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 pointer-events-none text-lg opacity-50">expand_more</span>
                    </div>
                    <button
                        onClick={() => { resetForm(); setIsModalOpen(true); }}
                        className="px-6 py-4 bg-primary text-black rounded-full text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/10 cursor-pointer flex items-center gap-2 w-full sm:w-auto justify-center"
                    >
                        <span className="material-symbols-outlined text-base">add_box</span>
                        Register Asset
                    </button>
                </div>
            </div>

            {/* Inventory List - Responsive Layout */}
            <div className="bg-surface border border-white/5 rounded-[2.5rem] shadow-2xl overflow-hidden min-w-0">
                {/* Desktop Table View (Visible on lg and above) */}
                <div className="hidden lg:block overflow-x-auto no-scrollbar">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="text-gray-500 text-[10px] font-black uppercase tracking-[0.2em] border-b border-white/5 bg-black/20">
                                <th className="p-6 pl-10">Asset Identification</th>
                                <th className="p-6">Current Stock</th>
                                <th className="p-6">Expiry Protocol</th>
                                <th className="p-6">Status Matrix</th>
                                <th className="p-6 text-right pr-10">Operations</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center text-gray-600 font-black uppercase tracking-widest animate-pulse">Synchronizing Data...</td>
                                </tr>
                            ) : filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center opacity-30 grayscale flex flex-col items-center">
                                        <span className="material-symbols-outlined text-5xl mb-3">inventory_2</span>
                                        <p className="text-[10px] font-black uppercase tracking-[0.2em]">Asset Database Empty</p>
                                    </td>
                                </tr>
                            ) : (
                                filteredItems.map((item) => {
                                    const status = getStatus(item);
                                    return (
                                        <tr key={item.id} className="group hover:bg-white/[0.02] transition-all">
                                            <td className="p-6 pl-10">
                                                <div className="flex items-center gap-4">
                                                    <div className="size-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-primary group-hover:bg-primary/10 transition-all">
                                                        <span className="material-symbols-outlined text-xl">layers</span>
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="font-black text-white text-sm uppercase tracking-tight group-hover:text-primary transition-colors">{item.name}</span>
                                                        <span className="text-[8px] text-gray-600 font-bold uppercase tracking-[0.2em]">Asset ID: {item.id.slice(-6).toUpperCase()}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="p-6">
                                                <div className="flex flex-col">
                                                    <span className="text-white font-black text-sm tracking-tight">{item.quantity} {item.unit}</span>
                                                    <span className="text-[9px] text-gray-600 font-bold uppercase tracking-widest">Limit: {item.minStock} {item.unit}</span>
                                                </div>
                                            </td>
                                            <td className="p-6">
                                                <div className="flex flex-col">
                                                    <span className={`text-[10px] font-bold uppercase tracking-widest ${item.expiryDate ? 'text-gray-400' : 'text-gray-600 italic'}`}>
                                                        {item.expiryDate ? safeToDate(item.expiryDate)?.toLocaleDateString() : 'N/A'}
                                                    </span>
                                                    {item.expiryDate && (
                                                        <span className="text-[8px] text-gray-600 font-bold uppercase tracking-widest">Alert: {item.alertDays} Days Prev</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="p-6">
                                                <div className="flex flex-wrap gap-2">
                                                    {status.map((s, idx) => (
                                                        <div key={idx} className={`inline-flex items-center px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest ${s.color}`}>
                                                            {s.label}
                                                        </div>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="p-6 text-right pr-10">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => {
                                                            setEditingItem(item);
                                                            setFormData({
                                                                name: item.name,
                                                                quantity: item.quantity,
                                                                unit: item.unit,
                                                                minStock: item.minStock,
                                                                alertDays: item.alertDays || 7,
                                                                expiryDate: item.expiryDate ? safeToDate(item.expiryDate)?.toISOString().split('T')[0] || '' : ''
                                                            });
                                                            setIsModalOpen(true);
                                                        }}
                                                        className="size-9 rounded-full border border-white/5 hover:border-primary/30 hover:bg-primary/10 text-gray-500 hover:text-primary transition-all flex items-center justify-center cursor-pointer"
                                                    >
                                                        <span className="material-symbols-outlined text-lg">edit</span>
                                                    </button>
                                                    <button
                                                        onClick={() => setConfirmAction({ isOpen: true, itemId: item.id })}
                                                        className="size-9 rounded-full border border-white/5 hover:border-red-500/30 hover:bg-red-500/10 text-gray-500 hover:text-red-500 transition-all flex items-center justify-center cursor-pointer"
                                                    >
                                                        <span className="material-symbols-outlined text-lg">delete</span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile/Tablet Card View (Visible on screens smaller than lg) */}
                <div className="lg:hidden p-4 space-y-4">
                    {loading ? (
                        <div className="p-10 text-center text-gray-600 font-black uppercase tracking-widest animate-pulse">Synchronizing Data...</div>
                    ) : filteredItems.length === 0 ? (
                        <div className="p-10 text-center opacity-30 grayscale flex flex-col items-center">
                            <span className="material-symbols-outlined text-5xl mb-3">inventory_2</span>
                            <p className="text-[10px] font-black uppercase tracking-[0.2em]">Asset Database Empty</p>
                        </div>
                    ) : (
                        filteredItems.map((item) => {
                            const status = getStatus(item);
                            return (
                                <div key={item.id} className="bg-black/20 border border-white/5 rounded-3xl p-5 space-y-4">
                                    <div className="flex items-start justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="size-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-primary shrink-0">
                                                <span className="material-symbols-outlined text-xl">layers</span>
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <span className="font-black text-white text-sm uppercase tracking-tight truncate">{item.name}</span>
                                                <span className="text-[7px] text-gray-600 font-bold uppercase tracking-[0.2em]">ID: {item.id.slice(-8).toUpperCase()}</span>
                                            </div>
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => {
                                                    setEditingItem(item);
                                                    setFormData({
                                                        name: item.name,
                                                        quantity: item.quantity,
                                                        unit: item.unit,
                                                        minStock: item.minStock,
                                                        alertDays: item.alertDays || 7,
                                                        expiryDate: item.expiryDate ? safeToDate(item.expiryDate)?.toISOString().split('T')[0] || '' : ''
                                                    });
                                                    setIsModalOpen(true);
                                                }}
                                                className="size-8 rounded-full border border-white/5 bg-white/5 text-gray-500 flex items-center justify-center"
                                            >
                                                <span className="material-symbols-outlined text-base">edit</span>
                                            </button>
                                            <button
                                                onClick={() => setConfirmAction({ isOpen: true, itemId: item.id })}
                                                className="size-8 rounded-full border border-white/5 bg-white/5 text-gray-500 flex items-center justify-center"
                                            >
                                                <span className="material-symbols-outlined text-base text-red-500/70">delete</span>
                                            </button>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/5">
                                        <div className="flex flex-col">
                                            <span className="text-[7px] text-gray-600 font-bold uppercase tracking-[0.2em] mb-1">Current Stock</span>
                                            <span className="text-white font-black text-xs">{item.quantity} {item.unit}</span>
                                            <span className="text-[8px] text-gray-600 font-bold uppercase">Min: {item.minStock}</span>
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[7px] text-gray-600 font-bold uppercase tracking-[0.2em] mb-1">Expiry Date</span>
                                            <span className="text-white font-black text-xs">{item.expiryDate ? safeToDate(item.expiryDate)?.toLocaleDateString() : 'N/A'}</span>
                                            {item.expiryDate && <span className="text-[8px] text-gray-600 font-bold uppercase">Alert: {item.alertDays}d</span>}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5 pt-2">
                                        {status.map((s, idx) => (
                                            <div key={idx} className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[7px] font-black uppercase tracking-widest ${s.color}`}>
                                                {s.label}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Registration Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/90 backdrop-blur-md" onClick={() => setIsModalOpen(false)}></div>
                    <div className="relative w-full max-w-xl bg-[#0A0A0A] border border-white/10 rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300">
                        <div className="p-5 sm:p-8 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                            <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tighter">
                                {editingItem ? 'Modify Asset' : 'Register New Asset'}
                            </h2>
                            <button onClick={() => !isSaving && setIsModalOpen(false)} className="size-10 rounded-full flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/5 transition-all cursor-pointer">
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-5 sm:p-8 space-y-4 sm:space-y-6 max-h-[70vh] overflow-y-auto no-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                                <div className="md:col-span-2 space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Asset Name</label>
                                    <input
                                        required
                                        type="text"
                                        placeholder="e.g. Chicken breast, Wrappers..."
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all"
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Measurement Unit</label>
                                    <input
                                        required
                                        type="text"
                                        placeholder="kg, packets, pcs..."
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all"
                                        value={formData.unit}
                                        onChange={e => setFormData({ ...formData, unit: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Initial Quantity</label>
                                    <input
                                        required
                                        type="number"
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all"
                                        value={formData.quantity}
                                        onChange={e => setFormData({ ...formData, quantity: Number(e.target.value) })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Minimum Alert Level</label>
                                    <input
                                        required
                                        type="number"
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all"
                                        value={formData.minStock}
                                        onChange={e => setFormData({ ...formData, minStock: Number(e.target.value) })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Expiry Alert (Days Before)</label>
                                    <input
                                        required
                                        type="number"
                                        placeholder="e.g. 7"
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all"
                                        value={formData.alertDays}
                                        onChange={e => setFormData({ ...formData, alertDays: Number(e.target.value) })}
                                    />
                                </div>
                                <div className="md:col-span-2 space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Expiry Protocol (Optional)</label>
                                    <input
                                        type="date"
                                        style={{ colorScheme: 'dark' }}
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all cursor-pointer"
                                        value={formData.expiryDate}
                                        onChange={e => setFormData({ ...formData, expiryDate: e.target.value })}
                                    />
                                </div>
                            </div>
                            <button
                                disabled={isSaving}
                                type="submit"
                                className={`w-full py-4 sm:py-5 bg-primary text-black rounded-full font-black uppercase tracking-widest hover:scale-[1.01] active:scale-[0.99] transition-all shadow-xl shadow-primary/20 cursor-pointer mt-2 sm:mt-4 flex items-center justify-center gap-3 ${isSaving ? 'opacity-70 cursor-wait' : ''}`}
                            >
                                {isSaving ? (
                                    <>
                                        <div className="size-4 border-2 border-black/20 border-t-black rounded-full animate-spin"></div>
                                        Processing...
                                    </>
                                ) : (
                                    editingItem ? 'Update Operational Database' : 'Finalize Registration'
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={confirmAction.isOpen}
                onClose={() => setConfirmAction({ isOpen: false, itemId: '' })}
                onConfirm={handleDelete}
                title="Delete Asset"
                message="Are you sure you want to permanently delete this inventory item? This action cannot be undone."
                confirmText="Delete Asset"
                variant="danger"
                isLoading={isDeleting}
            />
        </div>
    );
}
