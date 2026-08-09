import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';

import { addDoc, updateDoc, doc, deleteDoc, serverTimestamp, collection, onSnapshot, query, where, Timestamp, getDocs } from 'firebase/firestore';
import { useNotificationStore } from '../store/useNotificationStore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import {
    Plus,
    Trash2,
    Loader2,
    Truck,
    Package,
    Pencil,
    Check,
    Clock,
    Server
} from 'lucide-react';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import DeliveryPartnerFormModal from '../components/delivery-partners/DeliveryPartnerFormModal';

// ─── Cache Helpers ────────────────────────────────────────────
const getCacheKey = (branchId: string) => `dp_cache_${branchId}`;

interface DeliveryPartner {
    id: string;
    name: string;
    scope: string;
    isActive: boolean;
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
    businessId?: string | null;
    firebaseLegacy?: boolean;
}

const serializePartners = (partners: DeliveryPartner[]): string => {
    return JSON.stringify(partners.map(p => ({
        ...p,
        createdAt: p.createdAt ? { seconds: p.createdAt.seconds, nanoseconds: p.createdAt.nanoseconds } : null,
        updatedAt: p.updatedAt ? { seconds: p.updatedAt.seconds, nanoseconds: p.updatedAt.nanoseconds } : null,
    })));
};

const deserializePartners = (raw: string): DeliveryPartner[] => {
    try {
        const parsed = JSON.parse(raw) as any[];
        return parsed.map(p => ({
            ...p,
            createdAt: p.createdAt ? new Timestamp(p.createdAt.seconds, p.createdAt.nanoseconds) : null,
            updatedAt: p.updatedAt ? new Timestamp(p.updatedAt.seconds, p.updatedAt.nanoseconds) : null,
        }));
    } catch {
        return [];
    }
};

