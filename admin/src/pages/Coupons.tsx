import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    deleteDoc,
    doc,
    updateDoc,
    query,
    orderBy,
    serverTimestamp,
    addDoc,
    getDocs,
    where,
    setDoc
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { usePlan } from '../context/PlanContext';
import { useConfig } from '../context/ConfigContext';
import { getPageOverrides } from '../config/sidebarConfig';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { Plus, Ticket, RotateCcw, Edit2, Trash2, CheckCircle2, PauseCircle, X, Zap, Globe, Store, Server } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMenuStore } from '../store/useMenuStore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import axios from 'axios';

interface Coupon {
    id: string;
    code: string;
    type: 'percentage' | 'fixed' | 'free_item';
    value: number; // For percentage/fixed
    freeItems?: {
        id: string;
        title: string;
        imageUrl: string;
        variantId?: string;
        variantLabel?: string;
    }[];
    minOrderAmount: number;
    usageLimit: number;
    usedCount: number;
    isActive: boolean;
    expiryDate?: any;
    createdAt: any;
    businessId?: string | null;
    firebaseLegacy?: boolean;
    branchId?: string;
    branchIds?: string[];
}

export default function Coupons() {
    const { plan } = usePlan();
    const { features } = useConfig();
    const pageOverrides = getPageOverrides(plan?.businessType, features?.scanCentricMode);
    const { searchQuery } = useSearch();
    const { activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const [coupons, setCoupons] = useState<Coupon[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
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

    // Confirmation Modal States
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        type: 'delete' | 'toggle' | 'restart';
        couponId: string;
        currentStatus?: boolean;
        title: string;
        message: string;
        btnText: string;
        variant: 'danger' | 'primary' | 'warning';
    }>({
        isOpen: false,
        type: 'delete',
        couponId: '',
        title: '',
        message: '',
        btnText: '',
        variant: 'danger'
    });
    const [isActionLoading, setIsActionLoading] = useState(false);

    const { sync: syncMenu, unsync: unsyncMenu } = useMenuStore();

    // Reusable fetch function for sqlite mode
    const refreshSqliteCoupons = async () => {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();
            const rows = await sqliteService.query('SELECT data FROM coupons');
            let data = rows.map(r => JSON.parse(r.data)) as Coupon[];

            // Branch filter
            if (activeBranchId && activeBranchId !== 'all') {
                data = data.filter((c: any) =>
                    c.branchId === activeBranchId ||
                    (c.branchIds && Array.isArray(c.branchIds) && (c.branchIds.includes(activeBranchId) || c.branchIds.includes('all')))
                );
            }

            // Business filter
            if (!isFirebaseLegacy && businessId) {
                data = data.filter((c: any) => !c.businessId || c.businessId === businessId);
            }

            setCoupons(data);
            setLoading(false);
        } catch (err) {
            console.error('Local SQLite coupons fetch failed:', err);
        }
    };

    // Reusable fetch function for mongo mode — called in polling AND after mutations
    const refreshCoupons = async () => {
        const { isMongoLocalEnabled, mongoIp, localServerIp } = useLocalServerStore.getState();
        if (!isMongoLocalEnabled) return;
        try {
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
            if (isTauri) {
                const { mongoService } = await import('../services/mongoService');
                let filter: any = {};
                if (activeBranchId && activeBranchId !== 'all') filter.branchId = activeBranchId;
                if (!isFirebaseLegacy && businessId) filter.businessId = businessId;
                const results = await mongoService.find('coupons', filter, 100);
                setCoupons((results || []).map((c: any) => ({ ...c, id: c.id || c._id })));
                setLoading(false);
                return;
            }

            const ip = mongoIp || localServerIp || '127.0.0.1';
            const res = await axios.get(`http://${ip}:3001/api/coupons`, { timeout: 5000 });
            if (res.data.success && Array.isArray(res.data.data)) {
                let data = res.data.data.map((c: any) => ({ ...c, id: c.id || c._id })) as Coupon[];

                // Branch filter
                if (activeBranchId && activeBranchId !== 'all') {
                    data = data.filter((c: any) =>
                        c.branchId === activeBranchId ||
                        (c.branchIds && Array.isArray(c.branchIds) && (c.branchIds.includes(activeBranchId) || c.branchIds.includes('all')))
                    );
                }

                // Business filter
                if (!isFirebaseLegacy && businessId) {
                    data = data.filter((c: any) => !c.businessId || c.businessId === businessId);
                }

                setCoupons(data);
                setLoading(false);
            }
        } catch (err) {
            console.error('Local coupons fetch failed:', err);
        }
    };

    const handleSaved = async () => {
        const { isSqliteLocalEnabled } = useLocalServerStore.getState();
        if (isSqliteLocalEnabled) {
            await refreshSqliteCoupons();
        } else {
            await refreshCoupons();
        }
    };

    useEffect(() => {
        syncMenu('coupons-page', activeBranchId, businessId, isFirebaseLegacy);

        // --- LOCAL POLLING FOR COUPONS ---
        let localInterval: ReturnType<typeof setInterval> | null = null;
        let firestoreUnsub: (() => void) | null = null;

        if (isSqliteLocalEnabled) {
            refreshSqliteCoupons();
            localInterval = setInterval(refreshSqliteCoupons, 5000);
        } else if (isMongoLocalEnabled) {
            refreshCoupons();
            localInterval = setInterval(refreshCoupons, 5000);
        } else {
            // --- FIRESTORE LISTENER ---
            const q = query(collection(db, 'coupons'), orderBy('createdAt', 'desc'));

            firestoreUnsub = onSnapshot(q, (snapshot) => {
                const allData = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as Coupon[];

                let filtered = activeBranchId && activeBranchId !== 'all'
                    ? allData.filter((c: any) =>
                        c.branchId === activeBranchId ||
                        (c.branchIds && Array.isArray(c.branchIds) && (c.branchIds.includes(activeBranchId) || c.branchIds.includes('all')))
                    )
                    : allData;

                // Business filter
                if (!isFirebaseLegacy && businessId) {
                    filtered = filtered.filter((c: any) => !c.businessId || c.businessId === businessId);
                }

                setCoupons(filtered);
                setLoading(false);
            }, (err) => {
                console.error("Firestore error:", err);
                setLoading(false);
            });
        }

        return () => {
            if (localInterval) clearInterval(localInterval);
            if (firestoreUnsub) firestoreUnsub();
            unsyncMenu('coupons-page');
        };
    }, [activeBranchId, businessId, isFirebaseLegacy, syncMenu, unsyncMenu, isSqliteLocalEnabled, isMongoLocalEnabled]);

    const filteredCoupons = useMemo(() => {
        return coupons.filter(c =>
            c.code.toLowerCase().includes(searchQuery.toLowerCase())
        );
    }, [coupons, searchQuery]);

    const handleDelete = (id: string) => {
        setConfirmModal({
            isOpen: true,
            type: 'delete',
            couponId: id,
            title: "Delete Coupon",
            message: "Are you sure you want to delete this promo code? This cannot be undone.",
            btnText: "Delete Now",
            variant: 'danger'
        });
    };

    const handleToggleActive = async (id: string, currentStatus: boolean) => {
        setConfirmModal({
            isOpen: true,
            type: 'toggle',
            couponId: id,
            currentStatus: currentStatus,
            title: currentStatus ? "Deactivate Coupon" : "Activate Coupon",
            message: currentStatus
                ? "Customers will no longer be able to use this code. Proceed?"
                : "Customers will be able to use this code again. Proceed?",
            btnText: currentStatus ? "Deactivate" : "Activate",
            variant: 'primary'
        });
    };

    const handleRestart = (id: string) => {
        setConfirmModal({
            isOpen: true,
            type: 'restart',
            couponId: id,
            title: "Restart Campaign",
            message: "This will reset the redemption count back to 0. This campaign can then be reused by customers up to its limit. Proceed?",
            btnText: "Restart Now",
            variant: 'warning'
        });
    };

    const processConfirm = async () => {
        setIsActionLoading(true);

        try {
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const couponId = confirmModal.couponId;

                if (confirmModal.type === 'delete') {
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            await deleteDoc(doc(db, 'coupons', couponId));
                        } catch (fbErr) {
                            console.error('[Coupons SQLite Delete Sync] Firestore delete failed:', fbErr);
                        }
                    }

                    await sqliteService.run('DELETE FROM coupons WHERE id = ?', [couponId]);

                    // Optimistic UI Update
                    setCoupons(prev => prev.filter(c => c.id !== couponId));
                } else if (confirmModal.type === 'toggle') {
                    const rows = await sqliteService.query('SELECT data FROM coupons WHERE id = ?', [couponId]);
                    if (rows.length > 0) {
                        const couponData = JSON.parse(rows[0].data);
                        couponData.isActive = !confirmModal.currentStatus;
                        couponData.updatedAt = new Date().toISOString();

                        let syncStatus = 'pending';
                        if (isSqliteCloudSyncEnabled && isOnline) {
                            try {
                                await updateDoc(doc(db, 'coupons', couponId), {
                                    isActive: !confirmModal.currentStatus,
                                    businessId: isFirebaseLegacy ? null : businessId,
                                    firebaseLegacy: isFirebaseLegacy,
                                });
                                syncStatus = 'synced';
                            } catch (fbErr) {
                                console.error('[Coupons SQLite Toggle Sync] Firestore update failed:', fbErr);
                            }
                        }

                        await sqliteService.run(
                            'INSERT INTO coupons (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [couponId, JSON.stringify(couponData), new Date().toISOString(), syncStatus]
                        );

                        // Optimistic UI Update
                        setCoupons(prev => prev.map(c => c.id === couponId ? { ...c, isActive: !confirmModal.currentStatus } : c));
                    }
                } else if (confirmModal.type === 'restart') {
                    const rows = await sqliteService.query('SELECT data FROM coupons WHERE id = ?', [couponId]);
                    if (rows.length > 0) {
                        const couponData = JSON.parse(rows[0].data);
                        couponData.usedCount = 0;
                        couponData.updatedAt = new Date().toISOString();

                        let syncStatus = 'pending';
                        if (isSqliteCloudSyncEnabled && isOnline) {
                            try {
                                await updateDoc(doc(db, 'coupons', couponId), {
                                    usedCount: 0,
                                    businessId: isFirebaseLegacy ? null : businessId,
                                    firebaseLegacy: isFirebaseLegacy,
                                });
                                syncStatus = 'synced';
                            } catch (fbErr) {
                                console.error('[Coupons SQLite Restart Sync] Firestore update failed:', fbErr);
                            }
                        }

                        await sqliteService.run(
                            'INSERT INTO coupons (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [couponId, JSON.stringify(couponData), new Date().toISOString(), syncStatus]
                        );

                        // Optimistic UI Update
                        setCoupons(prev => prev.map(c => c.id === couponId ? { ...c, usedCount: 0 } : c));
                    }
                }
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                await refreshSqliteCoupons();
                return;
            }

            if (isMongoLocalEnabled) {
                // --- MONGO MODE: Direct MongoDB, NO Firebase fallback ---
                const { mongoIp, localServerIp } = useLocalServerStore.getState();
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    if (confirmModal.type === 'delete') {
                        await mongoService.deleteOne('coupons', { id: confirmModal.couponId });
                        setCoupons(prev => prev.filter(c => c.id !== confirmModal.couponId));
                    } else if (confirmModal.type === 'toggle') {
                        await mongoService.updateOne('coupons', { id: confirmModal.couponId }, { isActive: !confirmModal.currentStatus, updatedAt: new Date().toISOString() });
                        setCoupons(prev => prev.map(c => c.id === confirmModal.couponId ? { ...c, isActive: !confirmModal.currentStatus } : c));
                    } else if (confirmModal.type === 'restart') {
                        await mongoService.updateOne('coupons', { id: confirmModal.couponId }, { usedCount: 0, updatedAt: new Date().toISOString() });
                        setCoupons(prev => prev.map(c => c.id === confirmModal.couponId ? { ...c, usedCount: 0 } : c));
                    }
                } else {
                    const targetIp = mongoIp || localServerIp || '127.0.0.1';
                    if (confirmModal.type === 'delete') {
                        const resp = await axios.delete(`http://${targetIp}:3001/api/coupons/${confirmModal.couponId}`, { timeout: 5000 });
                        if (resp.data.success) {
                            setCoupons(prev => prev.filter(c => c.id !== confirmModal.couponId));
                        }
                    } else if (confirmModal.type === 'toggle') {
                        const resp = await axios.put(`http://${targetIp}:3001/api/coupons/${confirmModal.couponId}`, {
                            isActive: !confirmModal.currentStatus,
                            businessId: isFirebaseLegacy ? null : businessId,
                            firebaseLegacy: isFirebaseLegacy,
                            updatedAt: new Date().toISOString()
                        }, { timeout: 5000 });
                        if (resp.data.success) {
                            setCoupons(prev => prev.map(c => c.id === confirmModal.couponId ? { ...c, isActive: !confirmModal.currentStatus } : c));
                        }
                    } else if (confirmModal.type === 'restart') {
                        const resp = await axios.put(`http://${targetIp}:3001/api/coupons/${confirmModal.couponId}`, {
                            usedCount: 0,
                            businessId: isFirebaseLegacy ? null : businessId,
                            firebaseLegacy: isFirebaseLegacy,
                            updatedAt: new Date().toISOString()
                        }, { timeout: 5000 });
                        if (resp.data.success) {
                            setCoupons(prev => prev.map(c => c.id === confirmModal.couponId ? { ...c, usedCount: 0 } : c));
                        }
                    }
                }
            } else {
                // --- CLOUD MODE: Firebase Direct ---
                if (confirmModal.type === 'delete') {
                    await deleteDoc(doc(db, 'coupons', confirmModal.couponId));
                } else if (confirmModal.type === 'toggle') {
                    await updateDoc(doc(db, 'coupons', confirmModal.couponId), {
                        isActive: !confirmModal.currentStatus,
                        businessId: isFirebaseLegacy ? null : businessId,
                        firebaseLegacy: isFirebaseLegacy,
                    });
                } else if (confirmModal.type === 'restart') {
                    await updateDoc(doc(db, 'coupons', confirmModal.couponId), {
                        usedCount: 0,
                        businessId: isFirebaseLegacy ? null : businessId,
                        firebaseLegacy: isFirebaseLegacy,
                    });
                }
            }

            setConfirmModal(prev => ({ ...prev, isOpen: false }));
            // Immediately refresh from MongoDB for accuracy
            await refreshCoupons();
        } catch (err) {
            console.error("Action error:", err);
            alert("Failed to perform action.");
        } finally {
            setIsActionLoading(false);
        }
    };

    return (
        <div className="space-y-4 md:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
                <div className="space-y-0.5">
                    <h1 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">{pageOverrides.coupons.title}</h1>
                    <p className="text-text-muted text-[10px] md:text-xs font-bold uppercase tracking-widest opacity-60">{pageOverrides.coupons.description}</p>
                </div>
                <button
                    onClick={() => {
                        setEditingCoupon(null);
                        setIsModalOpen(true);
                    }}
                    className="flex items-center justify-center gap-2 bg-primary text-black px-5 py-2.5 rounded-full font-black text-[10px] uppercase tracking-widest shadow-xl shadow-primary/10 hover:shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer w-full md:w-auto"
                >
                    <Plus size={14} strokeWidth={3} />
                    Create Campaign
                </button>
            </div>

            {/* Coupons Grid */}
            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {[...Array(3)].map((_, i) => (
                        <div key={i} className="bg-surface h-56 rounded-2xl border border-white/5 animate-pulse"></div>
                    ))}
                </div>
            ) : filteredCoupons.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 bg-surface rounded-2xl border border-border-subtle space-y-3 shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-20"></div>
                    <div className="size-16 rounded-full bg-surface-light flex items-center justify-center text-text-muted">
                        <Ticket size={32} strokeWidth={1.5} />
                    </div>
                    <div className="text-center">
                        <h3 className="text-lg font-black text-text-main uppercase tracking-tight">No Active Campaigns</h3>
                        <p className="text-text-muted text-xs max-w-xs mx-auto italic">Start a new discount offer to boost your sales velocity.</p>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pb-10">
                    {filteredCoupons.map((coupon) => (
                        <CouponCard
                            key={coupon.id}
                            coupon={coupon}
                            onDelete={handleDelete}
                            onEdit={(c) => { setEditingCoupon(c); setIsModalOpen(true); }}
                            onToggle={handleToggleActive}
                            onRestart={handleRestart}
                        />
                    ))}
                </div>
            )}

            {/* Coupon Modal */}
            {isModalOpen && (
                <CouponModal
                    editingCoupon={editingCoupon}
                    onClose={() => setIsModalOpen(false)}
                    onSaved={handleSaved}
                />
            )}

            {/* Confirmation Modal */}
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

