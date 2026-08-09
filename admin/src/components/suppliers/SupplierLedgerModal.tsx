import { useState, useEffect } from 'react';
import { db, storage } from '../../firebase';
import { collection, query, where, onSnapshot, runTransaction, doc, Timestamp } from 'firebase/firestore';
import { ref, deleteObject } from 'firebase/storage';
import { X, TrendingUp, ArrowDownLeft, ArrowUpRight, Edit2, Trash2, Paperclip, Server } from 'lucide-react';
import ConfirmationModal from '../ui/ConfirmationModal';
import SupplierTransactionModal from './SupplierTransactionModal';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';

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
    attachmentUrl?: string;
    attachmentType?: 'image' | 'pdf';
    fileName?: string;
}

interface SupplierLedgerModalProps {
    supplier: Supplier;
    onClose: () => void;
    onRefresh?: () => void;
}

export default function SupplierLedgerModal({ supplier, onClose, onRefresh }: SupplierLedgerModalProps) {
    const { businessId, isFirebaseLegacy } = useAuth();
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [currentBalance, setCurrentBalance] = useState(supplier.currentBalance);
    const [currentPage, setCurrentPage] = useState(1);
    const ITEMS_PER_PAGE = 20;

    const [isDeletingTx, setIsDeletingTx] = useState(false);
    const [adjustBalanceOnDelete, setAdjustBalanceOnDelete] = useState(true);
    const [confirmDeleteTx, setConfirmDeleteTx] = useState<{ isOpen: boolean; transaction: Transaction | null }>({
        isOpen: false,
        transaction: null
    });
    const [expandedTxId, setExpandedTxId] = useState<string | null>(null);
    const [viewingAttachment, setViewingAttachment] = useState<{ url: string; type: string; name?: string } | null>(null);

    // 🚀 Transaction Modal States
    const [activeTxnType, setActiveTxnType] = useState<'BILL' | 'PAYMENT' | 'PAID' | 'PARTIAL' | null>(null);
    const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);

    const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();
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

    const fetchLocalData = async (isInitial = false) => {
        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
        if (isTauri && isMongoLocalEnabled) {
            try {
                if (isInitial) setLoading(true);
                const { mongoService } = await import('../../services/mongoService');
                const [txData, supRows] = await Promise.all([
                    mongoService.find('suppliertransactions', { supplierId: supplier.id }).catch(() => []),
                    mongoService.find('suppliers', { id: supplier.id }).catch(() => [])
                ]);

                const formatted = txData.map((tx: any) => ({
                    ...tx,
                    date: tx.date ? {
                        toDate: () => new Date(tx.date),
                        seconds: Math.floor(new Date(tx.date).getTime() / 1000)
                    } : Timestamp.now()
                }));
                setTransactions(formatted.sort((a: any, b: any) => b.date.seconds - a.date.seconds));

                if (supRows.length > 0) {
                    setCurrentBalance(supRows[0].currentBalance || 0);
                }
                return;
            } catch (err) {
                console.error("Native Tauri Mongo Ledger Fetch Error:", err);
            } finally {
                if (isInitial) setLoading(false);
                if (onRefresh) onRefresh();
            }
        }

        if (!isMongoLocalEnabled) return;
        try {
            if (isInitial) setLoading(true);
            const [txRes, supplierRes] = await Promise.all([
                axios.get(`${localServerUrl}/api/supplier_transactions?supplierId=${supplier.id}${!isFirebaseLegacy && businessId ? `&businessId=${businessId}` : ''}`),
                axios.get(`${localServerUrl}/api/suppliers/${supplier.id}${!isFirebaseLegacy && businessId ? `?businessId=${businessId}` : ''}`)
            ]);
            
            if (txRes.data.success) {
                const formatted = txRes.data.data.map((tx: any) => ({
                    ...tx,
                    date: tx.date ? {
                        toDate: () => new Date(tx.date),
                        seconds: Math.floor(new Date(tx.date).getTime() / 1000)
                    } : Timestamp.now()
                }));
                setTransactions(formatted.sort((a: any, b: any) => b.date.seconds - a.date.seconds));
            }
            if (supplierRes.data.success) {
                setCurrentBalance(supplierRes.data.data.currentBalance);
            }
        } catch (err) {
            console.error("Local Ledger Fetch Error:", err);
        } finally {
            if (isInitial) setLoading(false);
            if (onRefresh) onRefresh();
        }
    };

    const fetchSqliteData = async (isInitial = false) => {
        try {
            const { sqliteService } = await import('../../services/sqliteService');
            await sqliteService.initialize();
            
            if (isInitial) setLoading(true);
            
            const [txRows, supplierRows] = await Promise.all([
                sqliteService.query('SELECT data, syncStatus FROM suppliertransactions'),
                sqliteService.query('SELECT data FROM suppliers WHERE id = ?', [supplier.id])
            ]);
            
            let txData = txRows.map(r => {
                const parsed = JSON.parse(r.data);
                return {
                    ...parsed,
                    isSynced: r.syncStatus === 'synced',
                    date: parsed.date ? {
                        toDate: () => new Date(parsed.date),
                        seconds: Math.floor(new Date(parsed.date).getTime() / 1000)
                    } : Timestamp.now()
                };
            }) as any[];
            
            // Filter transactions for this supplier
            txData = txData.filter(tx => tx.supplierId === supplier.id);
            // Sort by date descending
            txData.sort((a, b) => b.date.seconds - a.date.seconds);
            setTransactions(txData);
            
            if (supplierRows.length > 0) {
                const sData = JSON.parse(supplierRows[0].data);
                setCurrentBalance(sData.currentBalance || 0);
            }
        } catch (err) {
            console.error("Local SQLite Ledger Fetch Error:", err);
        } finally {
            if (isInitial) setLoading(false);
            if (onRefresh) onRefresh();
        }
    };

    useEffect(() => {
        if (isSqliteLocalEnabled) {
            fetchSqliteData(true);
            const interval = setInterval(() => fetchSqliteData(false), 5000);
            return () => clearInterval(interval);
        }

        if (isMongoLocalEnabled) {
            fetchLocalData(true);
            const interval = setInterval(() => fetchLocalData(false), 10000); // Poll every 10s as safety
            return () => clearInterval(interval);
        }

        let q = query(
            collection(db, 'supplier_transactions'),
            where('supplierId', '==', supplier.id)
        );

        if (!isFirebaseLegacy && businessId) {
            q = query(
                collection(db, 'supplier_transactions'),
                where('supplierId', '==', supplier.id),
                where('businessId', '==', businessId)
            );
        }

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Transaction[];

            // Sort by date descending
            data.sort((a, b) => b.date.seconds - a.date.seconds);

            setTransactions(data);
            setLoading(false);
        });

        const unsubSupplier = onSnapshot(doc(db, 'suppliers', supplier.id), (docSnap) => {
            if (docSnap.exists()) {
                setCurrentBalance(docSnap.data().currentBalance || 0);
            }
        });

        return () => {
            unsubscribe();
            unsubSupplier();
        };
    }, [supplier.id, businessId, isFirebaseLegacy, isSqliteLocalEnabled]);

    const handleEditClick = (tx: Transaction) => {
        setEditingTxn(tx);
        setActiveTxnType(tx.type);
    };

    const handleDeleteTransaction = (tx: Transaction) => {
        setConfirmDeleteTx({ isOpen: true, transaction: tx });
    };

    const confirmDeleteAction = async () => {
        const tx = confirmDeleteTx.transaction;
        if (!tx) return;

        setIsDeletingTx(true);

        if (isSqliteLocalEnabled) {
            try {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();
                
                await sqliteService.transaction(async (dbInstance) => {
                    const res = await dbInstance.query('SELECT data FROM suppliers WHERE id = ?', [supplier.id]);
                    const rows = res.values || [];
                    if (rows.length === 0) throw new Error("Supplier not found");
                    const supplierDoc = JSON.parse(rows[0].data);
                    const currentBal = supplierDoc.currentBalance || 0;
                    let newBalance = currentBal;
                    
                    if (adjustBalanceOnDelete) {
                        if (tx.type === 'BILL' || tx.type === 'PARTIAL') newBalance -= tx.amount;
                        else if (tx.type === 'PAYMENT') newBalance += tx.amount;
                    }
                    
                    supplierDoc.currentBalance = newBalance;
                    supplierDoc.updatedAt = new Date().toISOString();
                    
                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const { doc, runTransaction, Timestamp } = await import('firebase/firestore');
                            await runTransaction(db, async (fbTx) => {
                                const supRef = doc(db, 'suppliers', supplier.id);
                                fbTx.update(supRef, {
                                    currentBalance: newBalance,
                                    updatedAt: Timestamp.now()
                                });
                                fbTx.delete(doc(db, 'supplier_transactions', tx.id));
                            });
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[SupplierLedger SQLite Delete Sync] Firestore delete transaction failed:', fbErr);
                        }
                    }
                    
                    // Update supplier
                    await dbInstance.run(
                        'INSERT INTO suppliers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [supplier.id, JSON.stringify(supplierDoc), new Date().toISOString(), syncStatus]
                    );
                    
                    // Delete transaction
                    await dbInstance.run('DELETE FROM suppliertransactions WHERE id = ?', [tx.id]);
                });
                
                // 🗑️ Delete attachment from storage
                if (tx.attachmentUrl && tx.attachmentUrl.trim().length > 10 && isOnline) {
                    try {
                        const attachmentRef = ref(storage, tx.attachmentUrl);
                        await deleteObject(attachmentRef);
                    } catch (storageError) {
                        try {
                            const decodedUrl = decodeURIComponent(tx.attachmentUrl);
                            const pathPart = decodedUrl.split('/o/')[1]?.split('?')[0];
                            if (pathPart) {
                                await deleteObject(ref(storage, pathPart));
                            }
                        } catch (fallbackError) {}
                    }
                }
                
                await fetchSqliteData(false);
                if (onRefresh) onRefresh();
                setConfirmDeleteTx({ isOpen: false, transaction: null });
            } catch (err: any) {
                console.error("Local SQLite transaction delete error:", err);
                alert(`Failed to delete transaction: ${err.message || err}`);
            } finally {
                setIsDeletingTx(false);
            }
            return;
        }

        try {
            if (isMongoLocalEnabled) {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.deleteOne('suppliertransactions', { id: tx.id });
                        if (adjustBalanceOnDelete) {
                            const supRows = await mongoService.find('suppliers', { id: supplier.id }).catch(() => []);
                            if (supRows.length > 0) {
                                const supDoc = supRows[0];
                                let newBalance = supDoc.currentBalance || 0;
                                if (tx.type === 'BILL' || tx.type === 'PARTIAL') newBalance -= tx.amount;
                                else if (tx.type === 'PAYMENT') newBalance += tx.amount;
                                await mongoService.updateOne('suppliers', { id: supplier.id }, {
                                    ...supDoc,
                                    currentBalance: newBalance,
                                    updatedAt: new Date().toISOString()
                                }, true);
                            }
                        }
                    } else {
                        await axios.delete(`${localServerUrl}/api/supplier_transactions/${tx.id}?adjustBalance=${adjustBalanceOnDelete}`);
                    }
                    
                    // 🗑️ Delete attachment from storage BEFORE closing modal
                    if (tx.attachmentUrl && tx.attachmentUrl.trim().length > 10) {
                        try {
                            const attachmentRef = ref(storage, tx.attachmentUrl);
                            await deleteObject(attachmentRef);
                        } catch (storageError) {
                            try {
                                const decodedUrl = decodeURIComponent(tx.attachmentUrl);
                                const pathPart = decodedUrl.split('/o/')[1]?.split('?')[0];
                                if (pathPart) {
                                    await deleteObject(ref(storage, pathPart));
                                }
                            } catch (fallbackError) {}
                        }
                    }

                    // Refresh data manually for local server
                    await fetchLocalData(false);
                    if (onRefresh) onRefresh();
                    setConfirmDeleteTx({ isOpen: false, transaction: null });
                } catch (err: any) {
                    console.error("Local transaction delete error:", err);
                    alert(`Failed to delete transaction: ${err.response?.data?.error || err.message || err}`);
                } finally {
                    setIsDeletingTx(false);
                }
                return;
            } else {
                await runTransaction(db, async (transaction) => {
                    const supplierRef = doc(db, 'suppliers', supplier.id);
                    const supplierDoc = await transaction.get(supplierRef);
                    if (!supplierDoc.exists()) throw new Error("Supplier not found");

                    const currentBal = supplierDoc.data().currentBalance || 0;
                    let newBalance = currentBal;

                    if (adjustBalanceOnDelete) {
                        // Reverse the effect of the transaction being deleted
                        if (tx.type === 'BILL' || tx.type === 'PARTIAL') newBalance -= tx.amount;
                        else if (tx.type === 'PAYMENT') newBalance += tx.amount;
                    }

                    transaction.update(supplierRef, { currentBalance: newBalance });
                    transaction.delete(doc(db, 'supplier_transactions', tx.id));
                });
            }

            // 🗑️ Delete attachment from storage BEFORE closing modal but AFTER db transaction
            if (tx.attachmentUrl && tx.attachmentUrl.trim().length > 10) {
                try {
                    let attachmentRef;
                    if (tx.attachmentUrl.includes('firebasestorage.googleapis.com')) {
                        attachmentRef = ref(storage, tx.attachmentUrl);
                    } else {
                        // Might be a relative path stored previously
                        attachmentRef = ref(storage, tx.attachmentUrl);
                    }
                    
                    if (attachmentRef) {
                        await deleteObject(attachmentRef);
                        console.log("Attachment storage cleaned up successfully");
                    }
                } catch (storageError: any) {
                    console.error("Storage delete fail, trying fallback:", storageError);
                    // Fallback: If ref(storage, url) failed, try manual path extraction
                    try {
                        const decodedUrl = decodeURIComponent(tx.attachmentUrl);
                        const pathPart = decodedUrl.split('/o/')[1]?.split('?')[0];
                        if (pathPart) {
                            const fallbackRef = ref(storage, pathPart);
                            await deleteObject(fallbackRef);
                            console.log("Fallback cleanup success");
                        }
                    } catch (fallbackError) {
                        console.warn("Storage cleanup failed completely - file might be orphaned:", fallbackError);
                        // We still proceed so the user doesn't get stuck with a ghost transaction
                    }
                }
            }

            setConfirmDeleteTx({ isOpen: false, transaction: null });
        } catch (error) {
            console.error("Failed to delete transaction:", error);
            alert("Delete failed. Please try again.");
        } finally {
            setIsDeletingTx(false);
        }
    };

    const handleCloseTxnModal = () => {
        setActiveTxnType(null);
        setEditingTxn(null);
    };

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
                <div className="p-4 sm:p-6 border-b border-border-subtle bg-gradient-to-br from-surface-light/30 to-transparent flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0 relative">
                    <div className="relative z-10">
                        <h2 className="text-xl sm:text-2xl font-black text-text-main uppercase tracking-tight leading-none">{supplier.name}</h2>
                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted mt-1 opacity-80 flex items-center gap-2">
                            <TrendingUp size={10} className="text-primary" />
                            Transaction Ledger
                        </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-8 relative z-10">
                        <div className="text-right">
                            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-text-muted mb-0.5 opacity-60">Balance Due</p>
                            <div className={`text-xl sm:text-2xl font-black tracking-tighter flex items-baseline justify-end gap-1 ${currentBalance > 0 ? 'text-red-500' : 'text-green-500'}`}>
                                {Math.abs(currentBalance).toLocaleString()}
                            </div>
                        </div>
                        <button onClick={onClose} className="size-10 rounded-full border border-border-subtle flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer group">
                            <X size={20} className="group-hover:rotate-90 transition-transform duration-300" />
                        </button>
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar p-6 bg-surface-light/5">

                    {/* History List Header */}
                    <div className="flex items-center justify-between mb-4 px-2">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted opacity-40">Transaction Timeline</h4>
                        <div className="h-px flex-1 bg-border-subtle mx-4 opacity-50"></div>
                    </div>

                    {/* History List */}
                    <div className="space-y-4">
                        {loading ? (
                            <div className="flex flex-col items-center justify-center py-24 opacity-50 space-y-4">
                                <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                                <p className="text-[10px] font-black uppercase tracking-widest">Loading Records...</p>
                            </div>
                        ) : transactions.length === 0 ? (
                            <div className="text-center py-20 opacity-30 flex flex-col items-center">
                                <TrendingUp size={48} strokeWidth={1} className="mb-4" />
                                <p className="font-black uppercase tracking-widest text-xs">No transactions recorded yet</p>
                            </div>
                        ) : (
                            <>
                                <div className="space-y-3">
                                    {paginatedTransactions.map((tx: Transaction, idx: number) => {
                                        const isExpanded = expandedTxId === tx.id;
                                        return (
                                            <div 
                                                key={tx.id} 
                                                onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                                                className={`group flex flex-col p-4 rounded-[1.5rem] border transition-all animate-in fade-in slide-in-from-bottom duration-300 cursor-pointer ${
                                                    isExpanded ? 'bg-primary/5 border-primary shadow-lg shadow-primary/5 ring-1 ring-primary/20' : 
                                                    editingTxn?.id === tx.id ? 'bg-primary/5 border-primary shadow-md' : 
                                                    'bg-surface border-border-subtle hover:border-primary/20 hover:shadow-sm'
                                                }`} 
                                                style={{ animationDelay: `${idx * 20}ms` }}
                                            >
                                                {/* Compact Header Row */}
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className={`size-9 rounded-xl flex items-center justify-center border shadow-sm shrink-0 transition-transform ${isExpanded ? 'scale-110' : 'group-hover:scale-105'} ${
                                                            tx.type === 'BILL' || tx.type === 'PARTIAL' ? 'bg-red-500/5 border-red-500/10 text-red-500' :
                                                            tx.type === 'PAYMENT' ? 'bg-green-500/5 border-green-500/10 text-green-500' :
                                                            'bg-primary/5 border-primary/10 text-primary'
                                                        }`}>
                                                            {tx.type === 'BILL' || tx.type === 'PARTIAL' ? <ArrowDownLeft size={16} /> :
                                                             tx.type === 'PAYMENT' ? <ArrowUpRight size={16} /> :
                                                             <TrendingUp size={16} />}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className={`font-black uppercase tracking-tight leading-tight transition-all ${isExpanded ? 'text-[15px] whitespace-normal' : 'text-[13px] truncate'}`}>
                                                                {tx.description || tx.type}
                                                            </p>
                                                            <div className="flex items-center gap-2 mt-0.5 opacity-60">
                                                                <p className="text-[9px] text-text-muted font-black uppercase tracking-widest leading-none">
                                                                    {tx.date?.toDate().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} • {tx.date?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                                </p>
                                                                {tx.attachmentUrl && <Paperclip size={10} className="text-primary animate-pulse" />}
                                                                {(() => {
                                                                    const txSynced = (tx as any).isSynced !== false && (tx as any).sync !== false && (tx as any).synced !== false;
                                                                    return isMongoLocalEnabled && (
                                                                        <span
                                                                            title={txSynced ? 'Synced to Cloud' : 'Sync Pending'}
                                                                            className={`shrink-0 ${txSynced ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                                                        >
                                                                            <Server size={10} />
                                                                        </span>
                                                                    );
                                                                })()}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="text-right shrink-0">
                                                        <div className={`font-black tracking-tighter leading-none transition-all ${isExpanded ? 'text-2xl' : 'text-[17px]'} ${tx.type === 'BILL' || tx.type === 'PARTIAL' ? 'text-red-500' : tx.type === 'PAYMENT' ? 'text-green-500' : 'text-primary'}`}>
                                                            <span className="text-[10px] mr-0.5 opacity-60">{tx.type === 'BILL' || tx.type === 'PARTIAL' ? '+' : tx.type === 'PAYMENT' ? '-' : ''}</span>
                                                            {tx.amount.toLocaleString()}
                                                        </div>
                                                        {!isExpanded && tx.attachmentUrl && (
                                                            <div className="text-[8px] font-black uppercase tracking-tighter text-primary/60 mt-0.5">Attachment Attached</div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Expanded Content */}
                                                {isExpanded && (
                                                    <div className="mt-4 pt-4 border-t border-primary/10 flex flex-col gap-4 animate-in slide-in-from-top-2 duration-200">
                                                        {tx.description && (
                                                            <div className="bg-surface-light p-3 rounded-2xl border border-border-subtle shadow-inner">
                                                                <p className="text-[9px] font-black uppercase tracking-widest text-text-muted mb-1 opacity-50">Transaction Notes</p>
                                                                <p className="text-xs font-bold text-text-main leading-relaxed">{tx.description}</p>
                                                            </div>
                                                        )}

                                                        <div className="flex items-center justify-between gap-4">
                                                            <div className="flex items-center gap-2">
                                                                {tx.attachmentUrl && (
                                                                    <button 
                                                                        onClick={(e) => { 
                                                                            e.stopPropagation(); 
                                                                            setViewingAttachment({ url: tx.attachmentUrl!, type: tx.attachmentType || 'image', name: tx.fileName });
                                                                        }}
                                                                        className="h-10 px-4 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center gap-2 text-primary hover:bg-primary hover:text-white transition-all active:scale-95 group/btn"
                                                                    >
                                                                        <Paperclip size={14} className="group-hover/btn:rotate-12 transition-transform" />
                                                                        <span className="text-[10px] font-black uppercase tracking-widest">View Attachment</span>
                                                                    </button>
                                                                )}
                                                            </div>

                                                            <div className="flex items-center gap-2">
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); handleEditClick(tx); }}
                                                                    className="size-10 rounded-xl bg-surface-light border border-border-subtle flex items-center justify-center text-text-muted hover:text-primary hover:border-primary transition-all active:scale-90 shadow-sm"
                                                                >
                                                                    <Edit2 size={16} />
                                                                </button>
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); handleDeleteTransaction(tx); }}
                                                                    className="size-10 rounded-xl bg-red-500/5 border border-red-500/10 flex items-center justify-center text-text-muted hover:text-red-500 hover:border-red-500 transition-all active:scale-90 shadow-sm"
                                                                >
                                                                    <Trash2 size={16} />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>

                                {totalPages > 1 && (
                                    <div className="flex items-center justify-center gap-8 mt-10">
                                        <button
                                            onClick={() => setCurrentPage((p: number) => Math.max(1, p - 1))}
                                            disabled={currentPage === 1}
                                            className="px-6 py-2.5 rounded-2xl border border-border-subtle text-[11px] font-black uppercase tracking-[0.2em] text-text-muted hover:text-text-main hover:border-primary/50 disabled:opacity-20 cursor-pointer transition-all"
                                        >
                                            Prev
                                        </button>
                                        <span className="text-[11px] font-black text-text-muted uppercase tracking-[0.25em]">
                                            <span className="text-text-main font-black">{currentPage}</span> / {totalPages}
                                        </span>
                                        <button
                                            onClick={() => setCurrentPage((p: number) => Math.min(totalPages, p + 1))}
                                            disabled={currentPage === totalPages}
                                            className="px-6 py-2.5 rounded-2xl border border-border-subtle text-[11px] font-black uppercase tracking-[0.2em] text-text-muted hover:text-text-main hover:border-primary/50 disabled:opacity-20 cursor-pointer transition-all"
                                        >
                                            Next
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>

                {/* Overlays */}
                {activeTxnType && (
                    <SupplierTransactionModal
                        isOpen={true}
                        supplier={supplier}
                        type={activeTxnType}
                        onClose={handleCloseTxnModal}
                        onSuccess={() => fetchLocalData(false)}
                        editingTransaction={editingTxn}
                    />
                )}

                <ConfirmationModal
                    isOpen={confirmDeleteTx.isOpen}
                    onClose={() => setConfirmDeleteTx({ isOpen: false, transaction: null })}
                    onConfirm={confirmDeleteAction}
                    isLoading={isDeletingTx}
                    title="Delete Entry"
                    message="Removed transactions will affect the total balance. Confirm deletion?"
                    confirmText="Delete permanentaly"
                    variant="danger"
                >
                    <div className="mt-6 p-5 rounded-3xl bg-surface-light border border-border-subtle shadow-inner">
                        <label className="flex items-center justify-between cursor-pointer group">
                            <div className="flex flex-col text-left">
                                <span className="text-xs font-black uppercase tracking-widest text-text-main group-hover:text-primary transition-colors">Adjust Balance</span>
                                <span className="text-[10px] font-bold text-text-muted mt-1 leading-relaxed">Reverse this amount on the supplier's debt profile</span>
                            </div>
                            <div className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    className="sr-only peer"
                                    checked={adjustBalanceOnDelete}
                                    onChange={(e) => setAdjustBalanceOnDelete(e.target.checked)}
                                />
                                <div className="w-12 h-6 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-red-500"></div>
                            </div>
                        </label>
                    </div>
                </ConfirmationModal>
                {/* Attachment Viewer Modal */}
                {viewingAttachment && (
                    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-black/90 backdrop-blur-sm cursor-pointer" onClick={() => setViewingAttachment(null)}></div>
                        <div className="relative w-full max-w-4xl bg-surface rounded-[2rem] border border-border-subtle overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in duration-200">
                            <div className="p-4 border-b border-border-subtle flex justify-between items-center bg-surface-light/50">
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted opacity-60">Attachment Viewer</p>
                                    <h3 className="text-xs font-black uppercase tracking-tight truncate max-w-[200px] sm:max-w-xs">{viewingAttachment.name || 'Untitled Attachment'}</h3>
                                </div>
                                <button onClick={() => setViewingAttachment(null)} className="size-8 rounded-full border border-border-subtle flex items-center justify-center text-text-muted hover:text-text-main transition-all">
                                    <X size={16} />
                                </button>
                            </div>
                            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-dark/40">
                                {viewingAttachment.url.toLowerCase().includes('.pdf') || viewingAttachment.type === 'pdf' ? (
                                    <iframe 
                                        src={viewingAttachment.url} 
                                        className="w-full h-[60vh] rounded-xl"
                                        title="Attachment PDF Content"
                                    />
                                ) : (
                                    <img 
                                        src={viewingAttachment.url} 
                                        alt="Attachment" 
                                        className="max-w-full max-h-[60vh] object-contain rounded-xl shadow-2xl transition-transform" 
                                        onDoubleClick={(e) => {
                                            const img = e.currentTarget;
                                            img.style.transform = img.style.transform === 'scale(2)' ? 'scale(1)' : 'scale(2)';
                                        }}
                                    />
                                )}
                            </div>
                            <div className="p-4 border-t border-border-subtle bg-surface-light/30 flex justify-end gap-3">
                                <a 
                                    href={viewingAttachment.url} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="px-6 py-2 rounded-xl bg-primary text-white text-[10px] font-black uppercase tracking-widest hover:opacity-90 transition-all flex items-center gap-2"
                                >
                                    Open Original
                                    <ArrowUpRight size={14} />
                                </a>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