const formatTimestamp = (ts: Timestamp | null): string => {
    if (!ts) return '—';
    const date = ts.toDate();
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function DeliveryPartners() {
    const { activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const { searchQuery } = useSearch();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [partners, setPartners] = useState<DeliveryPartner[]>([]);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<DeliveryPartner | null>(null);
    const [toggleTarget, setToggleTarget] = useState<DeliveryPartner | null>(null);


    // Edit state
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');

    // The scope is directly from the header's active branch
    const scopeKey = activeBranchId || 'global';
    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isLocalFirst } = useLocalServerStore();

    // Smart IP resolution for Mongo mode
    const getTargetIp = () => {
        if (!mongoIp) return '127.0.0.1';
        const host = window.location.hostname;
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
        return isLocal ? '127.0.0.1' : mongoIp;
    };

    // Filter partners by header search bar
    const filteredPartners = searchQuery.trim()
        ? partners.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()))
        : partners;

    // Eager/manual refresh for delivery partners
    const refreshDeliveryPartners = async () => {
        if (!isMongoLocalEnabled) return;
        try {
            const ip = getTargetIp();
            const res = await fetch(`http://${ip}:3001/api/delivery-partners?scope=${scopeKey}${!isFirebaseLegacy && businessId ? `&businessId=${businessId}` : ''}`);
            if (!res.ok) throw new Error('Local server offline');
            const { data } = await res.json();
            
            // Normalize for UI
            let normalized = data.map((p: any) => ({
                ...p,
                isActive: p.isActive !== false,
                createdAt: p.createdAt ? Timestamp.fromDate(new Date(p.createdAt)) : null,
                updatedAt: p.updatedAt ? Timestamp.fromDate(new Date(p.updatedAt)) : null
            }));

            // Business filter
            if (!isFirebaseLegacy && businessId) {
                normalized = normalized.filter((p: any) => !p.businessId || p.businessId === businessId);
            }
            
            setPartners(normalized);
            localStorage.setItem(getCacheKey(scopeKey), serializePartners(normalized));
        } catch (err) {
            console.error("Local fetch error:", err);
        }
    };

    const fetchSqlitePartners = async () => {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();
            const rows = await sqliteService.query('SELECT id, data FROM deliverypartners');
            let data = rows.map((r: any) => ({ id: r.id, ...JSON.parse(r.data) }));
            if (scopeKey && scopeKey !== 'global') {
                data = data.filter((p: any) => p.scope === scopeKey);
            }
            let normalized = data.map((p: any) => ({
                ...p,
                isActive: p.isActive !== false,
                createdAt: p.createdAt ? Timestamp.fromDate(new Date(p.createdAt)) : null,
                updatedAt: p.updatedAt ? Timestamp.fromDate(new Date(p.updatedAt)) : null
            }));
            if (!isFirebaseLegacy && businessId) {
                normalized = normalized.filter((p: any) => !p.businessId || p.businessId === businessId);
            }
            setPartners(normalized);
        } catch (err) {
            console.error("Local SQLite delivery partners fetch error:", err);
        }
    };

    // ─── Load cache → then Firestore query for this branch only ──
    useEffect(() => {
        setLoading(true);

        const isLocal = isLocalFirst || isMongoLocalEnabled || isSqliteLocalEnabled;

        if (isLocal) {
            const fetchLocal = async () => {
                if (isSqliteLocalEnabled) {
                    await fetchSqlitePartners();
                } else {
                    await refreshDeliveryPartners();
                }
                setLoading(false);
            };
            fetchLocal();
            const interval = setInterval(fetchLocal, 5000);
            return () => clearInterval(interval);
        } else {
            // Load from cache immediately
            const cached = localStorage.getItem(getCacheKey(scopeKey));
            if (cached) {
                const parsed = deserializePartners(cached);
                if (parsed.length > 0) {
                    setPartners(parsed);
                    setLoading(false);
                }
            }

            // Query only partners matching the active branch scope
            const q = query(
                collection(db, 'delivery_partners'),
                where('scope', '==', scopeKey)
            );

            const unsub = onSnapshot(
                q,
                (snap) => {
                    const data = snap.docs.map(d => {
                        const docData = d.data();
                        return {
                            id: d.id,
                            ...docData,
                            isActive: docData.isActive !== false // Default to true if missing
                        };
                    }) as DeliveryPartner[];
                    setPartners(data);
                    setLoading(false);

                    // Update cache for this branch
                    try {
                        localStorage.setItem(getCacheKey(scopeKey), serializePartners(data));
                    } catch { /* quota exceeded */ }
                },
                (err) => {
                    useNotificationStore.getState().addNotification({
                        type: 'error',
                        title: 'Sync Error',
                        message: 'Failed to load delivery partners: ' + err.message,
                        persistent: true
                    });
                    setLoading(false);
                }
            );

            return () => unsub();
        }
    }, [scopeKey, isMongoLocalEnabled, isSqliteLocalEnabled, isLocalFirst, mongoIp, businessId, isFirebaseLegacy]);

    // Auto-focus edit input removed, handled by modal

    // ─── Handlers ────────────────────────────────────────────
    const handleAddPartner = async (val: string) => {
        val = val.trim();
        if (!val) return;

        if (partners.some(p => p.name.toLowerCase() === val.toLowerCase())) {
            useNotificationStore.getState().addNotification({
                type: 'warning',
                title: 'Duplicate Partner',
                message: `"${val}" already exists.`
            });
            return;
        }

        setSaving(true);
        try {
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const res = await fetch(`http://${ip}:3001/api/delivery-partners`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: val,
                        scope: scopeKey,
                        isActive: true,
                        businessId: isFirebaseLegacy ? null : businessId,
                        firebaseLegacy: isFirebaseLegacy,
                    })
                });
                if (!res.ok) throw new Error('Local server failed to save');
                
                // Refresh local list eagerly
                const { data } = await res.json();
                const newPartner = {
                    ...data,
                    isActive: true,
                    createdAt: Timestamp.now(),
                    updatedAt: Timestamp.now()
                };
                setPartners(prev => [...prev, newPartner]);
                await refreshDeliveryPartners();
            } else {
                await addDoc(collection(db, 'delivery_partners'), {
                    name: val,
                    scope: scopeKey,
                    isActive: true,
                    businessId: isFirebaseLegacy ? null : businessId,
                    firebaseLegacy: isFirebaseLegacy,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                });
            }

            setIsAddModalOpen(false);
            useNotificationStore.getState().addNotification({
                type: 'success',
                title: 'Partner Added',
                message: `"${val}" has been added.`
            });
        } catch (err: any) {
            useNotificationStore.getState().addNotification({
                type: 'error',
                title: 'Add Failed',
                message: err.message
            });
        } finally {
            setSaving(false);
        }
    };

    const startEditing = (partner: DeliveryPartner) => {
        setEditingId(partner.id);
        setEditValue(partner.name);
    };

    const cancelEditing = () => {
        setEditingId(null);
        setEditValue('');
    };

    const handleToggleActive = async () => {
        if (!toggleTarget) return;
        setSaving(true);
        try {
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const res = await fetch(`http://${ip}:3001/api/delivery-partners/${toggleTarget.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        isActive: !toggleTarget.isActive,
                        businessId: isFirebaseLegacy ? null : (toggleTarget.businessId || businessId),
                        firebaseLegacy: isFirebaseLegacy,
                        updatedAt: new Date().toISOString()
                    })
                });
                if (!res.ok) throw new Error('Local server failed to update');
                
                setPartners(prev => prev.map(p => 
                    p.id === toggleTarget.id ? { ...p, isActive: !p.isActive, updatedAt: Timestamp.now() } : p
                ));
                await refreshDeliveryPartners();
            } else {
                await updateDoc(doc(db, 'delivery_partners', toggleTarget.id), {
                    isActive: !toggleTarget.isActive,
                    businessId: isFirebaseLegacy ? null : (toggleTarget.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                    updatedAt: serverTimestamp()
                });
            }
            
            useNotificationStore.getState().addNotification({
                type: 'success',
                title: 'Status Updated',
                message: `"${toggleTarget.name}" is now ${!toggleTarget.isActive ? 'Active' : 'Inactive'}.`
            });
        } catch (err: any) {
            useNotificationStore.getState().addNotification({
                type: 'error',
                title: 'Update Failed',
                message: err.message
            });
        } finally {
            setSaving(false);
            setToggleTarget(null);
        }
    };

    const handleEditSave = async (val: string) => {
        val = val.trim();
        if (!val || !editingId) {
            cancelEditing();
            return;
        }

        if (partners.some(p => p.id !== editingId && p.name.toLowerCase() === val.toLowerCase())) {
            useNotificationStore.getState().addNotification({
                type: 'warning',
                title: 'Duplicate Name',
                message: `"${val}" already exists.`
            });
            return;
        }

        setSaving(true);
        try {
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const res = await fetch(`http://${ip}:3001/api/delivery-partners/${editingId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: val,
                        businessId: isFirebaseLegacy ? null : businessId,
                        firebaseLegacy: isFirebaseLegacy,
                        updatedAt: new Date().toISOString()
                    })
                });
                if (!res.ok) throw new Error('Local server failed to rename');
                
                setPartners(prev => prev.map(p => 
                    p.id === editingId ? { ...p, name: val, updatedAt: Timestamp.now() } : p
                ));
                await refreshDeliveryPartners();
            } else {
                await updateDoc(doc(db, 'delivery_partners', editingId), {
                    name: val,
                    businessId: isFirebaseLegacy ? null : businessId,
                    firebaseLegacy: isFirebaseLegacy,
                    updatedAt: serverTimestamp()
                });
            }

            useNotificationStore.getState().addNotification({
                type: 'success',
                title: 'Partner Updated',
                message: `Renamed to "${val}".`
            });
            cancelEditing();
        } catch (err: any) {
            useNotificationStore.getState().addNotification({
                type: 'error',
                title: 'Update Failed',
                message: err.message
            });
        } finally {
            setSaving(false);
        }
    };

    const confirmDeletePartner = async () => {
        if (!deleteTarget) return;
        setSaving(true);
        try {
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const res = await fetch(`http://${ip}:3001/api/delivery-partners/${deleteTarget.id}`, {
                    method: 'DELETE'
                });
                if (!res.ok) throw new Error('Local server failed to delete');
                
                setPartners(prev => prev.filter(p => p.id !== deleteTarget.id));
                await refreshDeliveryPartners();
            } else {
                await deleteDoc(doc(db, 'delivery_partners', deleteTarget.id));
            }

            useNotificationStore.getState().addNotification({
                type: 'success',
                title: 'Partner Removed',
                message: `"${deleteTarget.name}" has been removed.`
            });
        } catch (err: any) {
            useNotificationStore.getState().addNotification({
                type: 'error',
                title: 'Delete Failed',
                message: err.message
            });
        } finally {
            setSaving(false);
            setDeleteTarget(null);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <Loader2 className="size-8 text-primary animate-spin" />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20 md:pb-0">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-xl md:text-3xl font-black text-text-main tracking-tighter uppercase leading-none">
                        Delivery Partners
                    </h1>
                    <p className="text-text-muted text-xs md:text-sm italic font-black uppercase tracking-widest opacity-40 mt-1">
                        Marketplace Integrations
                    </p>
                </div>
                <div className="flex items-center gap-2 w-full md:w-auto">
                    {isMongoLocalEnabled && (
                        <button
                            onClick={async () => {
                                if (!window.confirm("Pull delivery partners from cloud to local?")) return;
                                setSaving(true);
                                try {
                                    const q = query(collection(db, 'delivery_partners'));
                                    const snap = await getDocs(q);
                                    const cloudPartners = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                                    
                                    const ip = getTargetIp();
                                    const res = await fetch(`http://${ip}:3001/api/sync/delivery-partners`, {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ partners: cloudPartners })
                                    });
                                    if (!res.ok) throw new Error('Sync failed');
                                    
                                    useNotificationStore.getState().addNotification({
                                        type: 'success',
                                        title: 'Sync Success',
                                        message: 'Local database updated.'
                                    });
                                    window.location.reload();
                                } catch (err: any) {
                                    useNotificationStore.getState().addNotification({
                                        type: 'error',
                                        title: 'Sync Failed',
                                        message: err.message
                                    });
                                } finally {
                                    setSaving(false);
                                }
                            }}
                            className="px-4 py-3 bg-surface-light border border-border-subtle rounded-full text-text-muted text-[10px] font-black uppercase tracking-widest hover:text-primary transition-all cursor-pointer"
                        >
                            Sync Local
                        </button>
                    )}
                    <button
                        onClick={() => setIsAddModalOpen(true)}
                        className="flex-1 md:flex-none px-6 py-3 bg-primary text-black rounded-full font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20 flex items-center justify-center gap-2 cursor-pointer text-xs md:text-sm shrink-0"
                    >
                        <Plus size={18} />
                        Add Partner
                    </button>
                </div>
            </div>

            {/* Partners Grid */}
            <div className="mt-2">
                {filteredPartners.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
                        {filteredPartners.map((partner, index) => (
                            <div
                                key={partner.id}
                                className="p-5 md:p-6 bg-surface border border-border-subtle rounded-3xl group/item hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5 transition-all animate-in fade-in slide-in-from-bottom-2 duration-500"
                                style={{ animationDelay: `${index * 50}ms` }}
                            >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                <div className="size-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                                    <Package size={16} className="text-primary" />
                                                </div>

                                                <div className="flex flex-col min-w-0">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <span className={`text-xs md:text-sm font-black uppercase tracking-wider truncate ${!partner.isActive ? 'text-text-muted line-through opacity-50' : 'text-text-main'}`}>
                                                            {partner.name}
                                                        </span>
                                                        {isMongoLocalEnabled && (
                                                            <span
                                                                title={(partner as any).isSynced !== false && (partner as any).sync !== false && (partner as any).synced !== false ? 'Synced to Cloud' : 'Sync Pending'}
                                                                className={`shrink-0 ${(partner as any).isSynced !== false && (partner as any).sync !== false && (partner as any).synced !== false ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                                            >
                                                                <Server size={12} className="ml-1" />
                                                            </span>
                                                        )}
                                                    </div>
                                                    {!partner.isActive && (
                                                        <span className="text-[8px] font-black text-red-500 uppercase tracking-tighter">Inactive</span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1 shrink-0 ml-2">
                                                <button
                                                    onClick={() => setToggleTarget(partner)}
                                                    disabled={saving}
                                                    className={`p-2 rounded-xl transition-all cursor-pointer ${partner.isActive ? 'text-green-500 hover:bg-green-500/10' : 'text-text-muted hover:bg-surface'}`}
                                                    title={partner.isActive ? "Deactivate" : "Activate"}
                                                >
                                                    <Check className={`size-3.5 ${!partner.isActive && 'opacity-20'}`} />
                                                </button>

                                                <button
                                                    onClick={() => startEditing(partner)}
                                                    className="text-text-muted hover:text-primary transition-all p-2 cursor-pointer rounded-xl hover:bg-primary/10"
                                                    title={`Edit ${partner.name}`}
                                                >
                                                    <Pencil className="size-3.5" />
                                                </button>
                                                <button
                                                    onClick={() => setDeleteTarget(partner)}
                                                    className="text-text-muted hover:text-red-500 transition-all p-2 cursor-pointer rounded-xl hover:bg-red-500/10"
                                                    title={`Remove ${partner.name}`}
                                                >
                                                    <Trash2 className="size-3.5" />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Timestamp */}
                                        <div className="flex items-center gap-3 mt-3 pt-3 border-t border-border-subtle/50">
                                            <div className="flex items-center gap-1.5 text-text-muted/60">
                                                <Clock size={10} />
                                                <span className="text-[9px] font-bold uppercase tracking-widest">
                                                    Created: {formatTimestamp(partner.createdAt)}
                                                </span>
                                            </div>
                                            {partner.updatedAt && partner.createdAt && partner.updatedAt.seconds !== partner.createdAt.seconds && (
                                                <div className="flex items-center gap-1.5 text-primary/50">
                                                    <Pencil size={9} />
                                                    <span className="text-[9px] font-bold uppercase tracking-widest">
                                                        Updated: {formatTimestamp(partner.updatedAt)}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                        ))}
                    </div>
                ) : (
                    <div className="py-20 md:py-32 text-center animate-in fade-in duration-500">
                        <div className="size-24 bg-surface border border-border-subtle rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm">
                            <Truck className="size-10 text-text-muted/30" />
                        </div>
                        <h3 className="text-xl font-black text-text-main uppercase tracking-tight mb-2">
                            {searchQuery.trim() ? 'No Matches Found' : 'No Delivery Partners'}
                        </h3>
                        {!searchQuery.trim() && (
                            <button
                                onClick={() => setIsAddModalOpen(true)}
                                className="mt-6 px-6 py-3 bg-primary text-black rounded-full font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all flex items-center gap-2 mx-auto cursor-pointer text-xs"
                            >
                                <Plus size={16} />
                                Add Partner
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Delete Confirmation Modal */}
            <ConfirmationModal
                isOpen={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDeletePartner}
                title="Remove Partner"
                message={`Are you sure you want to remove "${deleteTarget?.name}"? This action cannot be undone.`}
                confirmText="Remove"
                cancelText="Cancel"
                variant="danger"
                isLoading={saving}
            />

            {/* Toggle Active Confirmation Modal */}
            <ConfirmationModal
                isOpen={!!toggleTarget}
                onClose={() => setToggleTarget(null)}
                onConfirm={handleToggleActive}
                title={toggleTarget?.isActive ? "Deactivate Partner" : "Activate Partner"}
                message={`Are you sure you want to ${toggleTarget?.isActive ? 'deactivate' : 'activate'} "${toggleTarget?.name}"?`}
                confirmText={toggleTarget?.isActive ? "Deactivate" : "Activate"}
                cancelText="Cancel"
                variant={toggleTarget?.isActive ? "danger" : "primary"}
                isLoading={saving}
            />

            {/* Add/Edit Modals */}
            <DeliveryPartnerFormModal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                onSubmit={handleAddPartner}
                isEditing={false}
                saving={saving}
            />

            <DeliveryPartnerFormModal
                isOpen={!!editingId}
                onClose={cancelEditing}
                onSubmit={handleEditSave}
                initialValue={editValue}
                isEditing={true}
                saving={saving}
            />
        </div>
    );
}
