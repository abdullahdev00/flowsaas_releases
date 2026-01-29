import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { collection, query, where, onSnapshot, runTransaction, doc, Timestamp } from 'firebase/firestore';
import { X, TrendingUp, ArrowDownLeft, ArrowUpRight, Edit2, Trash2 } from 'lucide-react';
import ConfirmationModal from '../ui/ConfirmationModal';

interface Supplier {
    id: string;
    name: string;
    currentBalance: number;
}

interface Transaction {
    id: string;
    type: 'BILL' | 'PAYMENT';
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
    const [isAddingParams, setIsAddingParams] = useState<{ type: 'BILL' | 'PAYMENT' } | null>(null);
    const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

    const [amount, setAmount] = useState('');
    const [description, setDescription] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isDeletingTx, setIsDeletingTx] = useState(false);
    const [confirmDeleteTx, setConfirmDeleteTx] = useState<{ isOpen: boolean; transaction: Transaction | null }>({
        isOpen: false,
        transaction: null
    });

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
                    // IF old was BILL (+), we subtract. IF old was PAYMENT (-), we add.
                    if (editingTransaction.type === 'BILL') newBalance -= oldVal;
                    else newBalance += oldVal;

                    // Apply New Effect
                    // IF new is BILL, add. IF new is PAYMENT, subtract.
                    if (type === 'BILL') newBalance += val;
                    else newBalance -= val;

                    // Update Transaction
                    const txRef = doc(db, 'supplier_transactions', editingTransaction.id);
                    transaction.update(txRef, {
                        type: type,
                        amount: val,
                        description: description,
                        // Not updating date to keep history accurate, or maybe update it? Let's keep original date.
                    });

                } else {
                    // Create Mode
                    if (type === 'BILL') newBalance += val;
                    else newBalance -= val;

                    const newTxRef = doc(collection(db, 'supplier_transactions'));
                    transaction.set(newTxRef, {
                        supplierId: supplier.id,
                        type: type,
                        amount: val,
                        description: description || (type === 'BILL' ? 'New Bill' : 'Payment Made'),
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

                // Reverse Effect
                if (tx.type === 'BILL') newBalance -= tx.amount;
                else newBalance += tx.amount;

                transaction.update(supplierRef, { currentBalance: newBalance });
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
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-md cursor-pointer" onClick={onClose}></div>
            <div className="relative w-full max-w-4xl bg-surface border border-border-subtle rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col h-auto max-h-[90vh] sm:h-[90vh] animate-in zoom-in duration-300">

                {/* Header Section */}
                <div className="p-5 sm:p-8 border-b border-border-subtle bg-surface-light/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0 relative">
                    <div className="pr-10 sm:pr-0">
                        <h2 className="text-xl sm:text-3xl font-black text-text-main uppercase tracking-tighter leading-tight sm:leading-none truncate max-w-[200px] sm:max-w-none">{supplier.name}</h2>
                        <p className="text-[8px] sm:text-[10px] font-black uppercase tracking-widest text-text-muted mt-0.5 sm:mt-1">Transaction Ledger</p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-6 sm:gap-8">
                        <div className="text-left sm:text-right">
                            <p className="text-[8px] sm:text-[9px] font-black uppercase tracking-widest text-text-muted mb-0.5 sm:mb-1">Net Payable</p>
                            <div className={`text-xl sm:text-2xl font-black tracking-tighter ${currentBalance > 0 ? 'text-red-500' : currentBalance < 0 ? 'text-green-500' : 'text-text-main'}`}>
                                {Math.abs(currentBalance).toLocaleString()}
                                <span className="text-[10px] sm:text-xs ml-1 opacity-60">
                                    {currentBalance > 0 ? 'DR' : currentBalance < 0 ? 'CR' : ''}
                                </span>
                            </div>
                        </div>
                        <button onClick={onClose} className="absolute top-4 right-4 sm:relative sm:top-0 sm:right-0 size-10 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer">
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto flex flex-col md:flex-row">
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
                                    {paginatedTransactions.map(tx => (
                                        <div key={tx.id} className={`group flex items-center justify-between p-4 rounded-2xl border transition-all cursor-pointer ${editingTransaction?.id === tx.id ? 'bg-primary/5 border-primary' : 'bg-surface-light border-border-subtle hover:border-primary/20'
                                            }`}>
                                            <div className="flex items-center gap-4">
                                                <div className={`size-8 sm:size-10 rounded-full flex items-center justify-center border shrink-0 ${tx.type === 'BILL' ? 'bg-red-500/10 border-red-500/20 text-red-500' : 'bg-green-500/10 border-green-500/20 text-green-500'
                                                    }`}>
                                                    {tx.type === 'BILL' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-bold text-xs sm:text-sm text-text-main truncate">{tx.description}</p>
                                                    <p className="text-[8px] sm:text-[10px] text-text-muted font-bold uppercase tracking-widest">
                                                        {tx.date?.toDate().toLocaleDateString()} • {tx.date?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-4">
                                                <div className={`text-right font-black ${tx.type === 'BILL' ? 'text-red-500' : 'text-green-500'}`}>
                                                    {tx.type === 'BILL' ? '+' : '-'} {tx.amount.toLocaleString()}
                                                </div>

                                                {/* Edit/Delete Actions */}
                                                <div className="flex items-center gap-1 transition-opacity">
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleEditClick(tx); }}
                                                        className="size-7 rounded-full bg-surface border border-border-subtle flex items-center justify-center text-text-muted hover:text-primary hover:border-primary transition-all"
                                                    >
                                                        <Edit2 size={12} />
                                                    </button>
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleDeleteTransaction(tx); }}
                                                        className="size-7 rounded-full bg-surface border border-border-subtle flex items-center justify-center text-text-muted hover:text-red-500 hover:border-red-500 transition-all"
                                                    >
                                                        <Trash2 size={12} />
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
                    <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-border-subtle bg-surface-light/10 p-4 sm:p-6 flex flex-row md:flex-col gap-3 sm:gap-4 shrink-0 overflow-x-auto no-scrollbar">
                        {!isAddingParams && !editingTransaction ? (
                            <>
                                <button
                                    onClick={() => setIsAddingParams({ type: 'BILL' })}
                                    className="flex-1 md:flex-none p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-red-500/5 border border-red-500/20 hover:bg-red-500/10 hover:border-red-500/40 transition-all group text-left relative overflow-hidden cursor-pointer min-w-[140px]"
                                >
                                    <div className="relative z-10">
                                        <div className="flex items-center justify-between mb-1 sm:mb-2 text-red-500">
                                            <h3 className="font-black uppercase tracking-wider text-[10px] sm:text-xs">Add Bill</h3>
                                            <ArrowDownLeft size={16} />
                                        </div>
                                        <p className="text-[8px] sm:text-[10px] text-text-muted font-medium line-clamp-2 sm:line-clamp-none">Increases payable amount.</p>
                                    </div>
                                </button>

                                <button
                                    onClick={() => setIsAddingParams({ type: 'PAYMENT' })}
                                    className="flex-1 md:flex-none p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-green-500/5 border border-green-500/20 hover:bg-green-500/10 hover:border-green-500/40 transition-all group text-left relative overflow-hidden cursor-pointer min-w-[140px]"
                                >
                                    <div className="relative z-10">
                                        <div className="flex items-center justify-between mb-1 sm:mb-2 text-green-500">
                                            <h3 className="font-black uppercase tracking-wider text-[10px] sm:text-xs">Payment</h3>
                                            <ArrowUpRight size={16} />
                                        </div>
                                        <p className="text-[8px] sm:text-[10px] text-text-muted font-medium line-clamp-2 sm:line-clamp-none">Reduces payable amount.</p>
                                    </div>
                                </button>
                            </>
                        ) : (
                            <form onSubmit={handleTransaction} className="flex-1 flex flex-col animate-in slide-in-from-right duration-300">
                                <div className="flex items-center justify-between mb-6">
                                    <h3 className={`font-black uppercase tracking-wider ${isAddingParams?.type === 'BILL' ? 'text-red-500' : 'text-green-500'}`}>
                                        {editingTransaction ? 'Edit Transaction' : `New ${isAddingParams?.type === 'BILL' ? 'Bill' : 'Payment'}`}
                                    </h3>
                                    <button onClick={handleCloseForm} type="button" className="text-text-muted hover:text-text-main cursor-pointer">
                                        <X size={18} />
                                    </button>
                                </div>


                                <div className="space-y-4 flex-1">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Amount</label>
                                        <input
                                            autoFocus
                                            type="number"
                                            required
                                            min="1"
                                            placeholder="0"
                                            className="w-full bg-surface border border-border-subtle rounded-2xl px-5 py-4 text-xl font-black focus:outline-none focus:border-primary transition-all"
                                            value={amount}
                                            onChange={e => setAmount(e.target.value)}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Note / Description</label>
                                        <textarea
                                            rows={3}
                                            placeholder={isAddingParams?.type === 'BILL' ? 'e.g. 50kg Chicken, Reference #123' : 'e.g. Cash Handover, Bank Transfer'}
                                            className="w-full bg-surface border border-border-subtle rounded-2xl px-5 py-4 text-sm focus:outline-none focus:border-primary transition-all resize-none"
                                            value={description}
                                            onChange={e => setDescription(e.target.value)}
                                        />
                                    </div>
                                </div>

                                <button
                                    disabled={isSubmitting}
                                    type="submit"
                                    className={`w-full py-5 rounded-full font-black uppercase tracking-widest text-white shadow-xl mt-6 transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${isAddingParams?.type === 'BILL' ? 'bg-red-500 shadow-red-500/20 hover:bg-red-600' : 'bg-green-500 shadow-green-500/20 hover:bg-green-600'
                                        }`}
                                >
                                    {isSubmitting ? 'Processing...' : (editingTransaction ? 'Update Transaction' : `Confirm ${isAddingParams?.type}`)}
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
                message="Are you sure you want to delete this transaction? The supplier's current balance will be automatically adjusted to reflect this change."
                confirmText="Delete"
                variant="danger"
            />
        </div>
    );
}
