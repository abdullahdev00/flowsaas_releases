import { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    deleteDoc,
    doc,
    query,
    orderBy,
    Timestamp,
    runTransaction
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import ConfirmationModal from '../components/ui/ConfirmationModal';

interface Expense {
    id: string;
    title: string;
    amount: number;
    category: string;
    date: Timestamp;
    description: string;
    paymentMethod: string;
    reference?: string;
    linkedInventoryId?: string;
    unitsBought?: number;
    unitPrice?: number;
}

interface InventoryItem {
    id: string;
    name: string;
    quantity: number;
    unit: string;
}

export default function Expenses() {
    const [expenses, setExpenses] = useState<Expense[]>(() => {
        const cached = localStorage.getItem('expenses_cache');
        return cached ? JSON.parse(cached) : [];
    });
    const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
    const [loading, setLoading] = useState(!localStorage.getItem('expenses_cache'));
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const { searchQuery } = useSearch();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
    const [categoryFilter, setCategoryFilter] = useState('All');
    const [timeRange, setTimeRange] = useState('This Month');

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
        expenseId: string;
    }>({
        isOpen: false,
        expenseId: ''
    });

    const categories = ['Utilities', 'Rent', 'Salaries', 'Supplies', 'Marketing', 'Maintenance', 'Other'];
    const paymentMethods = ['Cash', 'Bank Transfer', 'Credit Card', 'Cheque'];

    // Form State
    const [formData, setFormData] = useState({
        title: '',
        amount: 0,
        category: 'Supplies',
        date: new Date().toISOString().split('T')[0],
        description: '',
        paymentMethod: 'Cash',
        reference: '',
        linkedInventoryId: '',
        unitsBought: 0,
        unitPrice: 0
    });

    useEffect(() => {
        const q = query(collection(db, 'expenses'), orderBy('date', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const expenseData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Expense[];
            setExpenses(expenseData);
            localStorage.setItem('expenses_cache', JSON.stringify(expenseData));
            setLoading(false);
        });

        const invUnsubscribe = onSnapshot(collection(db, 'inventory'), (snapshot) => {
            const items = snapshot.docs.map(doc => ({
                id: doc.id,
                name: doc.data().name,
                quantity: doc.data().quantity,
                unit: doc.data().unit
            })) as InventoryItem[];
            setInventoryItems(items);
        });

        return () => {
            unsubscribe();
            invUnsubscribe();
        };
    }, []);

    const filteredExpenses = useMemo(() => {
        return expenses.filter(expense => {
            const dateObj = safeToDate(expense.date);
            if (!dateObj) return false;

            const now = new Date();
            let matchesTime = true;

            if (timeRange === 'Today') {
                matchesTime = dateObj.toDateString() === now.toDateString();
            } else if (timeRange === 'This Week') {
                const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                matchesTime = dateObj >= weekAgo;
            } else if (timeRange === 'This Month') {
                matchesTime = dateObj.getMonth() === now.getMonth() && dateObj.getFullYear() === now.getFullYear();
            } else if (timeRange === 'This Year') {
                matchesTime = dateObj.getFullYear() === now.getFullYear();
            }

            const matchesSearch = expense.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                expense.description.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesCategory = categoryFilter === 'All' || expense.category === categoryFilter;

            return matchesTime && matchesSearch && matchesCategory;
        });
    }, [expenses, searchQuery, categoryFilter, timeRange]);

    const totalExpenses = useMemo(() => {
        return filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);
    }, [filteredExpenses]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);

        const data: any = {
            title: formData.title,
            amount: Number(formData.amount),
            category: formData.category,
            date: Timestamp.fromDate(new Date(formData.date)),
            description: formData.description,
            paymentMethod: formData.paymentMethod,
            reference: formData.reference,
            updatedAt: Timestamp.now()
        };

        if (formData.linkedInventoryId) {
            data.linkedInventoryId = formData.linkedInventoryId;
            data.unitsBought = Number(formData.unitsBought);
            data.unitPrice = Number(formData.unitPrice);
        }

        try {
            await runTransaction(db, async (transaction) => {
                let inventoryUpdateData: { ref: any, newQty: number } | null = null;

                // 1. READS FIRST
                if (!editingExpense && formData.linkedInventoryId && formData.unitsBought > 0) {
                    const invRef = doc(db, 'inventory', formData.linkedInventoryId);
                    const invDoc = await transaction.get(invRef);
                    if (invDoc.exists()) {
                        inventoryUpdateData = {
                            ref: invRef,
                            newQty: (invDoc.data().quantity || 0) + Number(formData.unitsBought)
                        };
                    }
                }

                // 2. WRITES SECOND
                if (editingExpense) {
                    transaction.update(doc(db, 'expenses', editingExpense.id), data);
                } else {
                    const newExpenseRef = doc(collection(db, 'expenses'));
                    transaction.set(newExpenseRef, data);

                    if (inventoryUpdateData) {
                        transaction.update(inventoryUpdateData.ref, {
                            quantity: inventoryUpdateData.newQty,
                            updatedAt: Timestamp.now()
                        });
                    }
                }
            });

            setIsModalOpen(false);
            resetForm();
        } catch (error) {
            console.error("Error saving expense:", error);
            alert("Failed to save expense: " + (error as any).message);
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!confirmAction.expenseId) return;
        setIsDeleting(true);
        try {
            await deleteDoc(doc(db, 'expenses', confirmAction.expenseId));
            setConfirmAction({ isOpen: false, expenseId: '' });
        } catch (error) {
            console.error("Error deleting expense:", error);
            alert("Failed to delete record: " + (error as any).message);
        } finally {
            setIsDeleting(false);
        }
    };

    const resetForm = () => {
        setFormData({
            title: '',
            amount: 0,
            category: 'Supplies',
            date: new Date().toISOString().split('T')[0],
            description: '',
            paymentMethod: 'Cash',
            reference: '',
            linkedInventoryId: '',
            unitsBought: 0,
            unitPrice: 0
        });
        setEditingExpense(null);
    };

    const handleInventorySelect = (id: string) => {
        const item = inventoryItems.find(i => i.id === id);
        if (item) {
            setFormData(prev => ({
                ...prev,
                linkedInventoryId: id,
                title: `Purchase: ${item.name}`,
                category: 'Supplies'
            }));
        } else {
            setFormData(prev => ({ ...prev, linkedInventoryId: '' }));
        }
    };

    const calculateTotalFromUnits = (units: number, price: number) => {
        const total = units * price;
        setFormData(prev => ({ ...prev, unitsBought: units, unitPrice: price, amount: total }));
    };

    return (
        <div className="flex flex-col gap-6 md:gap-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                <div>
                    <h1 className="text-2xl md:text-4xl lg:text-5xl font-black text-white tracking-tighter uppercase leading-none">Expense Tracker</h1>
                    <p className="text-gray-500 text-xs md:text-sm italic font-black uppercase tracking-widest opacity-40 mt-1">Operational Outflow Management</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    <div className="relative flex-1 sm:flex-none">
                        <select
                            value={timeRange}
                            onChange={(e) => setTimeRange(e.target.value)}
                            className="appearance-none w-full sm:w-40 bg-black/40 border border-white/10 text-white text-[10px] font-black uppercase tracking-[0.2em] rounded-full pl-6 pr-10 py-4 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-xl"
                        >
                            {['Today', 'This Week', 'This Month', 'This Year', 'All Time'].map(range => (
                                <option key={range} value={range} className="bg-[#121212]">{range}</option>
                            ))}
                        </select>
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 pointer-events-none text-lg opacity-50">schedule</span>
                    </div>
                    <div className="relative flex-1 sm:flex-none">
                        <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            className="appearance-none w-full sm:w-44 bg-black/40 border border-white/10 text-white text-[10px] font-black uppercase tracking-[0.2em] rounded-full pl-6 pr-10 py-4 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-xl"
                        >
                            <option value="All" className="bg-[#121212]">All Categories</option>
                            {categories.map(cat => (
                                <option key={cat} value={cat} className="bg-[#121212]">{cat}</option>
                            ))}
                        </select>
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 pointer-events-none text-lg opacity-50">filter_list</span>
                    </div>
                    <button
                        onClick={() => { resetForm(); setIsModalOpen(true); }}
                        className="px-6 py-4 bg-primary text-black rounded-full text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/10 cursor-pointer flex items-center gap-2 flex-1 sm:flex-none justify-center"
                    >
                        <span className="material-symbols-outlined text-base">add_circle</span>
                        Log Expense
                    </button>
                </div>
            </div>

            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-surface border border-white/5 p-8 rounded-[2rem] shadow-xl relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                        <span className="material-symbols-outlined text-6xl">payments</span>
                    </div>
                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                        Total {timeRange} <span className="size-1 bg-primary rounded-full animate-pulse"></span>
                    </p>
                    <h3 className="text-3xl font-black text-white tracking-tighter italic">Rs. {totalExpenses.toLocaleString()}</h3>
                </div>
                <div className="bg-surface border border-white/5 p-8 rounded-[2rem] shadow-xl">
                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">Entry Count</p>
                    <h3 className="text-3xl font-black text-white tracking-tighter">{filteredExpenses.length} Records</h3>
                </div>
                <div className="bg-primary/5 border border-primary/20 p-8 rounded-[2rem] shadow-xl">
                    <p className="text-[10px] font-black text-primary uppercase tracking-widest mb-2">Active Timeline</p>
                    <h3 className="text-2xl font-black text-white tracking-tighter uppercase italic">{timeRange}</h3>
                </div>
            </div>

            {/* Expense List - Responsive Layout */}
            <div className="bg-surface border border-white/5 rounded-[2.5rem] shadow-2xl overflow-hidden min-w-0">
                {/* Desktop Table View (lg and above) */}
                <div className="hidden lg:block overflow-x-auto no-scrollbar">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="text-gray-500 text-[10px] font-black uppercase tracking-[0.2em] border-b border-white/5 bg-black/20">
                                <th className="p-6 pl-10">Asset & Reason</th>
                                <th className="p-6">Classification</th>
                                <th className="p-6">Transaction Date</th>
                                <th className="p-6">Method</th>
                                <th className="p-6">Outflow Amount</th>
                                <th className="p-6 text-right pr-10">Ops</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {loading ? (
                                <tr>
                                    <td colSpan={6} className="p-20 text-center text-gray-600 font-black uppercase tracking-widest animate-pulse">Syncing Ledger...</td>
                                </tr>
                            ) : filteredExpenses.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-20 text-center opacity-30 grayscale flex flex-col items-center">
                                        <span className="material-symbols-outlined text-5xl mb-3">account_balance_wallet</span>
                                        <p className="text-[10px] font-black uppercase tracking-[0.2em]">No records in this period</p>
                                    </td>
                                </tr>
                            ) : (
                                filteredExpenses.map((exp: Expense) => (
                                    <tr key={exp.id} className="group hover:bg-white/[0.02] transition-all">
                                        <td className="p-6 pl-10">
                                            <div className="flex items-center gap-4">
                                                <div className={`size-10 rounded-full border flex items-center justify-center transition-all ${exp.linkedInventoryId ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-red-500/10 border-red-500/20 text-red-500'}`}>
                                                    <span className="material-symbols-outlined text-lg">{exp.linkedInventoryId ? 'inventory_2' : 'trending_down'}</span>
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="font-black text-white text-sm uppercase tracking-tight group-hover:text-primary transition-colors">{exp.title}</span>
                                                    <span className="text-[10px] text-gray-500 font-medium truncate max-w-[200px]">{exp.description || 'No description'}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-6">
                                            <span className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-[9px] text-gray-400 font-black uppercase tracking-widest">
                                                {exp.category}
                                            </span>
                                        </td>
                                        <td className="p-6">
                                            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                                                {safeToDate(exp.date)?.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                                            </span>
                                        </td>
                                        <td className="p-6">
                                            <div className="flex flex-col">
                                                <span className="text-[10px] text-white font-black uppercase tracking-widest">{exp.paymentMethod}</span>
                                                {exp.reference && <span className="text-[8px] text-gray-600 font-bold uppercase tracking-widest">Ref: {exp.reference}</span>}
                                            </div>
                                        </td>
                                        <td className="p-6">
                                            <span className="text-white font-black text-sm tracking-tight italic">Rs. {exp.amount.toLocaleString()}</span>
                                            {exp.unitsBought ? <div className="text-[8px] text-gray-600 font-bold uppercase">{exp.unitsBought} units @ {exp.unitPrice}</div> : null}
                                        </td>
                                        <td className="p-6 text-right pr-10">
                                            <div className="flex items-center justify-end gap-2">
                                                {!exp.linkedInventoryId && (
                                                    <button
                                                        onClick={() => {
                                                            setEditingExpense(exp);
                                                            setFormData({
                                                                title: exp.title,
                                                                amount: exp.amount,
                                                                category: exp.category,
                                                                date: safeToDate(exp.date)?.toISOString().split('T')[0] || '',
                                                                description: exp.description,
                                                                paymentMethod: exp.paymentMethod,
                                                                reference: exp.reference || '',
                                                                linkedInventoryId: exp.linkedInventoryId || '',
                                                                unitsBought: exp.unitsBought || 0,
                                                                unitPrice: exp.unitPrice || 0
                                                            });
                                                            setIsModalOpen(true);
                                                        }}
                                                        className="size-9 rounded-full border border-white/5 hover:border-primary/30 hover:bg-primary/10 text-gray-500 hover:text-primary transition-all flex items-center justify-center cursor-pointer"
                                                    >
                                                        <span className="material-symbols-outlined text-lg">edit</span>
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => setConfirmAction({ isOpen: true, expenseId: exp.id })}
                                                    className="size-9 rounded-full border border-white/5 hover:border-red-500/30 hover:bg-red-500/10 text-gray-500 hover:text-red-500 transition-all flex items-center justify-center cursor-pointer"
                                                >
                                                    <span className="material-symbols-outlined text-lg">delete</span>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Card View (lg below) */}
                <div className="lg:hidden p-4 space-y-4">
                    {loading ? (
                        <div className="p-10 text-center text-gray-600 font-black uppercase tracking-widest animate-pulse">Syncing Ledger...</div>
                    ) : filteredExpenses.length === 0 ? (
                        <div className="p-10 text-center opacity-30 grayscale flex flex-col items-center">
                            <span className="material-symbols-outlined text-5xl mb-3">account_balance_wallet</span>
                            <p className="text-[10px] font-black uppercase tracking-[0.2em]">No records found</p>
                        </div>
                    ) : (
                        filteredExpenses.map((exp: Expense) => (
                            <div key={exp.id} className="bg-black/20 border border-white/5 rounded-3xl p-5 space-y-4">
                                <div className="flex items-start justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`size-10 rounded-full border flex items-center justify-center shrink-0 ${exp.linkedInventoryId ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-red-500/10 border-red-500/20 text-red-500'}`}>
                                            <span className="material-symbols-outlined text-lg">{exp.linkedInventoryId ? 'inventory_2' : 'trending_down'}</span>
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <span className="font-black text-white text-sm uppercase tracking-tight truncate">{exp.title}</span>
                                            <span className="text-[8px] text-gray-500 font-bold uppercase tracking-widest">
                                                {safeToDate(exp.date)?.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        {!exp.linkedInventoryId && (
                                            <button
                                                onClick={() => {
                                                    setEditingExpense(exp);
                                                    setFormData({
                                                        title: exp.title,
                                                        amount: exp.amount,
                                                        category: exp.category,
                                                        date: safeToDate(exp.date)?.toISOString().split('T')[0] || '',
                                                        description: exp.description,
                                                        paymentMethod: exp.paymentMethod,
                                                        reference: exp.reference || '',
                                                        linkedInventoryId: exp.linkedInventoryId || '',
                                                        unitsBought: exp.unitsBought || 0,
                                                        unitPrice: exp.unitPrice || 0
                                                    });
                                                    setIsModalOpen(true);
                                                }}
                                                className="size-8 rounded-full border border-white/5 bg-white/5 text-gray-500 flex items-center justify-center"
                                            >
                                                <span className="material-symbols-outlined text-base">edit</span>
                                            </button>
                                        )}
                                        <button
                                            onClick={() => setConfirmAction({ isOpen: true, expenseId: exp.id })}
                                            className="size-8 rounded-full border border-white/5 bg-white/5 text-gray-500 flex items-center justify-center"
                                        >
                                            <span className="material-symbols-outlined text-base text-red-500/70">delete</span>
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4 pt-3 border-t border-white/5">
                                    <div className="flex flex-col">
                                        <span className="text-[7px] text-gray-600 font-bold uppercase tracking-[0.2em] mb-1">Method & Category</span>
                                        <span className="text-white font-black text-[10px] uppercase truncate">{exp.paymentMethod}</span>
                                        <span className="text-[8px] text-primary/60 font-bold uppercase truncate">{exp.category}</span>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <span className="text-[7px] text-gray-600 font-bold uppercase tracking-[0.2em] mb-1">Total Impact</span>
                                        <span className="text-white font-black text-xs italic">Rs. {exp.amount.toLocaleString()}</span>
                                        {exp.unitsBought ? <span className="text-[7px] text-gray-500 font-bold">{exp.unitsBought} units</span> : null}
                                    </div>
                                </div>

                                {exp.description && (
                                    <p className="text-[9px] text-gray-500 line-clamp-2 italic bg-black/20 p-2 rounded-xl">
                                        "{exp.description}"
                                    </p>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Log Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/90 backdrop-blur-md" onClick={() => !isSaving && setIsModalOpen(false)}></div>
                    <div className="relative w-full max-w-xl bg-[#0A0A0A] border border-white/10 rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300 max-h-[90vh] flex flex-col">
                        <div className="p-5 sm:p-8 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                            <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tighter">
                                {editingExpense ? 'Modify Ledger' : 'Commit Outflow'}
                            </h2>
                            <button onClick={() => !isSaving && setIsModalOpen(false)} className="size-10 rounded-full flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/5 transition-all cursor-pointer">
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-5 sm:p-8 space-y-4 sm:space-y-5 overflow-y-auto no-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                                {/* Inventory Link Section */}
                                <div className="md:col-span-2 p-4 sm:p-6 bg-primary/5 border border-primary/10 rounded-3xl space-y-3 sm:space-y-4">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Link Inventory Asset (Optional)</label>
                                        <span className="material-symbols-outlined text-primary size-5 text-sm">inventory_2</span>
                                    </div>
                                    <select
                                        disabled={!!editingExpense}
                                        className="w-full bg-black/40 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-white focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer text-xs"
                                        value={formData.linkedInventoryId}
                                        onChange={e => handleInventorySelect(e.target.value)}
                                    >
                                        <option value="">No Active Link</option>
                                        {inventoryItems.map(item => (
                                            <option key={item.id} value={item.id} className="bg-[#121212]">{item.name} (Current: {item.quantity} {item.unit})</option>
                                        ))}
                                    </select>

                                    {formData.linkedInventoryId && (
                                        <div className="grid grid-cols-2 gap-3 sm:gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest pl-1">Buying Rate</label>
                                                <input
                                                    type="number"
                                                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 sm:px-4 py-2 sm:py-3 text-white text-xs"
                                                    value={formData.unitPrice}
                                                    onChange={e => calculateTotalFromUnits(formData.unitsBought, Number(e.target.value))}
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest pl-1">Qty to Purchase</label>
                                                <input
                                                    type="number"
                                                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 sm:px-4 py-2 sm:py-3 text-white text-xs"
                                                    value={formData.unitsBought}
                                                    onChange={e => calculateTotalFromUnits(Number(e.target.value), formData.unitPrice)}
                                                />
                                            </div>
                                            <p className="col-span-2 text-[8px] sm:text-[9px] text-primary/60 font-black uppercase italic">* Total auto-calculated & stock updates on commit.</p>
                                        </div>
                                    )}
                                </div>

                                <div className="md:col-span-2 space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Expense Title</label>
                                    <input
                                        required
                                        type="text"
                                        placeholder="e.g. Electricity Bill, Shop Rent..."
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all"
                                        value={formData.title}
                                        onChange={e => setFormData({ ...formData, title: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Total Amount (Rs.)</label>
                                    <input
                                        required
                                        readOnly={!!formData.linkedInventoryId}
                                        type="number"
                                        className={`w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all ${formData.linkedInventoryId ? 'opacity-50 cursor-not-allowed italic font-black' : ''}`}
                                        value={formData.amount}
                                        onChange={e => setFormData({ ...formData, amount: Number(e.target.value) })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Category</label>
                                    <select
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer"
                                        value={formData.category}
                                        onChange={e => setFormData({ ...formData, category: e.target.value })}
                                    >
                                        {categories.map(cat => (
                                            <option key={cat} value={cat} className="bg-[#121212]">{cat}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Payment Method</label>
                                    <select
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer"
                                        value={formData.paymentMethod}
                                        onChange={e => setFormData({ ...formData, paymentMethod: e.target.value })}
                                    >
                                        {paymentMethods.map(pm => (
                                            <option key={pm} value={pm} className="bg-[#121212]">{pm}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Transaction Date</label>
                                    <input
                                        required
                                        type="date"
                                        style={{ colorScheme: 'dark' }}
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all"
                                        value={formData.date}
                                        onChange={e => setFormData({ ...formData, date: e.target.value })}
                                    />
                                </div>
                                <div className="md:col-span-2 space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Ref / Note (Optional)</label>
                                    <input
                                        type="text"
                                        placeholder="Reference number or note..."
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all"
                                        value={formData.reference}
                                        onChange={e => setFormData({ ...formData, reference: e.target.value })}
                                    />
                                </div>
                                <div className="md:col-span-2 space-y-2">
                                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Executive Summary</label>
                                    <textarea
                                        rows={2}
                                        placeholder="Details of the transaction..."
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-white focus:outline-none focus:border-primary transition-all resize-none"
                                        value={formData.description}
                                        onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    ></textarea>
                                </div>
                            </div>
                            <button
                                disabled={isSaving}
                                type="submit"
                                className={`w-full py-4 sm:py-5 bg-primary text-black rounded-full font-black uppercase tracking-widest hover:scale-[1.01] active:scale-[0.99] transition-all shadow-xl shadow-primary/20 cursor-pointer mt-2 flex items-center justify-center gap-3 ${isSaving ? 'opacity-70 cursor-wait' : ''}`}
                            >
                                {isSaving ? (
                                    <>
                                        <div className="size-4 border-2 border-black/20 border-t-black rounded-full animate-spin"></div>
                                        Processing Ledger...
                                    </>
                                ) : (
                                    editingExpense ? 'Authorize Update' : 'Commit Outflow'
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={confirmAction.isOpen}
                onClose={() => setConfirmAction({ isOpen: false, expenseId: '' })}
                onConfirm={handleDelete}
                title="Delete Expense Record"
                message="Are you sure you want to permanently delete this expense record? This action cannot be undone and may affect your financial reports."
                confirmText="Delete Record"
                variant="danger"
                isLoading={isDeleting}
            />
        </div>
    );
}
