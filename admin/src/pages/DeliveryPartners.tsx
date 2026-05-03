import { useState, useEffect, useRef } from 'react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';

import { addDoc, updateDoc, doc, deleteDoc, serverTimestamp, collection, onSnapshot, query, where, Timestamp } from 'firebase/firestore';
import { useNotificationStore } from '../store/useNotificationStore';
import {
    Store,
    Plus,
    Trash2,
    Loader2,
    Truck,
    Info,
    Package,
    Pencil,
    Check,
    X,
    Clock
} from 'lucide-react';
import ConfirmationModal from '../components/ui/ConfirmationModal';

// ─── Cache Helpers ────────────────────────────────────────────
const getCacheKey = (branchId: string) => `dp_cache_${branchId}`;

interface DeliveryPartner {
    id: string;
    name: string;
    scope: string;
    isActive: boolean;
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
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
    const { activeBranchId } = useAuth();
    const { searchQuery } = useSearch();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [partners, setPartners] = useState<DeliveryPartner[]>([]);
    const [newPartner, setNewPartner] = useState('');
    const [deleteTarget, setDeleteTarget] = useState<DeliveryPartner | null>(null);


    // Edit state
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');
    const editInputRef = useRef<HTMLInputElement>(null);

    // The scope is directly from the header's active branch
    const scopeKey = activeBranchId || 'global';

