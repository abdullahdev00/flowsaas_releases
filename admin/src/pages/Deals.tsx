import { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import {
    deleteDoc,
    doc,
    updateDoc
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { usePlan } from '../context/PlanContext';
import { useConfig } from '../context/ConfigContext';
import { getPageOverrides } from '../config/sidebarConfig';
import { Plus, Tag } from 'lucide-react';

import DealCard from '../components/deals/DealCard';
import DealModal from '../components/deals/DealModal';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { useMenuStore } from '../store/useMenuStore';
import { useAuth } from '../context/AuthContext';
import { useLocalServerStore } from '../store/useLocalServerStore';

interface DealItem {
    id: string;
    title: string;
    description: string;
    price: number;
    originalPrice: number;
    imageUrl: string;
    isActive: boolean;
    items: {
        productId?: string;
        productTitle?: string;
        quantity: number;
        price: number;
        costPrice?: number;
        isFree?: boolean;
        selectionType?: 'fixed' | 'category';
        categoryId?: string;
        categoryName?: string;
        isFlavorDynamic?: boolean;
        variantLabel?: string;
        variantId?: string;
        flavorLabel?: string;
        flavorId?: string;
    }[];
    createdAt?: any;
    updatedAt?: any;
    businessId?: string | null;
}

export default function Deals() {
    const { plan } = usePlan();
    const { features } = useConfig();
    const pageOverrides = getPageOverrides(plan?.businessType, features?.scanCentricMode);
    const { searchQuery } = useSearch();
    const {
        deals,
        loading: storeLoading,
        sync: syncMenu,
        unsync: unsyncMenu
    } = useMenuStore();

    const { activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();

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
    const loading = storeLoading;
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingDeal, setEditingDeal] = useState<DealItem | null>(null);

    // Confirmation Modal States
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        type: 'delete' | 'toggle';
        dealId: string;
        currentStatus?: boolean;
        title: string;
        message: string;
        btnText: string;
        variant: 'danger' | 'primary';
    }>({
        isOpen: false,
        type: 'delete',
        dealId: '',
        title: '',
        message: '',
        btnText: '',
        variant: 'danger'
    });
    const [isActionLoading, setIsActionLoading] = useState(false);

    useEffect(() => {
        syncMenu('deals-page', activeBranchId, businessId, isFirebaseLegacy);
        return () => unsyncMenu('deals-page');
    }, [syncMenu, unsyncMenu, activeBranchId, businessId, isFirebaseLegacy]);

    const filteredDeals = useMemo(() => {
        return deals.filter((deal: DealItem) => {
            const title = deal.title || '';
            const description = deal.description || '';
            const matchesSearch = title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                description.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesSearch;
        });
    }, [deals, searchQuery]);

    const handleDelete = (id: string) => {
        setConfirmModal({
            isOpen: true,
            type: 'delete',
            dealId: id,
            title: "Delete Deal",
            message: "Are you sure you want to remove this deal? This action cannot be undone.",
            btnText: "Delete Now",
            variant: 'danger'
        });
    };

    const handleToggleActive = (id: string, currentStatus: boolean) => {
        setConfirmModal({
            isOpen: true,
            type: 'toggle',
            dealId: id,
            currentStatus: currentStatus,
            title: currentStatus ? "Deactivate Deal" : "Activate Deal",
            message: currentStatus
                ? "This deal will be hidden from customers. Proceed?"
                : "This deal will be visible to customers. Proceed?",
            btnText: currentStatus ? "Deactivate" : "Activate",
            variant: 'primary'
        });
    };

    const processConfirm = async () => {
        setIsActionLoading(true);
        try {
            const dealId = confirmModal.dealId;
            let success = false;

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    if (confirmModal.type === 'delete') {
                        if (isSqliteCloudSyncEnabled && isOnline) {
                            try {
                                await deleteDoc(doc(db, 'deals', dealId));
                            } catch (fbErr) {
                                console.error('[Deals SQLite Delete Sync] Firestore delete failed:', fbErr);
                            }
                        }

                        await sqliteService.run('DELETE FROM deals WHERE id = ?', [dealId]);
                        
                        // Optimistic UI Update
                        useMenuStore.setState(state => ({
                            deals: state.deals.filter(d => d.id !== dealId)
                        }));
                    } else {
                        // Toggle active status
                        const rows = await sqliteService.query('SELECT data FROM deals WHERE id = ?', [dealId]);
                        if (rows.length > 0) {
                            const dealData = JSON.parse(rows[0].data);
                            dealData.isActive = !confirmModal.currentStatus;
                            dealData.updatedAt = new Date().toISOString();

                            let syncStatus = 'pending';
                            if (isSqliteCloudSyncEnabled && isOnline) {
                                try {
                                    await updateDoc(doc(db, 'deals', dealId), {
                                        isActive: !confirmModal.currentStatus,
                                        businessId: isFirebaseLegacy ? null : businessId,
                                        firebaseLegacy: isFirebaseLegacy,
                                    });
                                    syncStatus = 'synced';
                                } catch (fbErr) {
                                    console.error('[Deals SQLite Toggle Sync] Firestore update failed:', fbErr);
                                }
                            }

                            await sqliteService.run(
                                'INSERT INTO deals (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [dealId, JSON.stringify(dealData), new Date().toISOString(), syncStatus]
                            );

                            // Optimistic UI Update
                            useMenuStore.setState(state => ({
                                deals: state.deals.map(d => d.id === dealId ? { ...d, isActive: !confirmModal.currentStatus } : d)
                            }));
                        }
                    }

                    // Force immediate sync
                    syncMenu('deals-page', activeBranchId, businessId, isFirebaseLegacy, true);
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    return;
                } catch (err: any) {
                    console.error("Local SQLite action failed:", err);
                    alert(`Failed to perform local action: ${err.message}`);
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    return;
                }
            }

            if (isMongoLocalEnabled) {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        if (confirmModal.type === 'delete') {
                            await mongoService.deleteOne('deals', { id: dealId });
                            useMenuStore.setState(state => ({
                                deals: state.deals.filter(d => d.id !== dealId)
                            }));
                        } else {
                            const dealList = await mongoService.find('deals', { id: dealId }).catch(() => []);
                            const currentDealObj = dealList.length > 0 ? dealList[0] : null;
                            if (currentDealObj) {
                                const updatedObj = {
                                    ...currentDealObj,
                                    isActive: !confirmModal.currentStatus,
                                    businessId: isFirebaseLegacy ? null : businessId,
                                    firebaseLegacy: isFirebaseLegacy,
                                    updatedAt: new Date().toISOString()
                                };
                                await mongoService.updateOne('deals', { id: dealId }, updatedObj, true);
                            }
                            useMenuStore.setState(state => ({
                                deals: state.deals.map(d => 
                                    d.id === dealId ? { ...d, isActive: !confirmModal.currentStatus } : d
                                )
                            }));
                        }
                        success = true;
                        syncMenu('deals-page', activeBranchId, businessId, isFirebaseLegacy, true);
                    } else {
                        const activeIp = mongoIp || '127.0.0.1';
                        const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                        const method = confirmModal.type === 'delete' ? 'DELETE' : 'PUT';
                        const url = `http://${targetIp}:3001/api/deals/${dealId}`;
                        
                        const body = confirmModal.type === 'toggle' 
                            ? JSON.stringify({ 
                                isActive: !confirmModal.currentStatus,
                                businessId: isFirebaseLegacy ? null : businessId,
                                firebaseLegacy: isFirebaseLegacy,
                                updatedAt: new Date().toISOString()
                            })
                            : undefined;

                        const controller = new AbortController();
                        const timeoutId = setTimeout(() => controller.abort(), 3000);

                        const response = await fetch(url, {
                            method,
                            headers: { 'Content-Type': 'application/json' },
                            body,
                            signal: controller.signal
                        });
                        clearTimeout(timeoutId);

                        if (response.ok) {
                            if (confirmModal.type === 'delete') {
                                useMenuStore.setState(state => ({
                                    deals: state.deals.filter(d => d.id !== dealId)
                                }));
                            } else {
                                useMenuStore.setState(state => ({
                                    deals: state.deals.map(d => 
                                        d.id === dealId ? { ...d, isActive: !confirmModal.currentStatus } : d
                                    )
                                }));
                            }
                            success = true;
                            syncMenu('deals-page', activeBranchId, businessId, isFirebaseLegacy, true);
                        }
                    }
                } catch (e: any) {
                    console.error("Local deal action failed:", e);
                    alert(`Failed to perform local action: ${e.message || 'Local server offline'}`);
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    return;
                }

                if (!success) {
                    alert("Local server returned failure.");
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    return;
                }
            }

            if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                if (confirmModal.type === 'delete') {
                    await deleteDoc(doc(db, 'deals', dealId));
                } else {
                    await updateDoc(doc(db, 'deals', dealId), {
                        isActive: !confirmModal.currentStatus,
                        businessId: isFirebaseLegacy ? null : businessId,
                        firebaseLegacy: isFirebaseLegacy,
                    });
                }
            }

            setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
            console.error("Action error:", err);
            alert("Failed to perform action.");
        } finally {
            setIsActionLoading(false);
        }
    };

    const handleEdit = (deal: DealItem) => {
        setEditingDeal(deal);
        setIsModalOpen(true);
    };

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-2">
                <div>
                    <h1 className="text-3xl md:text-4xl font-bold text-text-main mb-2 tracking-tight">{pageOverrides.deals.title}</h1>
                    <p className="text-text-muted">{pageOverrides.deals.description}</p>
                </div>
                <button
                    onClick={() => {
                        setEditingDeal(null);
                        setIsModalOpen(true);
                    }}
                    className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg shadow-primary/20 hover:scale-105 transition-all cursor-pointer"
                >
                    <Plus className="mr-2" size={18} strokeWidth={3} />
                    {pageOverrides.deals.buttonText || 'Create New Deal'}
                </button>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                    {[...Array(4)].map((_, i) => (
                        <div key={i} className="bg-surface h-80 rounded-2xl border border-border-subtle animate-pulse"></div>
                    ))}
                </div>
            ) : filteredDeals.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-24 bg-surface rounded-3xl border border-border-subtle space-y-4 shadow-xl">
                    <div className="size-20 rounded-full bg-surface-light flex items-center justify-center">
                        <Tag className="w-10 h-10 text-text-muted" />
                    </div>
                    <div className="text-center">
                        <h3 className="text-xl font-bold text-text-main">{pageOverrides.deals.emptyTitle || 'No deals found'}</h3>
                        <p className="text-text-muted max-w-xs mx-auto">{pageOverrides.deals.emptyDesc || 'Start by creating your first promotional bundle.'}</p>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 pb-10">
                    {filteredDeals.map((deal) => (
                        <DealCard
                            key={deal.id}
                            deal={deal}
                            onDelete={handleDelete}
                            onEdit={handleEdit}
                            onToggle={handleToggleActive}
                        />
                    ))}
                </div>
            )}

            {isModalOpen && (
                <DealModal
                    editingDeal={editingDeal}
                    onClose={() => setIsModalOpen(false)}
                />
            )}

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                onConfirm={processConfirm}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText={confirmModal.btnText}
                isLoading={isActionLoading}
                variant={confirmModal.variant}
            />
        </div>
    );
}