function CouponCard({ coupon, onDelete, onEdit, onToggle, onRestart }: { coupon: Coupon, onDelete: (id: string) => void, onEdit: (c: Coupon) => void, onToggle: (id: string, s: boolean) => void, onRestart: (id: string) => void }) {
    const isFreeItem = coupon.type === 'free_item';

    return (
        <div className={`group relative bg-surface border rounded-2xl p-4 transition-all duration-300 hover:border-primary/40 flex flex-col gap-3.5 overflow-hidden shadow-2xl ${!coupon.isActive ? 'border-border-subtle opacity-70 grayscale' : 'border-border-subtle'}`}>
            {/* Design accents */}
            <div className={`absolute -top-10 -right-10 size-40 blur-[100px] opacity-10 pointer-events-none ${isFreeItem ? 'bg-orange-500' : 'bg-primary'}`}></div>

            <div className="flex justify-between items-start z-10">
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <h3 className="text-xl font-black text-text-main tracking-[0.2em] uppercase font-mono">{coupon.code}</h3>
                        {!coupon.isActive && <span className="text-[7px] bg-red-500/10 text-red-500 px-1.5 py-0.5 rounded-lg border border-red-500/20 font-black uppercase">PAUSED</span>}
                    </div>
                    <div className={`text-[8px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full border border-border-subtle inline-block ${isFreeItem ? 'text-orange-500 bg-orange-500/5' : 'text-primary bg-primary/5'}`}>
                        {isFreeItem ? 'BOGO / GIFT Reward' : `${coupon.type === 'percentage' ? coupon.value + '%' : coupon.value} Discount`}
                    </div>
                    {/* Branch Label */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1 bg-surface-lighter rounded-lg border border-border-subtle ml-2 inline-flex align-middle">
                        {(coupon as any).branchIds?.includes('all') || (coupon as any).branchId === 'all' ? (
                            <>
                                <Globe size={10} className="text-primary" strokeWidth={3} />
                                <span className="text-[9px] font-black text-primary uppercase tracking-widest">Global</span>
                            </>
                        ) : (
                            <>
                                <Store size={10} className="text-text-muted" strokeWidth={3} />
                                <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">
                                    {useMenuStore.getState().branches.find(b => b.id === (coupon as any).branchId || (coupon as any).branchIds?.[0])?.name || 'Local'}
                                </span>
                            </>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-1.5">
                    <button onClick={() => onRestart(coupon.id)} title="Restart Campaign" className="size-7 rounded-lg bg-orange-500/5 border border-orange-500/10 hover:bg-orange-500/20 text-orange-500 transition-all cursor-pointer flex items-center justify-center">
                        <RotateCcw size={12} />
                    </button>
                    <button onClick={() => onEdit(coupon)} className="size-7 rounded-lg bg-surface-lighter border border-border-subtle hover:bg-surface-light hover:text-primary transition-all cursor-pointer flex items-center justify-center">
                        <Edit2 size={12} />
                    </button>
                    <button onClick={() => onDelete(coupon.id)} className="size-7 rounded-lg bg-surface-lighter border border-border-subtle hover:bg-red-500/10 hover:text-red-500 transition-all cursor-pointer flex items-center justify-center">
                        <Trash2 size={12} />
                    </button>
                </div>
            </div>

            <div className="space-y-3 flex-1 z-10">
                <div className="p-3 bg-surface-lighter rounded-xl border border-border-subtle relative overflow-hidden group/info shadow-sm">
                    <div className="absolute top-0 left-0 w-1 h-full bg-text-main opacity-5 group-hover/info:opacity-20 transition-opacity"></div>
                    <p className="text-xs text-text-muted leading-relaxed font-medium italic">
                        {isFreeItem
                            ? `Unlock ${coupon.freeItems?.length || 1} exclusive item(s) for free on qualifying purchases!`
                            : `Enjoy ${coupon.type === 'percentage' ? coupon.value + '%' : coupon.value} reduction on orders above ${coupon.minOrderAmount}.`
                        }
                    </p>
                </div>

                {isFreeItem && coupon.freeItems && (
                    <div className="flex flex-wrap gap-2 pt-1">
                        {coupon.freeItems.map((item, idx) => (
                            <div key={idx} title={item.title} className="size-8 rounded-lg border border-white/10 overflow-hidden bg-dark shadow-lg ring-2 ring-transparent hover:ring-primary/40 transition-all">
                                <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                            </div>
                        ))}
                    </div>
                )}

                <div className="grid grid-cols-2 gap-3 mt-1">
                    <div className="bg-surface-lighter p-2.5 rounded-xl border border-border-subtle shadow-sm">
                        <span className="text-[7px] text-text-muted font-black uppercase tracking-widest block mb-0.5">Total Redeemed</span>
                        <div className="flex items-end gap-1">
                            <span className="text-base font-black text-text-main leading-none">{coupon.usedCount}</span>
                            <span className="text-[9px] text-text-muted/60 font-black leading-none mb-0.5">/ {coupon.usageLimit}</span>
                        </div>
                    </div>
                    <div className="bg-surface-lighter p-2.5 rounded-xl border border-border-subtle shadow-sm">
                        <span className="text-[7px] text-text-muted font-black uppercase tracking-widest block mb-0.5">Status</span>
                        <div className="flex items-center gap-1">
                            <span className={`text-xs ${coupon.isActive ? 'text-green-500' : 'text-red-500'}`}>
                                {coupon.isActive ? <CheckCircle2 size={13} /> : <PauseCircle size={13} />}
                            </span>
                            <span className="text-[9px] font-black text-text-main uppercase tracking-widest">{coupon.isActive ? 'Active' : 'Offline'}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="pt-3 border-t border-border-subtle flex items-center justify-between z-10">
                <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-2 group/toggle">
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={coupon.isActive}
                                onChange={() => onToggle(coupon.id, coupon.isActive)}
                            />
                            <div className="w-8 h-4.5 bg-surface-lighter rounded-full peer peer-checked:bg-primary/20 transition-all border border-border-subtle peer-checked:border-primary/30 after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:size-2.5 after:bg-gray-400 dark:after:bg-gray-600 after:rounded-full after:transition-all peer-checked:after:translate-x-3.5 peer-checked:after:bg-primary"></div>
                        </label>
                        <span className={`text-[8px] font-black uppercase tracking-widest ${coupon.isActive ? 'text-primary' : 'text-text-muted italic'}`}>
                            {coupon.isActive ? 'Live' : 'Paused'}
                        </span>
                    </div>
                    {(() => {
                        const isSynced = (coupon as any).isSynced !== false && (coupon as any).sync !== false && (coupon as any).synced !== false;
                        return (
                            <span
                                title={isSynced ? 'Synced' : 'Sync Pending'}
                                className={`shrink-0 ${isSynced ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                            >
                                <Server size={12} />
                            </span>
                        );
                    })()}
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1 bg-primary/5 rounded-full border border-primary/20 shadow-sm">
                    <CheckCircle2 size={10} className="text-primary" />
                    <span className="text-[8px] font-black text-primary uppercase tracking-widest">Verified</span>
                </div>
            </div>
        </div>
    );
}

function CouponModal({ editingCoupon, onClose, onSaved }: { editingCoupon: any, onClose: () => void, onSaved?: () => void }) {
    const { activeBranchId, role, branchAccess, businessId, isFirebaseLegacy } = useAuth();
    const isSuperAdmin = role === 'superadmin';
    const [loading, setLoading] = useState(false);
    const [products, setProducts] = useState<any[]>([]);
    const [formData, setFormData] = useState({
        code: editingCoupon?.code || '',
        type: editingCoupon?.type || 'percentage',
        value: editingCoupon?.value || 0,
        freeItems: editingCoupon?.freeItems || [],
        minOrderAmount: editingCoupon?.minOrderAmount || 0,
        usageLimit: editingCoupon?.usageLimit || 100,
        isActive: editingCoupon ? editingCoupon.isActive : true,
        branchIds: (editingCoupon?.branchIds || (editingCoupon?.branchId ? [editingCoupon.branchId] : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []))) as string[],
        showOnAllBranches: editingCoupon
            ? ((editingCoupon.branchIds || []).includes('all') || editingCoupon.branchId === 'all')
            : activeBranchId === 'all'
    });
    const [selectedProductForVariant, setSelectedProductForVariant] = useState<any>(null);
    const { branches: allBranches } = useMenuStore();
    const branches = isSuperAdmin ? allBranches : allBranches.filter(b => branchAccess.includes(b.id));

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

    useEffect(() => {
        const fetchProducts = async () => {
            const { isSqliteLocalEnabled } = useLocalServerStore.getState();
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT data FROM products');
                    let data = rows.map(r => JSON.parse(r.data));
                    const branchToUse = activeBranchId;
                    if (branchToUse && branchToUse !== 'all') {
                        data = data.filter((p: any) =>
                            p.branchId === branchToUse ||
                            (p.branchIds && Array.isArray(p.branchIds) && (p.branchIds.includes(branchToUse) || p.branchIds.includes('all')))
                        );
                    }
                    setProducts(data);
                } catch (err) {
                    console.error('Failed to fetch local products for coupon modal:', err);
                }
                return;
            }

            let q = collection(db, 'products');
            const branchToUse = activeBranchId;
            if (branchToUse && branchToUse !== 'all') {
                q = query(q, where('branchIds', 'array-contains', branchToUse)) as any;
            }
            const querySnapshot = await getDocs(q);
            setProducts(querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        };
        fetchProducts();
    }, []);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            let finalBranchIds = formData.showOnAllBranches ? ['all'] : formData.branchIds;

            // Aggressive cleaning to ensure no 'all' conflicts when not global
            if (!formData.showOnAllBranches) {
                finalBranchIds = (finalBranchIds || []).filter((id: any) => 
                    id && String(id).trim().toLowerCase() !== 'all'
                );
            }

            if (finalBranchIds.length === 0) {
                alert("Please select at least one branch for this campaign.");
                setLoading(false);
                return;
            }

            const baseData = {
                ...formData,
                branchIds: finalBranchIds,
                branchId: formData.showOnAllBranches ? 'all' : (finalBranchIds[0] || (activeBranchId !== 'all' ? activeBranchId : '')),
                code: formData.code.toUpperCase().replace(/\s/g, ''),
                businessId: isFirebaseLegacy ? null : (editingCoupon?.businessId || businessId),
                firebaseLegacy: isFirebaseLegacy,
            };
            delete (baseData as any).showOnAllBranches;

            const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    const couponId = editingCoupon?.id || `coupon_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const localCouponData = {
                        id: couponId,
                        ...baseData,
                        usedCount: editingCoupon?.usedCount ?? 0,
                        updatedAt: new Date().toISOString(),
                        createdAt: editingCoupon?.createdAt || new Date().toISOString()
                    };

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const fbData = {
                                ...baseData,
                                updatedAt: serverTimestamp()
                            };
                            if (editingCoupon) {
                                await updateDoc(doc(db, 'coupons', editingCoupon.id), fbData);
                            } else {
                                await setDoc(doc(db, 'coupons', couponId), {
                                    ...fbData,
                                    usedCount: 0,
                                    createdAt: serverTimestamp()
                                });
                            }
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Coupons SQLite Sync] Firestore save failed, leaving pending:', fbErr);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO coupons (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [couponId, JSON.stringify(localCouponData), new Date().toISOString(), syncStatus]
                    );

                    if (onSaved) await onSaved();
                    onClose();
                    return;
                } catch (err: any) {
                    console.error("SQLite coupon save failed:", err);
                    alert(`Failed to save coupon locally: ${err.message}`);
                    setLoading(false);
                    return;
                }
            }

            if (isMongoLocalEnabled) {
                // --- MONGO MODE: Direct MongoDB, NO Firebase fallback ---
                const { mongoIp, localServerIp } = useLocalServerStore.getState();
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                const localData = {
                    ...baseData,
                    id: editingCoupon?.id || `coupon_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                    usedCount: editingCoupon?.usedCount ?? 0,
                    updatedAt: new Date().toISOString(),
                    createdAt: editingCoupon?.createdAt || new Date().toISOString()
                };

                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    if (editingCoupon) {
                        await mongoService.updateOne('coupons', { id: editingCoupon.id }, localData);
                    } else {
                        await mongoService.insertOne('coupons', localData);
                    }
                } else {
                    const targetIp = mongoIp || localServerIp || '127.0.0.1';
                    const response = await axios.post(`http://${targetIp}:3001/api/coupons`, localData, { timeout: 5000 });
                    if (response.data.success) {
                        console.log('✅ Coupon saved to local MongoDB');
                    }
                }
            } else {
                // --- CLOUD MODE: Firebase Direct ---
                const firestoreData = {
                    ...baseData,
                    updatedAt: serverTimestamp()
                };

                if (editingCoupon) {
                    await updateDoc(doc(db, 'coupons', editingCoupon.id), firestoreData);
                } else {
                    await addDoc(collection(db, 'coupons'), {
                        ...firestoreData,
                        usedCount: 0,
                        createdAt: serverTimestamp()
                    });
                }
            }
            // Instantly refresh coupons list from MongoDB before closing modal
            if (onSaved) await onSaved();
            onClose();
        } catch (error) {
            console.error(error);
            alert("Error saving coupon.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-xl" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-xl rounded-2xl p-5 md:p-8 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                {/* Modal Glow */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-1 bg-primary blur-xl opacity-30"></div>

                <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tighter mb-6 bg-gradient-to-r from-primary to-text-main bg-clip-text text-transparent">
                    {editingCoupon ? 'Edit Campaign' : 'New Campaign'}
                </h2>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Promo Code</label>
                            <input
                                required
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main font-mono font-black text-base focus:ring-2 focus:ring-primary/50 focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/30"
                                value={formData.code}
                                onChange={e => setFormData({ ...formData, code: e.target.value })}
                                placeholder="SUPERSAVE"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Offer Type</label>
                            <select
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main font-black text-[10px] uppercase tracking-widest focus:ring-2 focus:ring-primary/50 focus:border-primary/50 outline-none transition-all appearance-none cursor-pointer"
                                value={formData.type}
                                onChange={e => setFormData({ ...formData, type: e.target.value as any })}
                            >
                                <option value="percentage">Percentage (%)</option>
                                <option value="fixed">Fixed Discount</option>
                                <option value="free_item">Free Item (BOGO)</option>
                            </select>
                        </div>
                    </div>

                    {/* Branch Selection - Moved Up */}
                    <div className="space-y-3 p-4 bg-surface-lighter rounded-2xl border border-border-subtle">
                        {isSuperAdmin && (
                            <div className="flex items-center justify-between">
                                <div className="flex flex-col gap-0.5">
                                    <label className="text-[10px] font-black text-text-main uppercase tracking-widest leading-none">Global Coverage</label>
                                    <p className="text-[9px] text-text-muted font-bold uppercase tracking-tighter">Enable for all branch locations</p>
                                </div>
                                 <label className="inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="sr-only peer"
                                        checked={formData.showOnAllBranches}
                                        onChange={e => {
                                            const isGlobal = e.target.checked;
                                            setFormData(prev => ({
                                                ...prev,
                                                showOnAllBranches: isGlobal,
                                                branchIds: isGlobal ? ['all'] : prev.branchIds.filter((id: string) => id !== 'all')
                                            }));
                                        }}
                                    />
                                    <div className="relative w-9 h-5 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        )}

                        {(!formData.showOnAllBranches || !isSuperAdmin) && (
                            <div className="space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-300">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Target Branches</label>
                                <div className="grid grid-cols-2 gap-2 mt-1 max-h-40 overflow-y-auto no-scrollbar p-1">
                                    {branches.map(b => (
                                        <label key={b.id} className={`flex items-center gap-2 p-2 bg-surface border rounded-xl cursor-pointer hover:border-primary/50 transition-all ${formData.branchIds.includes(b.id) ? 'border-primary bg-primary/5' : 'border-border-subtle'} `}>
                                            <input
                                                type="checkbox"
                                                className="sr-only"
                                                checked={formData.branchIds.includes(b.id)}
                                                 onChange={(e) => {
                                                    const newIds = e.target.checked
                                                        ? [...formData.branchIds.filter((id: string) => id !== 'all'), b.id]
                                                        : formData.branchIds.filter((id: string) => id !== b.id && id !== 'all');
                                                    setFormData({ ...formData, branchIds: newIds });
                                                }}
                                            />
                                            <div className={`size-3.5 rounded border flex items-center justify-center transition-all ${formData.branchIds.includes(b.id) ? 'bg-primary border-primary' : 'bg-surface border-border-subtle'} `}>
                                                {formData.branchIds.includes(b.id) && <X size={10} className="text-black rotate-45" />}
                                            </div>
                                            <span className="text-[10px] font-black text-text-main uppercase tracking-tight line-clamp-1">{b.name}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {formData.type === 'free_item' ? (
                        <div className="space-y-4 bg-surface-light p-4 md:p-5 rounded-2xl border border-border-subtle shadow-inner">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Add Free Items</label>
                                <select
                                    className="w-full bg-surface border border-border-subtle rounded-xl py-3 px-4 text-text-main text-[10px] font-black uppercase tracking-widest focus:ring-2 focus:ring-primary/50 outline-none transition-all appearance-none cursor-pointer"
                                    onChange={e => {
                                        const p = products.find(prod => prod.id === e.target.value);
                                        if (p) {
                                            if (p.variants && p.variants.length > 0) {
                                                setSelectedProductForVariant(p);
                                            } else {
                                                const uniqueId = p.id;
                                                if (!formData.freeItems.some((item: any) => (item.id + (item.variantId || '')) === uniqueId)) {
                                                    setFormData({
                                                        ...formData,
                                                        freeItems: [...formData.freeItems, {
                                                            id: p.id,
                                                            title: p.title,
                                                            imageUrl: p.imageUrl
                                                        }]
                                                    });
                                                }
                                            }
                                        }
                                        e.target.value = "";
                                    }}
                                >
                                    <option value="">Select Item...</option>
                                    {products.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                                </select>
                            </div>

                            {selectedProductForVariant && (
                                <div className="space-y-2 p-3 bg-primary/5 rounded-xl border border-primary/20 animate-in slide-in-from-top-2">
                                    <div className="flex justify-between items-center mb-0.5">
                                        <label className="text-[10px] font-black text-primary uppercase tracking-widest ml-1">Select Variant</label>
                                        <button onClick={() => setSelectedProductForVariant(null)} className="text-text-muted hover:text-text-main transition-colors">
                                            <X size={12} />
                                        </button>
                                    </div>
                                    <select
                                        className="w-full bg-surface border border-primary/30 rounded-xl py-3 px-4 text-text-main text-[10px] font-black uppercase tracking-widest focus:ring-2 focus:ring-primary/50 outline-none transition-all appearance-none cursor-pointer"
                                        onChange={e => {
                                            const v = selectedProductForVariant.variants.find((varnt: any) => varnt.id === e.target.value);
                                            if (v) {
                                                const uniqueId = selectedProductForVariant.id + v.id;
                                                if (!formData.freeItems.some((item: any) => (item.id + (item.variantId || '')) === uniqueId)) {
                                                    setFormData({
                                                        ...formData,
                                                        freeItems: [...formData.freeItems, {
                                                            id: selectedProductForVariant.id,
                                                            title: selectedProductForVariant.title,
                                                            imageUrl: selectedProductForVariant.imageUrl,
                                                            variantId: v.id,
                                                            variantLabel: v.label
                                                        }]
                                                    });
                                                }
                                            }
                                            setSelectedProductForVariant(null);
                                        }}
                                    >
                                        <option value="">Choose Variant...</option>
                                        {selectedProductForVariant.variants.map((v: any) => (
                                            <option key={v.id} value={v.id}>{v.label}</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div className="space-y-1.5 max-h-40 overflow-y-auto no-scrollbar pr-1">
                                {formData.freeItems.map((item: any, idx: number) => (
                                    <div key={item.id} className="flex items-center justify-between bg-surface p-2 rounded-xl border border-border-subtle group hover:border-primary/20 transition-all shadow-sm">
                                        <div className="flex items-center gap-2">
                                            <div className="size-8 rounded-lg border border-border-subtle overflow-hidden bg-black shadow-lg">
                                                <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-[11px] text-text-main font-black uppercase tracking-tighter leading-tight">{item.title}</span>
                                                {item.variantLabel && <span className="text-[8px] text-primary font-black uppercase tracking-widest">{item.variantLabel}</span>}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, freeItems: formData.freeItems.filter((_: any, i: number) => i !== idx) })}
                                            className="size-7 rounded-lg bg-surface-lighter text-text-muted hover:text-red-500 transition-all cursor-pointer flex items-center justify-center border border-border-subtle hover:border-red-500/30"
                                        >
                                            <X size={12} />
                                        </button>
                                    </div>
                                ))}
                                {formData.freeItems.length === 0 && (
                                    <div className="text-center py-6 border-2 border-dashed border-border-subtle rounded-3xl bg-surface/50">
                                        <p className="text-[10px] text-text-muted font-black tracking-[0.2em] uppercase italic">No Items Selected</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Discount Amount</label>
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-primary font-black text-base">
                                    {formData.type === 'percentage' ? '%' : ''}
                                </span>
                                <input
                                    required
                                    type="number"
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 pl-10 pr-4 text-text-main font-black text-base focus:ring-2 focus:ring-primary/50 outline-none transition-all placeholder:text-text-muted/30"
                                    value={formData.value}
                                    onChange={e => setFormData({ ...formData, value: parseFloat(e.target.value) })}
                                />
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Min Order Amount</label>
                            <input
                                required
                                type="number"
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main font-black text-base focus:ring-2 focus:ring-primary/50 outline-none transition-all"
                                value={formData.minOrderAmount}
                                onChange={e => setFormData({ ...formData, minOrderAmount: parseFloat(e.target.value) })}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Usage Limit</label>
                            <input
                                required
                                type="number"
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main font-black text-base focus:ring-2 focus:ring-primary/50 outline-none transition-all"
                                value={formData.usageLimit}
                                onChange={e => setFormData({ ...formData, usageLimit: parseInt(e.target.value) })}
                            />
                        </div>
                    </div>

                    <div className="flex flex-col md:flex-row gap-3 pt-4">
                        <button type="button" onClick={onClose} className="flex-1 py-3 rounded-full border border-border-subtle text-text-muted font-black hover:bg-surface-lighter transition-all uppercase tracking-[0.2em] text-[9px] order-2 md:order-1 outline-none cursor-pointer">Cancel</button>
                        <button type="submit" disabled={loading} className="flex-[1.5] py-3 bg-primary text-black font-black rounded-full shadow-[0_0_30px_rgba(var(--primary-rgb),0.2)] hover:shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all uppercase tracking-[0.2em] text-[9px] flex items-center justify-center gap-2.5 order-1 md:order-2 outline-none cursor-pointer">
                            {loading ? <div className="size-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin"></div> : <Zap size={14} strokeWidth={3} />}
                            {editingCoupon ? 'Update Campaign' : 'Create Campaign'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
