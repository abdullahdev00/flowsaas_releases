import { useState, useEffect } from 'react';
import { db, storage } from '../firebase';
import { collection, onSnapshot, query, writeBatch, where, getDocs, doc } from 'firebase/firestore';
import { useNotificationStore } from '../store/useNotificationStore';
import { ref, deleteObject } from 'firebase/storage';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';
import { PlusCircle } from 'lucide-react';
import SupplierList from '../components/suppliers/SupplierList';
import SupplierFormModal from '../components/suppliers/SupplierFormModal';
import SupplierLedgerModal from '../components/suppliers/SupplierLedgerModal';
import SupplierTransactionModal from '../components/suppliers/SupplierTransactionModal';
import ConfirmationModal from '../components/ui/ConfirmationModal';

import { useLocalServerStore } from '../store/useLocalServerStore';
import axios from 'axios';

interface Supplier {
    id: string;
    name: string;
    contactPerson?: string;
    phone?: string;
    category?: string;
    currentBalance: number;
    updatedAt: any;
    branchId: string;
    branchIds?: string[];
    businessId?: string;
}

export default function Suppliers() {
    const addNotification = useNotificationStore((state) => state.addNotification);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [loading, setLoading] = useState(true);
    const { activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const { searchQuery } = useSearch();

    // Modal States
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null); // For Ledger
    const [editingSupplier, setEditingSupplier] = useState<Supplier | undefined>(undefined);
    const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; id: string }>({ isOpen: false, id: '' });
    const [isDeleting, setIsDeleting] = useState(false);

    // Transaction Modal State
    const [transactionModal, setTransactionModal] = useState<{
        isOpen: boolean;
        type: 'BILL' | 'PAYMENT';
        supplier: Supplier | null;
    }>({
        isOpen: false,
        type: 'BILL',
        supplier: null
    });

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

    const fetchSqliteSuppliers = async () => {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            const rows = await sqliteService.query('SELECT data FROM suppliers');
            const allData = rows.map(r => JSON.parse(r.data)) as Supplier[];

            // Sort by updatedAt in JS
            allData.sort((a, b) => {
                const dateA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
                const dateB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
                return dateB - dateA;
            });

            // Filter by businessId in JS for consistency and to avoid complex indexes
            const businessFiltered = allData.filter(s => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                return !s.businessId || s.businessId === businessId;
            });

            const filtered = activeBranchId && activeBranchId !== 'all'
                ? businessFiltered.filter((s: any) =>
                    s.branchId === activeBranchId || 
                    s.branchId === 'all' ||
                    (s.branchIds && Array.isArray(s.branchIds) && (s.branchIds.includes(activeBranchId) || s.branchIds.includes('all')))
                )
                : businessFiltered;

            setSuppliers(filtered);
        } catch (err) {
            console.error("Local SQLite suppliers fetch error:", err);
        } finally {
            setLoading(false);
        }
    };

    const fetchLocalSuppliers = async () => {
        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
        if (isTauri && isMongoLocalEnabled) {
            try {
                const { mongoService } = await import('../services/mongoService');
                const allData = await mongoService.find('suppliers', {}).catch(() => []);
                const businessFiltered = allData.filter((s: any) => {
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true;
                    return !s.businessId || s.businessId === businessId;
                });

                const filtered = activeBranchId && activeBranchId !== 'all'
                    ? businessFiltered.filter((s: any) =>
                        s.branchId === activeBranchId || 
                        s.branchId === 'all' ||
                        (s.branchIds && Array.isArray(s.branchIds) && (s.branchIds.includes(activeBranchId) || s.branchIds.includes('all')))
                    )
                    : businessFiltered;

                setSuppliers(filtered);
                setLoading(false);
                return;
            } catch (err) {
                console.error("Native Tauri Mongo suppliers fetch error:", err);
            }
        }

        if (!isMongoLocalEnabled) return;
        try {
            const res = await axios.get(`${localServerUrl}/api/suppliers?branchId=${activeBranchId}${!isFirebaseLegacy && businessId ? `&businessId=${businessId}` : ''}`);
            if (res.data.success && Array.isArray(res.data.data)) {
                setSuppliers(res.data.data.map((s: any) => ({
                    ...s,
                    id: s.id || s._id
                })));
            }
        } catch (err) {
            console.error("Local suppliers fetch error:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleRefresh = () => {
        if (isSqliteLocalEnabled) {
            fetchSqliteSuppliers();
        } else if (isMongoLocalEnabled) {
            fetchLocalSuppliers();
        }
    };

    useEffect(() => {
        if (isSqliteLocalEnabled) {
            fetchSqliteSuppliers();
            const interval = setInterval(fetchSqliteSuppliers, 5000);
            return () => clearInterval(interval);
        }

        if (isMongoLocalEnabled) {
            fetchLocalSuppliers();
            const interval = setInterval(fetchLocalSuppliers, 5000);
            return () => clearInterval(interval);
        }

        const q = query(collection(db, 'suppliers'));
        
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const allData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Supplier[];

            // Sort by updatedAt in JS
            allData.sort((a, b) => {
                const dateA = a.updatedAt?.seconds || 0;
                const dateB = b.updatedAt?.seconds || 0;
                return dateB - dateA;
            });

            // Filter by businessId in JS for consistency and to avoid complex indexes
            const businessFiltered = allData.filter(s => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                // Allow if businessId matches OR if it's missing (legacy data)
                return !s.businessId || s.businessId === businessId;
            });

            const filtered = activeBranchId && activeBranchId !== 'all'
                ? businessFiltered.filter((s: any) =>
                    s.branchId === activeBranchId || 
                    s.branchId === 'all' ||
                    (s.branchIds && Array.isArray(s.branchIds) && (s.branchIds.includes(activeBranchId) || s.branchIds.includes('all')))
                )
                : businessFiltered;

            setSuppliers(filtered);
            setLoading(false);
        }, (error) => {
            console.error("Suppliers snapshot error:", error);
            setLoading(false);
        });
        return () => unsubscribe();
    }, [activeBranchId, isMongoLocalEnabled, localServerUrl, businessId, isFirebaseLegacy, isSqliteLocalEnabled]);

    const handleEditSupplier = (supplier: Supplier) => {
        setEditingSupplier(supplier);
        setIsFormOpen(true);
    };

    const handleDeleteClick = (id: string) => {
        setConfirmDelete({ isOpen: true, id });
        setIsDeleting(false);
    };

    const confirmDeleteSupplier = async () => {
        if (!confirmDelete.id) return;
        setIsDeleting(true);

        if (isSqliteLocalEnabled) {
            const previousSuppliers = [...suppliers];
            setSuppliers(prev => prev.filter(s => s.id !== confirmDelete.id));
            setConfirmDelete({ isOpen: false, id: '' });

            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                // 1. Delete supplier
                await sqliteService.run('DELETE FROM suppliers WHERE id = ?', [confirmDelete.id]);

                // 2. Fetch and delete related transactions from suppliertransactions
                const rows = await sqliteService.query('SELECT id, data FROM suppliertransactions');
                const txsToDelete = rows.filter(r => {
                    try {
                        return JSON.parse(r.data).supplierId === confirmDelete.id;
                    } catch {
                        return false;
                    }
                });

                for (const tx of txsToDelete) {
                    await sqliteService.run('DELETE FROM suppliertransactions WHERE id = ?', [tx.id]);
                }

                // 3. Firestore sync if online and enabled
                if (isSqliteCloudSyncEnabled && isOnline) {
                    const { doc, writeBatch, collection, query, where, getDocs } = await import('firebase/firestore');
                    const batch = writeBatch(db);

                    batch.delete(doc(db, 'suppliers', confirmDelete.id));

                    let txQuery = query(collection(db, 'supplier_transactions'), where('supplierId', '==', confirmDelete.id));
                    if (!isFirebaseLegacy && businessId) {
                        txQuery = query(collection(db, 'supplier_transactions'), where('supplierId', '==', confirmDelete.id), where('businessId', '==', businessId));
                    }
                    const txDocs = await getDocs(txQuery);

                    const storagePromises: Promise<any>[] = [];
                    txDocs.forEach((docSnap: any) => {
                        const data = docSnap.data();
                        if (data.attachmentUrl) {
                            const deleteFn = async () => {
                                try {
                                    const attachmentRef = ref(storage, data.attachmentUrl);
                                    await deleteObject(attachmentRef);
                                } catch (e) {
                                    try {
                                        const path = decodeURIComponent(data.attachmentUrl).split('/o/')[1]?.split('?')[0];
                                        if (path) await deleteObject(ref(storage, path));
                                    } catch (e2) {}
                                }
                            };
                            storagePromises.push(deleteFn());
                        }
                        batch.delete(docSnap.ref);
                    });

                    if (storagePromises.length > 0) {
                        await Promise.all(storagePromises);
                    }

                    await batch.commit();
                }
            } catch (err) {
                console.error("Local delete error:", err);
                setSuppliers(previousSuppliers); // Rollback
                alert("Failed to delete from SQLite database. Rolling back...");
            } finally {
                setIsDeleting(false);
            }
            return;
        }

        if (isMongoLocalEnabled) {
            const previousSuppliers = [...suppliers];
            setSuppliers(prev => prev.filter(s => s.id !== confirmDelete.id));
            setConfirmDelete({ isOpen: false, id: '' });

            try {
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.deleteOne('suppliers', { id: confirmDelete.id });
                    const txs = await mongoService.find('suppliertransactions', { supplierId: confirmDelete.id }).catch(() => []);
                    for (const tx of txs) {
                        await mongoService.deleteOne('suppliertransactions', { id: tx.id || tx._id }).catch(() => {});
                    }
                } else {
                    const res = await axios.delete(`${localServerUrl}/api/suppliers/${confirmDelete.id}`);
                    if (res.status !== 200) throw new Error("Local delete failed");
                }
            } catch (err) {
                console.error("Local delete error:", err);
                setSuppliers(previousSuppliers); // Rollback
                alert("Failed to delete from local server. Rolling back...");
            } finally {
                setIsDeleting(false);
            }
            return;
        }

        try {
            const batch = writeBatch(db);
            const supplierId = confirmDelete.id;

            // 1. Delete Supplier Doc
            const supplierRef = doc(db, 'suppliers', supplierId);
            batch.delete(supplierRef);

            // 2. Find and Delete All Related Transactions
            let txQuery = query(collection(db, 'supplier_transactions'), where('supplierId', '==', supplierId));
            if (!isFirebaseLegacy && businessId) {
                txQuery = query(collection(db, 'supplier_transactions'), where('supplierId', '==', supplierId), where('businessId', '==', businessId));
            }
            const txDocs = await getDocs(txQuery);

            const storagePromises: Promise<any>[] = [];
            txDocs.forEach((docSnap: any) => {
                const data = docSnap.data();
                if (data.attachmentUrl) {
                    const deleteFn = async () => {
                        try {
                            const attachmentRef = ref(storage, data.attachmentUrl);
                            await deleteObject(attachmentRef);
                        } catch (e) {
                            try {
                                const path = decodeURIComponent(data.attachmentUrl).split('/o/')[1]?.split('?')[0];
                                if (path) await deleteObject(ref(storage, path));
                            } catch (e2) {}
                        }
                    };
                    storagePromises.push(deleteFn());
                }
                batch.delete(docSnap.ref);
            });

            if (storagePromises.length > 0) {
                await Promise.all(storagePromises);
            }

            await batch.commit();
            setConfirmDelete({ isOpen: false, id: '' });
        } catch (error) {
            addNotification({ title: 'Deletion Failed', message: 'Failed to delete supplier and their transaction history.', type: 'error' });
        } finally {
            setIsDeleting(false);
        }
    };

    const handleFormClose = () => {
        setIsFormOpen(false);
        setEditingSupplier(undefined);
    };

    const handleAddTransaction = (supplier: Supplier, type: 'BILL' | 'PAYMENT') => {
        setTransactionModal({
            isOpen: true,
            type,
            supplier
        });
    };

    return (
        <div className="flex flex-col gap-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-xl md:text-3xl font-black text-text-main tracking-tighter uppercase leading-none">
                        Supplier Ledger
                    </h1>
                    <p className="text-text-muted text-xs md:text-sm italic font-black uppercase tracking-widest opacity-40 mt-1">
                        Vendor Relationships & Accounts
                    </p>
                </div>
                <button
                    onClick={() => setIsFormOpen(true)}
                    className="w-full md:w-auto px-6 py-3 bg-primary text-black rounded-full font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20 flex items-center justify-center gap-2 cursor-pointer text-xs md:text-sm"
                >
                    <PlusCircle size={18} />
                    Add New Supplier
                </button>
            </div>

            {/* Main Content */}
            <SupplierList
                suppliers={suppliers}
                loading={loading}
                searchQuery={searchQuery}
                onCardClick={setSelectedSupplier}
                onEdit={handleEditSupplier}
                onDelete={handleDeleteClick}
                onAddTransaction={handleAddTransaction}
            />

            {/* Create/Edit Modal */}
            {isFormOpen && (
                <SupplierFormModal
                    onClose={handleFormClose}
                    onSuccess={handleRefresh}
                    editingSupplier={editingSupplier}
                />
            )}

            {/* Ledger Modal (The Khata Book) */}
            {selectedSupplier && (
                <SupplierLedgerModal
                    supplier={selectedSupplier}
                    onClose={() => setSelectedSupplier(null)}
                    onRefresh={handleRefresh}
                />
            )}

            {/* Quick Transaction Modal */}
            {transactionModal.isOpen && transactionModal.supplier && (
                <SupplierTransactionModal
                    isOpen={transactionModal.isOpen}
                    onClose={() => setTransactionModal((prev: any) => ({ ...prev, isOpen: false }))}
                    onSuccess={handleRefresh}
                    type={transactionModal.type}
                    supplier={transactionModal.supplier}
                />
            )}

            {/* Delete Confirmation */}
            <ConfirmationModal
                isOpen={confirmDelete.isOpen}
                onClose={() => setConfirmDelete({ isOpen: false, id: '' })}
                onConfirm={confirmDeleteSupplier}
                isLoading={isDeleting}
                title="Delete"
                message="Are you sure? This will delete the supplier and ALL their transaction history permanently."
                confirmText="Delete"
                variant="danger"
            />
        </div>
    );
}
