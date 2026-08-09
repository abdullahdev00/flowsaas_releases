import { useState, useEffect } from 'react';
import { db, storage } from '../../firebase';
import { collection, runTransaction, doc, Timestamp } from 'firebase/firestore';
import { ref, deleteObject } from 'firebase/storage';
import { X, Calendar, Clock, Paperclip, FileText, Camera, Upload, Trash, ArrowDownLeft, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { uploadToFirebase } from '../../utils/firebaseStorage';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import { usePlan } from '../../context/PlanContext';

interface Supplier {
    id: string;
    name: string;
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

interface SupplierTransactionModalProps {
    isOpen: boolean;
    supplier: Supplier;
    type: 'BILL' | 'PAYMENT' | 'PAID' | 'PARTIAL';
    onClose: () => void;
    onSuccess?: () => void;
    editingTransaction?: Transaction | null;
}

export default function SupplierTransactionModal({ 
    supplier, 
    type, 
    onClose, 
    onSuccess,
    editingTransaction 
}: SupplierTransactionModalProps) {
    const { businessId, isFirebaseLegacy } = useAuth();
    const { plan } = usePlan();
    const [amount, setAmount] = useState(editingTransaction?.amount.toString() || '');
    const [description, setDescription] = useState(editingTransaction?.description || '');
    const [txnDate, setTxnDate] = useState(
        editingTransaction ? 
        editingTransaction.date.toDate().toISOString().split('T')[0] : 
        new Date().toISOString().split('T')[0]
    );
    const [txnTime, setTxnTime] = useState(
        editingTransaction ? 
        editingTransaction.date.toDate().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 
        new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    );
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isUploading, setIsUploading] = useState(false);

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

    // Check if firebase storage is configured (has a valid bucket name)
    const isStorageEnabled = !!storage.app.options.storageBucket && 
                            storage.app.options.storageBucket !== '' && 
                            !storage.app.options.storageBucket.includes('techdine-app') &&
                            !!plan?.features?.cloudBackupStorage;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!amount || isSubmitting) return;
        setIsSubmitting(true);

        const val = Number(amount);
        const fullDate = new Date(`${txnDate}T${txnTime}`);
        if(isNaN(fullDate.getTime())) {
            alert("Invalid date or time selected.");
            setIsSubmitting(false);
            return;
        }
        const timestamp = Timestamp.fromDate(fullDate);

        try {
            let attachmentUrl = editingTransaction?.attachmentUrl || '';
            let attachmentType: 'image' | 'pdf' | undefined = editingTransaction?.attachmentType;
            let fileName = editingTransaction?.fileName || '';

            if (selectedFile) {
                setIsUploading(true);
                attachmentUrl = await uploadToFirebase(selectedFile, 'supplier_invoices');
                attachmentType = selectedFile.type.includes('pdf') ? 'pdf' : 'image';
                fileName = selectedFile.name;
                setIsUploading(false);
            }

            if (isSqliteLocalEnabled) {
                try {
                    const txId = editingTransaction?.id || `tx_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const txData: any = {
                        id: txId,
                        supplierId: supplier.id,
                        type,
                        amount: val,
                        description: description || (type === 'BILL' ? 'New Bill' : type === 'PAYMENT' ? 'Payment' : 'Entry'),
                        date: fullDate.toISOString(),
                        attachmentUrl: attachmentUrl || '',
                        fileName: fileName || '',
                        attachmentType,
                        updatedAt: new Date().toISOString()
                    };

                    if (!isFirebaseLegacy && businessId) {
                        txData.businessId = businessId;
                    }

                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    await sqliteService.transaction(async (dbInstance) => {
                        const res = await dbInstance.query('SELECT data FROM suppliers WHERE id = ?', [supplier.id]);
                        const rows = res.values || [];
                        if (rows.length === 0) throw new Error("Supplier not found in local SQLite database");
                        
                        const supplierDoc = JSON.parse(rows[0].data);
                        const currentBal = supplierDoc.currentBalance || 0;
                        let newBalance = currentBal;

                        if (editingTransaction) {
                            // Reverse Old Effect
                            if (editingTransaction.type === 'BILL' || editingTransaction.type === 'PARTIAL') newBalance -= editingTransaction.amount;
                            else if (editingTransaction.type === 'PAYMENT') newBalance += editingTransaction.amount;

                            // Apply New Effect
                            if (type === 'BILL' || type === 'PARTIAL') newBalance += val;
                            else if (type === 'PAYMENT') newBalance -= val;
                        } else {
                            if (type === 'BILL' || type === 'PARTIAL') newBalance += val;
                            else if (type === 'PAYMENT') newBalance -= val;
                        }

                        supplierDoc.currentBalance = newBalance;
                        supplierDoc.updatedAt = new Date().toISOString();

                        let syncStatus = 'pending';
                        if (isSqliteCloudSyncEnabled && isOnline) {
                            try {
                                const { doc, runTransaction, Timestamp, collection } = await import('firebase/firestore');
                                const fbTxData = {
                                    supplierId: supplier.id,
                                    type,
                                    amount: val,
                                    description: txData.description,
                                    date: Timestamp.fromDate(fullDate),
                                    attachmentUrl: attachmentUrl || '',
                                    fileName: fileName || '',
                                    attachmentType: attachmentType || null,
                                    businessId: txData.businessId || null
                                } as any;
                                Object.keys(fbTxData).forEach(key => fbTxData[key] === null && delete fbTxData[key]);

                                await runTransaction(db, async (fbTx) => {
                                    const supRef = doc(db, 'suppliers', supplier.id);
                                    fbTx.update(supRef, {
                                        currentBalance: newBalance,
                                        updatedAt: Timestamp.now()
                                    });
                                    if (editingTransaction) {
                                        fbTx.update(doc(db, 'supplier_transactions', editingTransaction.id), fbTxData);
                                    } else {
                                        fbTx.set(doc(collection(db, 'supplier_transactions'), txId), {
                                            ...fbTxData,
                                            createdAt: Timestamp.now()
                                        });
                                    }
                                });
                                syncStatus = 'synced';
                            } catch (fbErr) {
                                console.error('[SupplierTransaction SQLite Sync] Firestore transaction failed:', fbErr);
                            }
                        }

                        // Save updated supplier
                        await dbInstance.run(
                            'INSERT INTO suppliers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [supplier.id, JSON.stringify(supplierDoc), new Date().toISOString(), syncStatus]
                        );

                        // Save transaction
                        await dbInstance.run(
                            'INSERT INTO suppliertransactions (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [txId, JSON.stringify(txData), new Date().toISOString(), syncStatus]
                        );
                    });

                    // 🗑️ Cleanup Old Attachment if replaced during Edit
                    if (selectedFile && editingTransaction?.attachmentUrl) {
                        try {
                            const oldRef = ref(storage, editingTransaction.attachmentUrl);
                            await deleteObject(oldRef);
                        } catch (e) {
                            try {
                                const path = decodeURIComponent(editingTransaction.attachmentUrl).split('/o/')[1]?.split('?')[0];
                                if (path) await deleteObject(ref(storage, path));
                            } catch (e2) {}
                        }
                    }

                    if (onSuccess) onSuccess();
                    onClose();
                } catch (err: any) {
                    console.error("SQLite transaction write error:", err);
                    alert(`Failed to save transaction: ${err.message || err}`);
                } finally {
                    setIsSubmitting(false);
                    setIsUploading(false);
                }
                return;
            }

            if (isMongoLocalEnabled) {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        const txId = editingTransaction?.id || `tx_${Date.now()}`;
                        const txData: any = {
                            id: txId,
                            supplierId: supplier.id,
                            type,
                            amount: val,
                            description: description || (type === 'BILL' ? 'New Bill' : type === 'PAYMENT' ? 'Payment' : 'Entry'),
                            date: fullDate.toISOString(),
                            attachmentUrl: attachmentUrl || '',
                            fileName: fileName || '',
                            attachmentType,
                            updatedAt: new Date().toISOString()
                        };

                        if (!isFirebaseLegacy && businessId) {
                            txData.businessId = businessId;
                        }

                        await mongoService.updateOne('suppliertransactions', { id: txId }, txData, true);

                        // Update Supplier Balance in native Mongo
                        const supRows = await mongoService.find('suppliers', { id: supplier.id }).catch(() => []);
                        if (supRows.length > 0) {
                            const supDoc = supRows[0];
                            let currentBal = supDoc.currentBalance || 0;
                            let newBalance = currentBal;
                            if (editingTransaction) {
                                if (editingTransaction.type === 'BILL' || editingTransaction.type === 'PARTIAL') newBalance -= editingTransaction.amount;
                                else if (editingTransaction.type === 'PAYMENT') newBalance += editingTransaction.amount;

                                if (type === 'BILL' || type === 'PARTIAL') newBalance += val;
                                else if (type === 'PAYMENT') newBalance -= val;
                            } else {
                                if (type === 'BILL' || type === 'PARTIAL') newBalance += val;
                                else if (type === 'PAYMENT') newBalance -= val;
                            }
                            await mongoService.updateOne('suppliers', { id: supplier.id }, {
                                ...supDoc,
                                currentBalance: newBalance,
                                updatedAt: new Date().toISOString()
                            }, true);
                        }
                    } else {
                        const txData: any = {
                            id: editingTransaction?.id || `tx_${Date.now()}`,
                            supplierId: supplier.id,
                            type,
                            amount: val,
                            description: description || (type === 'BILL' ? 'New Bill' : type === 'PAYMENT' ? 'Payment' : 'Entry'),
                            date: fullDate,
                            attachmentUrl: attachmentUrl || '',
                            fileName: fileName || '',
                            attachmentType,
                            lastUpdated: new Date()
                        };

                        if (!isFirebaseLegacy && businessId) {
                            txData.businessId = businessId;
                        }

                        const res = await axios.post(`${localServerUrl}/api/supplier_transactions`, txData);
                        if (!res.data.success) throw new Error(res.data.error || "Failed to save to local server");
                    }

                    // 🗑️ Cleanup Old Attachment if replaced during Edit
                    if (selectedFile && editingTransaction?.attachmentUrl) {
                        try {
                            const oldRef = ref(storage, editingTransaction.attachmentUrl);
                            await deleteObject(oldRef);
                        } catch (e) {
                            try {
                                const path = decodeURIComponent(editingTransaction.attachmentUrl).split('/o/')[1]?.split('?')[0];
                                if (path) await deleteObject(ref(storage, path));
                            } catch (e2) {}
                        }
                    }

                    if (onSuccess) onSuccess();
                    onClose();
                } catch (err: any) {
                    console.error("Local transaction write error:", err);
                    alert(`Failed to save transaction to local server: ${err.response?.data?.error || err.message || err}`);
                } finally {
                    setIsSubmitting(false);
                    setIsUploading(false);
                }
                return;
            } else {
                await runTransaction(db, async (transaction) => {
                    const supplierRef = doc(db, 'suppliers', supplier.id);
                    const supplierDoc = await transaction.get(supplierRef);
                    if (!supplierDoc.exists()) throw new Error("Supplier not found");

                    const currentBal = supplierDoc.data().currentBalance || 0;
                    let newBalance = currentBal;

                    if (editingTransaction) {
                        // Reverse Old Effect
                        if (editingTransaction.type === 'BILL' || editingTransaction.type === 'PARTIAL') newBalance -= editingTransaction.amount;
                        else if (editingTransaction.type === 'PAYMENT') newBalance += editingTransaction.amount;

                        // Apply New Effect
                        if (type === 'BILL' || type === 'PARTIAL') newBalance += val;
                        else if (type === 'PAYMENT') newBalance -= val;

                        const txRef = doc(db, 'supplier_transactions', editingTransaction.id);
                        const updateData: any = {
                            type,
                            amount: val,
                            description,
                            date: timestamp,
                            attachmentUrl,
                            fileName
                        };
                        if (attachmentType) updateData.attachmentType = attachmentType;
                        if (!isFirebaseLegacy && businessId) {
                            updateData.businessId = businessId;
                        }
                        transaction.update(txRef, updateData);
                    } else {
                        // Create Mode
                        if (type === 'BILL' || type === 'PARTIAL') newBalance += val;
                        else if (type === 'PAYMENT') newBalance -= val;

                        const newTxRef = doc(collection(db, 'supplier_transactions'));
                        const txData: any = {
                            supplierId: supplier.id,
                            type,
                            amount: val,
                            description: description || (type === 'BILL' ? 'New Bill' : type === 'PAYMENT' ? 'Payment' : 'Entry'),
                            date: timestamp,
                            attachmentUrl: attachmentUrl || '',
                            fileName: fileName || '',
                            createdAt: Timestamp.now(),
                            attachmentType
                        };

                        if (!isFirebaseLegacy && businessId) {
                            txData.businessId = businessId;
                        }

                        // Robust Clean: Remove all undefined fields
                        Object.keys(txData).forEach(key => txData[key] === undefined && delete txData[key]);

                        transaction.set(newTxRef, txData);
                    }

                    transaction.update(supplierRef, {
                        currentBalance: newBalance,
                        updatedAt: Timestamp.now()
                    });
                });
            }

            // 🗑️ Cleanup Old Attachment if replaced during Edit
            if (selectedFile && editingTransaction?.attachmentUrl) {
                try {
                    const oldRef = ref(storage, editingTransaction.attachmentUrl);
                    await deleteObject(oldRef);
                } catch (e) {
                    // Manual extraction fallback
                    try {
                        const path = decodeURIComponent(editingTransaction.attachmentUrl).split('/o/')[1]?.split('?')[0];
                        if (path) await deleteObject(ref(storage, path));
                    } catch (e2) {
                        console.warn("Could not clean up old attachment:", e2);
                    }
                }
            }
            if (onSuccess) onSuccess();
            onClose();
        } catch (error) {
            console.error("Failed to save transaction:", error);
            alert("Error: " + (error as Error).message);
        } finally {
            setIsSubmitting(false);
            setIsUploading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/70 backdrop-blur-md" onClick={onClose}></div>
            
            <div className="relative w-full max-w-sm bg-surface border border-border-subtle rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className={`px-5 py-4 flex items-center justify-between border-b border-border-subtle ${
                    type === 'BILL' || type === 'PARTIAL' ? 'bg-red-500/5' : 
                    type === 'PAYMENT' ? 'bg-green-500/5' : 'bg-primary/5'
                }`}>
                    <div className="flex items-center gap-2.5">
                        <div className={`size-7 rounded-lg flex items-center justify-center border shadow-sm ${
                            type === 'BILL' || type === 'PARTIAL' ? 'bg-red-500/10 border-red-500/20 text-red-500' :
                            type === 'PAYMENT' ? 'bg-green-500/10 border-green-500/20 text-green-500' :
                            'bg-primary/10 border-primary/20 text-primary'
                        }`}>
                            {type === 'BILL' ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                        </div>
                        <div>
                            <h3 className="font-black uppercase tracking-tight text-xs text-text-main">
                                {editingTransaction ? 'Edit Entry' : `New ${type}`}
                            </h3>
                            <p className="text-[8px] font-black text-text-muted uppercase tracking-[0.15em] opacity-50 truncate max-w-[150px]">
                                {supplier.name}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-7 rounded-full border border-border-subtle flex items-center justify-center text-text-muted hover:bg-surface-light hover:text-text-main transition-all">
                        <X size={14} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
                    {/* Amount Input - Premium & Large for focus */}
                    <div className="space-y-1">
                        <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 opacity-60">Amount Details</label>
                        <div className="relative group">
                            <input
                                autoFocus
                                type="number"
                                required
                                min="1"
                                placeholder="0"
                                className="w-full bg-surface-light border border-border-subtle rounded-[1.25rem] pl-6 pr-4 py-3.5 text-xl font-black focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/5 transition-all text-text-main shadow-sm"
                                value={amount}
                                onChange={e => setAmount(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Compact Grid for Date/Time */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 opacity-60">Txn Date</label>
                            <div className="relative">
                                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 opacity-30 text-text-muted" />
                                <input
                                    type="date"
                                    required
                                    className="w-full h-10 bg-surface-light border border-border-subtle rounded-xl pl-9 pr-2 py-2 text-[11px] font-black focus:outline-none focus:border-primary transition-all text-text-main"
                                    value={txnDate}
                                    onChange={e => setTxnDate(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 opacity-60">Txn Time</label>
                            <div className="relative">
                                <Clock className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 opacity-30 text-text-muted" />
                                <input
                                    type="time"
                                    required
                                    className="w-full h-10 bg-surface-light border border-border-subtle rounded-xl pl-9 pr-2 py-2 text-[11px] font-black focus:outline-none focus:border-primary transition-all text-text-main uppercase"
                                    value={txnTime}
                                    onChange={e => setTxnTime(e.target.value)}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Premium Attachment Section */}
                    <div className="space-y-1">
                        <div className="flex justify-between items-center px-1">
                            <label className="text-[9px] font-black text-text-muted uppercase tracking-widest opacity-60">Attachment / Invoice</label>
                            {!isStorageEnabled && <span className="text-[7px] font-black bg-red-500/10 text-red-500 px-1.5 py-0.5 rounded-md uppercase">Storage Locked</span>}
                        </div>
                        
                        <div className="relative">
                            {!selectedFile ? (
                                <div className="flex gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => isStorageEnabled && (document.getElementById('file-picker') as any)?.click()}
                                        className={`flex-1 flex items-center justify-center gap-2 py-3 border border-border-subtle border-dashed rounded-xl transition-all cursor-pointer ${!isStorageEnabled ? 'opacity-30 grayscale cursor-not-allowed' : 'hover:border-primary hover:bg-primary/5 active:scale-95 group'}`}
                                    >
                                        <Upload size={12} className="text-text-muted group-hover:text-primary transition-colors" />
                                        <span className="text-[8px] font-black uppercase tracking-widest text-text-muted group-hover:text-primary transition-colors">Pick File</span>
                                        <input 
                                            id="file-picker" 
                                            type="file" 
                                            accept="image/*,application/pdf" 
                                            className="hidden" 
                                            onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => isStorageEnabled && (document.getElementById('camera-picker') as any)?.click()}
                                        className={`flex-1 flex items-center justify-center gap-2 py-3 border border-border-subtle border-dashed rounded-xl transition-all cursor-pointer ${!isStorageEnabled ? 'opacity-30 grayscale cursor-not-allowed' : 'hover:border-primary hover:bg-primary/5 active:scale-95 group'}`}
                                    >
                                        <Camera size={12} className="text-text-muted group-hover:text-primary transition-colors" />
                                        <span className="text-[8px] font-black uppercase tracking-widest text-text-muted group-hover:text-primary transition-colors">Capture</span>
                                        <input 
                                            id="camera-picker" 
                                            type="file" 
                                            accept="image/*" 
                                            capture="environment" 
                                            className="hidden" 
                                            onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                                        />
                                    </button>
                                </div>
                            ) : (
                                <div className="flex items-center justify-between p-2.5 rounded-xl bg-primary/5 border border-primary/20 animate-in slide-in-from-top-2 duration-300">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
                                            {selectedFile.type.includes('pdf') ? <FileText size={14} /> : <Paperclip size={14} />}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-[9px] font-black text-text-main truncate uppercase tracking-tighter">{selectedFile.name}</p>
                                            <p className="text-[7px] font-bold text-text-muted uppercase">Ready to upload</p>
                                        </div>
                                    </div>
                                    <button 
                                        type="button" 
                                        onClick={() => setSelectedFile(null)}
                                        className="size-7 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center hover:bg-red-500 hover:text-white transition-all shadow-sm"
                                    >
                                        <Trash size={12} />
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="space-y-1">
                        <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1 opacity-60">Note / Reference</label>
                        <textarea
                            placeholder="Optional details..."
                            rows={2}
                            className="w-full bg-surface-light border border-border-subtle rounded-xl px-4 py-3 text-[11px] font-bold focus:outline-none focus:border-primary transition-all resize-none shadow-sm"
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={isSubmitting || isUploading}
                        className={`w-full py-3.5 rounded-[1.25rem] font-black uppercase tracking-widest text-xs text-white shadow-xl transition-all active:scale-[0.98] disabled:opacity-50 relative overflow-hidden group ${
                            type === 'BILL' || type === 'PARTIAL' ? 'bg-red-500 shadow-red-500/20' : 
                            type === 'PAYMENT' ? 'bg-green-500 shadow-green-500/20' : 
                            'bg-primary shadow-primary/20 text-black'
                        }`}
                    >
                        {isUploading || isSubmitting ? (
                            <div className="flex items-center justify-center gap-2">
                                <div className="size-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                <span className="opacity-80">{isUploading ? 'Uploading...' : 'Processing...'}</span>
                            </div>
                        ) : (
                            <div className="flex items-center justify-center gap-2">
                                <CheckCircle2 size={14} className="opacity-40" />
                                <span>{editingTransaction ? 'Update Entry' : `Record ${type}`}</span>
                            </div>
                        )}
                        <div className="absolute inset-0 bg-white/10 translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                    </button>
                </form>
            </div>
        </div>
    );
}
