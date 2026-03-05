import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { collection, query, where, onSnapshot, runTransaction, doc, Timestamp } from 'firebase/firestore';
import { X, TrendingUp, ArrowDownLeft, ArrowUpRight, Edit2, Trash2 } from 'lucide-react';
import ConfirmationModal from '../ui/ConfirmationModal';

interface Supplier {
    id: string;
    name: string;
    currentBalance: number;
    branchId: string;
    branchIds?: string[];
}

interface Transaction {
    id: string;
    type: 'BILL' | 'PAYMENT' | 'PAID' | 'PARTIAL';
    amount: number;
    description: string;
    date: Timestamp;
}

interface SupplierLedgerModalProps {
    supplier: Supplier;
    onClose: () => void;
}

export default function SupplierLedgerModal({ supplier, onClose }: SupplierLedgerModalProps) {
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [currentBalance, setCurrentBalance] = useState(supplier.currentBalance);
    const [currentPage, setCurrentPage] = useState(1);
    const ITEMS_PER_PAGE = 20;

    // Transaction Form State
    const [isAddingParams, setIsAddingParams] = useState<{ type: 'BILL' | 'PAYMENT' | 'PAID' | 'PARTIAL' } | null>(null);
    const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

    const [amount, setAmount] = useState('');
    const [description, setDescription] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isDeletingTx, setIsDeletingTx] = useState(false);
    const [confirmDeleteTx, setConfirmDeleteTx] = useState<{ isOpen: boolean; transaction: Transaction | null }>({
        isOpen: false,
        transaction: null
    });
    const [adjustBalanceOnDelete, setAdjustBalanceOnDelete] = useState(true);

    useEffect(() => {
        const q = query(
            collection(db, 'supplier_transactions'),
            where('supplierId', '==', supplier.id)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Transaction[];

            // Client-side sorting
            data.sort((a, b) => b.date.seconds - a.date.seconds);

            setTransactions(data);
            setLoading(false);
        });

        const unsubSupplier = onSnapshot(doc(db, 'suppliers', supplier.id), (doc) => {
            if (doc.exists()) {
                setCurrentBalance(doc.data().currentBalance || 0);
            }
        });

        return () => {
            unsubscribe();
            unsubSupplier();
        };
    }, [supplier.id]);

    const handleTransaction = async (e: React.FormEvent) => {
        e.preventDefault();
        if ((!isAddingParams && !editingTransaction) || !amount) return;
        setIsSubmitting(true);

        const val = Number(amount);
        // If editing, use the type from the transaction being edited, unless we allow changing type (kept simple for now: type is fixed or from param)
        // Actually, let's allow changing params if editing? 
        // For simplicity: If editing, we rely on `isAddingParams` which we set during edit setup, OR we stick to the original type.
        // Let's say we set `isAddingParams` when we click Edit too.

        const type = isAddingParams?.type || 'BILL';

        try {
            await runTransaction(db, async (transaction) => {
                const supplierRef = doc(db, 'suppliers', supplier.id);
                const supplierDoc = await transaction.get(supplierRef);
                if (!supplierDoc.exists()) throw new Error("Supplier not found");

                const currentBal = supplierDoc.data().currentBalance || 0;
                let newBalance = currentBal;

                if (editingTransaction) {
                    // Reverse Old Effect
                    const oldVal = editingTransaction.amount;
                    if (editingTransaction.type === 'BILL' || editingTransaction.type === 'PARTIAL') newBalance -= oldVal;
                    else if (editingTransaction.type === 'PAYMENT') newBalance += oldVal;
                    // IF PAID, or if PARTIAL reversal logic: 
                    // Note: PARTIAL in Expenses.tsx saves (Total - Paid). 
                    // So reversing PARTIAL correctly means subtracting that amount (the debt part).

                    // Apply New Effect
                    if (type === 'BILL' || type === 'PARTIAL') newBalance += val;
                    else if (type === 'PAYMENT') newBalance -= val;

                    const txRef = doc(db, 'supplier_transactions', editingTransaction.id);
                    transaction.update(txRef, {
                        type: type,
                        amount: val,
                        description: description,
                    });

                } else {
                    // Create Mode
                    if (type === 'BILL' || type === 'PARTIAL') newBalance += val;
                    else if (type === 'PAYMENT') newBalance -= val;

                    const newTxRef = doc(collection(db, 'supplier_transactions'));
                    transaction.set(newTxRef, {
                        supplierId: supplier.id,
                        type: type,
                        amount: val,
                        description: description || (type === 'BILL' ? 'New Bill' : type === 'PAYMENT' ? 'Payment Made' : type === 'PAID' ? 'Purchased (Paid)' : 'Partial Purchase'),
                        date: Timestamp.now()
                    });
                }

                // Update Supplier Balance
                transaction.update(supplierRef, {
                    currentBalance: newBalance,
                    updatedAt: Timestamp.now()
                });
            });

            // Reset
            setIsAddingParams(null);
            setEditingTransaction(null);
            setAmount('');
            setDescription('');
        } catch (error) {
            console.error("Transaction failed:", error);
            alert("Failed to process transaction");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEditClick = (tx: Transaction) => {
        setEditingTransaction(tx);
        setIsAddingParams({ type: tx.type }); // Set form mode to match tx type
        setAmount(tx.amount.toString());
        setDescription(tx.description);
    };

    const handleDeleteTransaction = (tx: Transaction) => {
        setConfirmDeleteTx({ isOpen: true, transaction: tx });
    };

    const confirmDeleteAction = async () => {
        const tx = confirmDeleteTx.transaction;
        if (!tx) return;

        setIsDeletingTx(true);
        try {
            await runTransaction(db, async (transaction) => {
                const supplierRef = doc(db, 'suppliers', supplier.id);
                const supplierDoc = await transaction.get(supplierRef);
                if (!supplierDoc.exists()) throw new Error("Supplier not found");

                const currentBal = supplierDoc.data().currentBalance || 0;
                let newBalance = currentBal;

                if (adjustBalanceOnDelete) {
                    // Reverse Effect
                    if (tx.type === 'BILL' || tx.type === 'PARTIAL') newBalance -= tx.amount;
                    else if (tx.type === 'PAYMENT') newBalance += tx.amount;
                    // PAID has 0 impact, no reversal needed

                    transaction.update(supplierRef, { currentBalance: newBalance });
                }

                transaction.delete(doc(db, 'supplier_transactions', tx.id));
            });
            setConfirmDeleteTx({ isOpen: false, transaction: null });
        } catch (error) {
            console.error("Failed to delete transaction:", error);
            alert("Delete failed");
        } finally {
            setIsDeletingTx(false);
        }
    };

    const handleCloseForm = () => {
        setIsAddingParams(null);
        setEditingTransaction(null);
        setAmount('');
        setDescription('');
    };

    // Pagination Logic
    const totalPages = Math.ceil(transactions.length / ITEMS_PER_PAGE);
    const paginatedTransactions = transactions.slice(
        (currentPage - 1) * ITEMS_PER_PAGE,
        currentPage * ITEMS_PER_PAGE
    );

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-xl cursor-pointer" onClick={onClose}></div>
            <div className="relative w-full max-w-5xl bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col h-full max-h-[90vh] animate-in zoom-in duration-300">

                {/* Header Section */}
                <div className="p-4 sm:p-6 border-b border-border-subtle bg-gradient-to-br from-surface-light/30 to-transparent flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 blur-3xl rounded-full -mr-20 -mt-20 pointer-events-none"></div>

                    <div className="relative z-10 pr-12 sm:pr-0">
                        <div className="flex items-center gap-3 mb-1">
                            <h2 className="text-xl sm:text-2xl font-black text-text-main uppercase tracking-tight leading-none">{supplier.name}</h2>
                        </div>
                        <p className="text-[8px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-text-muted opacity-80 flex items-center gap-2">
                            <TrendingUp size={10} className="text-primary" />
                            Transaction Ledger
                        </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-6 sm:gap-10 relative z-10">
                        <div className="text-left sm:text-right">
                            <p className="text-[7px] sm:text-[9px] font-black uppercase tracking-[0.2em] text-text-muted mb-0.5 opacity-60 text-end">Net Payable</p>
                            <div className={`text-xl sm:text-2xl font-black tracking-tighter flex items-baseline justify-end gap-1 ${currentBalance > 0 ? 'text-red-500' : currentBalance < 0 ? 'text-green-500' : 'text-text-main'}`}>
                                {Math.abs(currentBalance).toLocaleString()}
                                <span className="text-[10px] sm:text-xs font-black opacity-40 ml-0.5">
                                    {currentBalance > 0 ? 'DR' : currentBalance < 0 ? 'CR' : ''}
                                </span>
                            </div>
                        </div>
                        <button onClick={onClose} className="absolute -top-10 -right-2 sm:relative sm:top-0 sm:right-0 size-10 rounded-full border border-border-subtle flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer group">
                            <X size={20} className="group-hover:rotate-90 transition-transform duration-300" />
                        </button>
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
                    {/* Left: Transaction History */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6 flex flex-col bg-surface min-h-0">
                        <div className="flex-1 space-y-3">
                            {loading ? (
                                <div className="text-center py-20 opacity-50">Loading History...</div>
                            ) : transactions.length === 0 ? (
                                <div className="text-center py-20 opacity-30 flex flex-col items-center">
                                    <div className="size-16 rounded-full bg-surface-light flex items-center justify-center mb-4 text-text-muted">
                                        <TrendingUp size={32} />
                                    </div>
                                    <p className="font-black uppercase tracking-widest">No Transactions Found</p>
                                </div>
                            ) : (
                                <>
                                    {paginatedTransactions.map((tx, idx) => (
                                        <div key={tx.id} className={`group flex items-center justify-between p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer animate-in fade-in slide-in-from-bottom duration-300 ${editingTransaction?.id === tx.id ? 'bg-primary/10 border-primary shadow-lg shadow-primary/5' : 'bg-surface-light border-border-subtle hover:border-primary/30 hover:bg-surface-light'
                                            }`} style={{ animationDelay: `${idx * 40}ms` }}>
                                            <div className="flex items-center gap-4 min-w-0">
                                                <div className={`size-10 sm:size-12 rounded-xl flex items-center justify-center border shadow-sm transition-transform group-hover:scale-110 shrink-0 ${tx.type === 'BILL' || tx.type === 'PARTIAL' ? 'bg-red-500/10 border-red-500/20 text-red-500' :
                                                    tx.type === 'PAYMENT' ? 'bg-green-500/10 border-green-500/20 text-green-500' :
                                                        'bg-primary/10 border-primary/20 text-primary'
                                                    }`}>
                                                    {tx.type === 'BILL' || tx.type === 'PARTIAL' ? <ArrowDownLeft size={20} /> :
                                                        tx.type === 'PAYMENT' ? <ArrowUpRight size={20} /> :
                                                            <TrendingUp size={20} />}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                                                        <p className="font-black text-[13px] sm:text-[15px] text-text-main truncate max-w-[150px] sm:max-w-[300px]">{tx.description}</p>
                                                        {tx.type === 'PAID' && <span className="text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">Neutral</span>}
                                                        {tx.type === 'PARTIAL' && <span className="text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-500 border border-orange-500/20">Partial</span>}
                                                    </div>
                                                    <p className="text-[9px] sm:text-[11px] text-text-muted font-bold uppercase tracking-widest opacity-80">
                                                        {tx.date?.toDate().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} • {tx.date?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-3 sm:gap-6 shrink-0">
                                                <div className={`text-right font-black text-base sm:text-xl tracking-tighter ${tx.type === 'BILL' || tx.type === 'PARTIAL' ? 'text-red-500' : tx.type === 'PAYMENT' ? 'text-green-500' : 'text-primary'}`}>
                                                    <span className="text-xs sm:text-sm mr-0.5 opacity-50">{tx.type === 'BILL' || tx.type === 'PARTIAL' ? '+' : tx.type === 'PAYMENT' ? '-' : '±'}</span>
                                                    {tx.amount.toLocaleString()}
                                                </div>

                                                {/* Edit/Delete Actions */}
                                                <div className="hidden sm:flex items-center gap-2">
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleEditClick(tx); }}
                                                        className="size-8 rounded-full bg-surface-light border border-border-subtle flex items-center justify-center text-text-muted hover:text-primary hover:border-primary transition-all active:scale-90"
                                                    >
                                                        <Edit2 size={14} />
                                                    </button>
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleDeleteTransaction(tx); }}
                                                        className="size-8 rounded-full bg-surface-light border border-border-subtle flex items-center justify-center text-text-muted hover:text-red-500 hover:border-red-500 transition-all active:scale-90"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}

                                    {/* Pagination Controls */}
                                    {totalPages > 1 && (
                                        <div className="flex items-center justify-center gap-4 pt-4 mt-4 border-t border-border-subtle">
                                            <button
                                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                                disabled={currentPage === 1}
                                                className="text-xs font-black uppercase tracking-widest text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                                            >
                                                Previous
                                            </button>
                                            <span className="text-xs font-black text-text-main">
                                                Page {currentPage} of {totalPages}
                                            </span>
                                            <button
                                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                                disabled={currentPage === totalPages}
                                                className="text-xs font-black uppercase tracking-widest text-text-muted hover:text-text-main disabled:opacity-30 cursor-pointer"
                                            >
                                                Next
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {/* Right: Actions Panel */}
                    <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-border-subtle bg-surface-light/10 p-5 sm:p-6 shrink-0">
                        <div className="grid grid-cols-2 md:grid-cols-1 gap-3 sm:gap-4 h-full">
                            {!isAddingParams && !editingTransaction ? (
                                <>
                                    <button
                                        onClick={() => setIsAddingParams({ type: 'BILL' })}
                                        className="p-4 sm:p-5 rounded-2xl bg-red-500/5 border border-red-500/20 hover:bg-red-500/10 hover:border-red-500/40 transition-all group text-left relative overflow-hidden cursor-pointer"
                                    >
                                        <div className="relative z-10">
                                            <div className="flex items-center justify-between mb-1 text-red-500">
                                                <h3 className="font-black uppercase tracking-wider text-[10px] sm:text-xs">Add Bill</h3>
                                                <ArrowDownLeft size={16} />
                                            </div>
                                            <p className="text-[8px] sm:text-[9px] text-text-muted font-bold uppercase tracking-widest opacity-60">Increases Debt</p>
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => setIsAddingParams({ type: 'PAYMENT' })}
                                        className="p-4 sm:p-5 rounded-2xl bg-green-500/5 border border-green-500/20 hover:bg-green-500/10 hover:border-green-500/40 transition-all group text-left relative overflow-hidden cursor-pointer"
                                    >
                                        <div className="relative z-10">
                                            <div className="flex items-center justify-between mb-1 text-green-500">
                                                <h3 className="font-black uppercase tracking-wider text-[10px] sm:text-xs">Payment</h3>
                                                <ArrowUpRight size={16} />
                                            </div>
                                            <p className="text-[8px] sm:text-[9px] text-text-muted font-bold uppercase tracking-widest opacity-60">Reduces Debt</p>
                                        </div>
                                    </button>
                                </>
                            ) : (
                                <form onSubmit={handleTransaction} className="col-span-2 md:col-span-1 flex flex-col h-full animate-in slide-in-from-right duration-300">
                                    <div className="flex items-center justify-between mb-8">
                                        <div>
                                            <h3 className={`text-xl font-black uppercase tracking-tight ${isAddingParams?.type === 'BILL' || isAddingParams?.type === 'PARTIAL' ? 'text-red-500' : isAddingParams?.type === 'PAYMENT' ? 'text-green-500' : 'text-primary'}`}>
                                                {editingTransaction ? 'Edit Entry' : `Add ${isAddingParams?.type}`}
                                            </h3>
                                            <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Update Ledger Balance</p>
                                        </div>
                                        <button onClick={handleCloseForm} type="button" className="size-10 rounded-full bg-surface border border-border-subtle flex items-center justify-center text-text-muted hover:text-text-main cursor-pointer hover:bg-surface-light transition-all">
                                            <X size={20} />
                                        </button>
                                    </div>


                                    <div className="space-y-4 flex-1">
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.1em] ml-1">Voucher Amount</label>
                                            <div className="relative group">
                                                <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg font-black opacity-20 group-focus-within:opacity-100 transition-opacity">Rs.</span>
                                                <input
                                                    autoFocus
                                                    type="number"
                                                    required
                                                    min="1"
                                                    placeholder="0"
                                                    className="w-full bg-surface border-2 border-border-subtle rounded-2xl pl-16 pr-5 py-4 text-xl font-black focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all text-text-main shadow-sm"
                                                    value={amount}
                                                    onChange={e => setAmount(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.1em] ml-1">Reference Note</label>
                                            <textarea
                                                rows={3}
                                                placeholder={isAddingParams?.type === 'BILL' ? 'e.g. 50kg Chicken, Ref #102' : 'e.g. Bank Transfer, Cash'}
                                                className="w-full bg-surface border-2 border-border-subtle rounded-2xl px-5 py-4 text-sm font-bold focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all resize-none shadow-inner"
                                                value={description}
                                                onChange={e => setDescription(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    <button
                                        disabled={isSubmitting}
                                        type="submit"
                                        className={`w-full py-4 rounded-xl font-black uppercase tracking-widest text-white shadow-lg mt-4 transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${isAddingParams?.type === 'BILL' || isAddingParams?.type === 'PARTIAL' ? 'bg-red-500 shadow-red-500/10 hover:bg-red-600' :
                                            isAddingParams?.type === 'PAYMENT' ? 'bg-green-500 shadow-green-500/10 hover:bg-green-600' :
                                                'bg-primary shadow-primary/10 hover:bg-primary/80'
                                            }`}
                                    >
                                        {isSubmitting ? 'Processing...' : (editingTransaction ? 'Update Entry' : `Confirm ${isAddingParams?.type}`)}
                                    </button>
                                </form>
                            )}
                        </div>
                    </div>
                </div>

                <ConfirmationModal
                    isOpen={confirmDeleteTx.isOpen}
                    onClose={() => setConfirmDeleteTx({ isOpen: false, transaction: null })}
                    onConfirm={confirmDeleteAction}
                    isLoading={isDeletingTx}
                    title="Delete Transaction"
                    message="Are you sure you want to delete this transaction?"
                    confirmText="Delete"
                    variant="danger"
                >
                    <div className="mt-4 p-4 rounded-2xl bg-surface-light border border-border-subtle">
                        <label className="flex items-center justify-between cursor-pointer group">
                            <div className="flex flex-col text-left">
                                <span className="text-[11px] font-black uppercase tracking-widest text-text-main group-hover:text-primary transition-colors">Adjust Balance</span>
                                <span className="text-[9px] font-bold text-text-muted mt-0.5">Reverse the impact on supplier's debt</span>
                            </div>
                            <div className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    className="sr-only peer"
                                    checked={adjustBalanceOnDelete}
                                    onChange={(e) => setAdjustBalanceOnDelete(e.target.checked)}
                                />
                                <div className="w-10 h-5 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-red-500"></div>
                            </div>
                        </label>
                    </div>
                </ConfirmationModal>
            </div>
        </div>
    );
}