    // Filter partners by header search bar
    const filteredPartners = searchQuery.trim()
        ? partners.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()))
        : partners;

    // ─── Load cache → then Firestore query for this branch only ──
    useEffect(() => {
        setLoading(true);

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
    }, [scopeKey]);

    // Auto-focus edit input
    useEffect(() => {
        if (editingId && editInputRef.current) {
            editInputRef.current.focus();
            editInputRef.current.select();
        }
    }, [editingId]);

    // ─── Handlers ────────────────────────────────────────────
    const handleAddPartner = async () => {
        const val = newPartner.trim();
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
            await addDoc(collection(db, 'delivery_partners'), {
                name: val,
                scope: scopeKey,
                isActive: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            setNewPartner('');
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

    const handleToggleActive = async (partner: DeliveryPartner) => {
        setSaving(true);
        try {
            await updateDoc(doc(db, 'delivery_partners', partner.id), {
                isActive: !partner.isActive,
                updatedAt: serverTimestamp()
            });
            useNotificationStore.getState().addNotification({
                type: 'success',
                title: 'Status Updated',
                message: `"${partner.name}" is now ${!partner.isActive ? 'Active' : 'Inactive'}.`
            });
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

    const handleEditSave = async (partnerId: string) => {
        const val = editValue.trim();
        if (!val) {
            cancelEditing();
            return;
        }

        if (partners.some(p => p.id !== partnerId && p.name.toLowerCase() === val.toLowerCase())) {
            useNotificationStore.getState().addNotification({
                type: 'warning',
                title: 'Duplicate Name',
                message: `"${val}" already exists.`
            });
            return;
        }

        setSaving(true);
        try {
            await updateDoc(doc(db, 'delivery_partners', partnerId), {
                name: val,
                updatedAt: serverTimestamp()
            });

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
            await deleteDoc(doc(db, 'delivery_partners', deleteTarget.id));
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
            <div>
                <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tight uppercase">Delivery Partners</h1>
                <p className="text-text-muted text-xs md:text-sm mt-1">Manage marketplace integrations for the selected branch</p>
            </div>

            {/* Active Scope Badge */}
            <div className="flex items-center gap-2 px-1">
                <div className="size-2 rounded-full bg-primary animate-pulse" />
                <span className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em]">
                    Scope: <span className="text-primary">{scopeKey === 'global' ? 'Global' : scopeKey}</span>
                </span>
                <span className="text-[10px] font-black text-text-muted/50 uppercase tracking-widest ml-auto">
                    {searchQuery.trim() ? `${filteredPartners.length} of ${partners.length}` : partners.length} Partner{partners.length !== 1 ? 's' : ''}
                </span>
            </div>

            {/* Main Card */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl overflow-hidden relative group">
                {/* Decorative BG */}
                <div className="absolute -top-10 -right-10 opacity-[0.03] pointer-events-none group-hover:opacity-[0.06] transition-opacity duration-700">
                    <Truck className="size-64" />
                </div>

                <div className="relative z-10 space-y-8">
                    {/* Add New Partner */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 mb-1">
                            <Plus size={14} className="text-primary" />
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em]">Add New Partner</label>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3">
                            <input
                                type="text"
                                value={newPartner}
                                onChange={(e) => setNewPartner(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleAddPartner()}
                                placeholder="e.g. Foodpanda, Bykea, Local Rider..."
                                className="flex-1 bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main text-sm focus:border-primary outline-none transition-all font-bold placeholder:text-text-muted/40"
                            />
                            <button
                                onClick={handleAddPartner}
                                disabled={!newPartner.trim() || saving}
                                className="bg-primary text-black px-6 py-4 sm:px-8 rounded-2xl hover:scale-105 transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-primary/20 disabled:opacity-30 disabled:hover:scale-100"
                            >
                                {saving && !editingId ? (
                                    <Loader2 className="size-5 animate-spin" />
                                ) : (
                                    <Plus className="size-5" />
                                )}
                                <span className="text-[10px] font-black uppercase tracking-widest sm:hidden">{saving && !editingId ? 'Adding...' : 'Add Partner'}</span>
                            </button>
                        </div>
                    </div>

                    {/* Divider */}
                    <div className="border-t border-border-subtle" />

                    {/* Partners Grid */}
                    <div>
                        <div className="flex items-center gap-2 mb-5">
                            <Store size={14} className="text-primary" />
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em]">Active Partners</span>
                        </div>

                        {filteredPartners.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                                {filteredPartners.map((partner, index) => (
                                    <div
                                        key={partner.id}
                                        className="p-4 md:p-5 bg-surface-light border border-border-subtle rounded-2xl group/item hover:border-primary/40 transition-all animate-in fade-in slide-in-from-bottom-2 duration-500"
                                        style={{ animationDelay: `${index * 50}ms` }}
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                <div className="size-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                                    <Package size={16} className="text-primary" />
                                                </div>

                                                {editingId === partner.id ? (
                                                    <input
                                                        ref={editInputRef}
                                                        type="text"
                                                        value={editValue}
                                                        onChange={(e) => setEditValue(e.target.value)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') handleEditSave(partner.id);
                                                            if (e.key === 'Escape') cancelEditing();
                                                        }}
                                                        className="flex-1 min-w-0 bg-surface border border-primary rounded-lg px-3 py-1.5 text-xs md:text-sm font-black text-text-main outline-none uppercase tracking-wider"
                                                    />
                                                ) : (
                                                    <div className="flex flex-col min-w-0">
                                                        <span className={`text-xs md:text-sm font-black uppercase tracking-wider truncate ${!partner.isActive ? 'text-text-muted line-through opacity-50' : 'text-text-main'}`}>
                                                            {partner.name}
                                                        </span>
                                                        {!partner.isActive && (
                                                            <span className="text-[8px] font-black text-red-500 uppercase tracking-tighter">Inactive</span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-1 shrink-0 ml-2">
                                                <button
                                                    onClick={() => handleToggleActive(partner)}
                                                    disabled={saving}
                                                    className={`p-2 rounded-xl transition-all cursor-pointer ${partner.isActive ? 'text-green-500 hover:bg-green-500/10' : 'text-text-muted hover:bg-surface'}`}
                                                    title={partner.isActive ? "Deactivate" : "Activate"}
                                                >
                                                    <Check className={`size-3.5 ${!partner.isActive && 'opacity-20'}`} />
                                                </button>

                                                {editingId === partner.id ? (
                                                    <>
                                                        <button
                                                            onClick={() => handleEditSave(partner.id)}
                                                            disabled={saving}
                                                            className="text-green-500 hover:bg-green-500/10 p-2 rounded-xl transition-all cursor-pointer"
                                                            title="Save"
                                                        >
                                                            <Check className="size-4" />
                                                        </button>
                                                        <button
                                                            onClick={cancelEditing}
                                                            className="text-text-muted hover:bg-surface p-2 rounded-xl transition-all cursor-pointer"
                                                            title="Cancel"
                                                        >
                                                            <X className="size-4" />
                                                        </button>
                                                    </>
                                                ) : (
                                                    <>
                                                        <button
                                                            onClick={() => startEditing(partner)}
                                                            className="text-text-muted hover:text-primary transition-all p-2 cursor-pointer rounded-xl hover:bg-primary/10 opacity-0 group-hover/item:opacity-100"
                                                            title={`Edit ${partner.name}`}
                                                        >
                                                            <Pencil className="size-3.5" />
                                                        </button>
                                                        <button
                                                            onClick={() => setDeleteTarget(partner)}
                                                            className="text-text-muted hover:text-red-500 transition-all p-2 cursor-pointer rounded-xl hover:bg-red-500/10 opacity-0 group-hover/item:opacity-100"
                                                            title={`Remove ${partner.name}`}
                                                        >
                                                            <Trash2 className="size-3.5" />
                                                        </button>
                                                    </>
                                                )}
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
                            <div className="py-12 md:py-16 text-center bg-surface-light/50 rounded-2xl md:rounded-3xl border border-dashed border-border-subtle">
                                <div className="size-16 md:size-20 bg-surface border border-border-subtle rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-xl">
                                    <Truck className="size-8 md:size-10 text-text-muted/20" />
                                </div>
                                <h3 className="text-base md:text-lg font-black text-text-main uppercase tracking-tight mb-2">
                                    {searchQuery.trim() ? 'No Matches Found' : 'No Partners Added'}
                                </h3>
                                <p className="text-[10px] font-bold text-text-muted uppercase tracking-[0.15em] max-w-xs mx-auto leading-relaxed px-4">
                                    {searchQuery.trim()
                                        ? `No partners match "${searchQuery}". Try a different search.`
                                        : 'Add your first delivery partner for this branch.'}
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Info Note */}
            <div className="bg-primary/5 border border-primary/10 rounded-2xl md:rounded-3xl p-5 md:p-6 flex gap-4 items-start">
                <div className="p-2.5 bg-primary/10 rounded-xl text-primary shrink-0">
                    <Info size={18} />
                </div>
                <div className="min-w-0">
                    <h4 className="text-xs font-black text-text-main uppercase tracking-widest mb-1.5">How It Works</h4>
                    <p className="text-[11px] md:text-xs text-text-muted font-medium leading-relaxed">
                        Partners shown here belong to the branch selected in the <strong className="text-primary">header</strong>.
                        Switch branches from the header dropdown to manage partners for a different location.
                    </p>
                </div>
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
        </div>
    );
}
