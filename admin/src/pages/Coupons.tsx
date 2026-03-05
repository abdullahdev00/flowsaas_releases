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
    where
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { Plus, Ticket, RotateCcw, Edit2, Trash2, CheckCircle2, PauseCircle, X, Zap, Globe, Store } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMenuStore } from '../store/useMenuStore';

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
}

export default function Coupons() {
    const { searchQuery } = useSearch();
    const { activeBranchId } = useAuth();
    const [coupons, setCoupons] = useState<Coupon[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);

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

    useEffect(() => {
        syncMenu('coupons-page', activeBranchId);

        const q = query(collection(db, 'coupons'), orderBy('createdAt', 'desc'));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const allData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Coupon[];

            const filtered = activeBranchId && activeBranchId !== 'all'
                ? allData.filter((c: any) =>
                    c.branchId === activeBranchId ||
                    (c.branchIds && Array.isArray(c.branchIds) && (c.branchIds.includes(activeBranchId) || c.branchIds.includes('all')))
                )
                : allData;

            setCoupons(filtered);
            setLoading(false);
        }, (err) => {
            console.error("Firestore error:", err);
            setLoading(false);
        });

        return () => {
            unsubscribe();
            unsyncMenu('coupons-page');
        };
    }, [activeBranchId, syncMenu, unsyncMenu]);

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
            if (confirmModal.type === 'delete') {
                await deleteDoc(doc(db, 'coupons', confirmModal.couponId));
            } else if (confirmModal.type === 'toggle') {
                await updateDoc(doc(db, 'coupons', confirmModal.couponId), {
                    isActive: !confirmModal.currentStatus
                });
            } else if (confirmModal.type === 'restart') {
                await updateDoc(doc(db, 'coupons', confirmModal.couponId), {
                    usedCount: 0
                });
            }
            setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
            console.error("Action error:", err);
            alert("Failed to perform action.");
        } finally {
            setIsActionLoading(false);
        }
    };

    return (
        <div className="space-y-6 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
                <div className="space-y-0.5">
                    <h1 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tight">Promo & Coupons</h1>
                    <p className="text-text-muted text-[10px] md:text-xs font-bold uppercase tracking-widest opacity-60">Manage offers and promo codes</p>
                </div>
                <button
                    onClick={() => {
                        setEditingCoupon(null);
                        setIsModalOpen(true);
                    }}
                    className="flex items-center justify-center gap-2 bg-primary text-black px-6 py-3 rounded-full font-black text-xs uppercase tracking-widest shadow-xl shadow-primary/10 hover:shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer w-full md:w-auto"
                >
                    <Plus size={16} strokeWidth={3} />
                    Create Campaign
                </button>
            </div>

            {/* Coupons Grid */}
            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {[...Array(3)].map((_, i) => (
                        <div key={i} className="bg-surface h-56 rounded-[2rem] border border-white/5 animate-pulse"></div>
                    ))}
                </div>
            ) : filteredCoupons.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 bg-surface rounded-[2.5rem] border border-border-subtle space-y-4 shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-20"></div>
                    <div className="size-20 rounded-full bg-surface-light flex items-center justify-center text-text-muted">
                        <Ticket size={40} strokeWidth={1.5} />
                    </div>
                    <div className="text-center">
                        <h3 className="text-xl font-black text-text-main uppercase tracking-tight">No Active Campaigns</h3>
                        <p className="text-text-muted text-sm max-w-xs mx-auto italic">Start a new discount offer to boost your sales velocity.</p>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 pb-10">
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
        <div className={`group relative bg-surface border rounded-[2rem] p-6 transition-all duration-300 hover:border-primary/40 flex flex-col gap-5 overflow-hidden shadow-2xl ${!coupon.isActive ? 'border-border-subtle opacity-70 grayscale' : 'border-border-subtle'}`}>
            {/* Design accents */}
            <div className={`absolute -top-10 -right-10 size-40 blur-[100px] opacity-10 pointer-events-none ${isFreeItem ? 'bg-orange-500' : 'bg-primary'}`}></div>

            <div className="flex justify-between items-start z-10">
                <div className="space-y-1.5">
                    <div className="flex items-center gap-3">
                        <h3 className="text-2xl font-black text-text-main tracking-[0.2em] uppercase font-mono">{coupon.code}</h3>
                        {!coupon.isActive && <span className="text-[8px] bg-red-500/10 text-red-500 px-2 py-0.5 rounded-lg border border-red-500/20 font-black uppercase">PAUSED</span>}
                    </div>
                    <div className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full border border-border-subtle inline-block ${isFreeItem ? 'text-orange-500 bg-orange-500/5' : 'text-primary bg-primary/5'}`}>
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
                <div className="flex items-center gap-2">
                    <button onClick={() => onRestart(coupon.id)} title="Restart Campaign" className="size-8 rounded-xl bg-orange-500/5 border border-orange-500/10 hover:bg-orange-500/20 text-orange-500 transition-all cursor-pointer flex items-center justify-center">
                        <RotateCcw size={14} />
                    </button>
                    <button onClick={() => onEdit(coupon)} className="size-8 rounded-xl bg-surface-lighter border border-border-subtle hover:bg-surface-light hover:text-primary transition-all cursor-pointer flex items-center justify-center">
                        <Edit2 size={14} />
                    </button>
                    <button onClick={() => onDelete(coupon.id)} className="size-8 rounded-xl bg-surface-lighter border border-border-subtle hover:bg-red-500/10 hover:text-red-500 transition-all cursor-pointer flex items-center justify-center">
                        <Trash2 size={14} />
                    </button>
                </div>
            </div>

            <div className="space-y-4 flex-1 z-10">
                <div className="p-4 bg-surface-lighter rounded-2xl border border-border-subtle relative overflow-hidden group/info shadow-sm">
                    <div className="absolute top-0 left-0 w-1 h-full bg-text-main opacity-5 group-hover/info:opacity-20 transition-opacity"></div>
                    <p className="text-xs text-text-muted leading-relaxed font-medium italic">
                        {isFreeItem
                            ? `Unlock ${coupon.freeItems?.length || 1} exclusive item(s) for free on qualifying purchases!`
                            : `Enjoy ${coupon.type === 'percentage' ? coupon.value + '%' : coupon.value} reduction on orders above ${coupon.minOrderAmount}.`
                        }
                    </p>
                </div>

                {isFreeItem && coupon.freeItems && (
                    <div className="flex flex-wrap gap-2.5 pt-1">
                        {coupon.freeItems.map((item, idx) => (
                            <div key={idx} title={item.title} className="size-10 rounded-xl border border-white/10 overflow-hidden bg-dark shadow-lg ring-2 ring-transparent hover:ring-primary/40 transition-all">
                                <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                            </div>
                        ))}
                    </div>
                )}

                <div className="grid grid-cols-2 gap-4 mt-2">
                    <div className="bg-surface-lighter p-3 rounded-2xl border border-border-subtle shadow-sm">
                        <span className="text-[8px] text-text-muted font-black uppercase tracking-widest block mb-1">Total Redeemed</span>
                        <div className="flex items-end gap-1.5">
                            <span className="text-lg font-black text-text-main leading-none">{coupon.usedCount}</span>
                            <span className="text-[10px] text-text-muted/60 font-black leading-none mb-0.5">/ {coupon.usageLimit}</span>
                        </div>
                    </div>
                    <div className="bg-surface-lighter p-3 rounded-2xl border border-border-subtle shadow-sm">
                        <span className="text-[8px] text-text-muted font-black uppercase tracking-widest block mb-1">Status</span>
                        <div className="flex items-center gap-1.5">
                            <span className={`text-sm ${coupon.isActive ? 'text-green-500' : 'text-red-500'}`}>
                                {coupon.isActive ? <CheckCircle2 size={16} /> : <PauseCircle size={16} />}
                            </span>
                            <span className="text-[10px] font-black text-text-main uppercase tracking-widest">{coupon.isActive ? 'Active' : 'Offline'}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="pt-5 border-t border-border-subtle flex items-center justify-between z-10">
                <div className="flex items-center gap-3 group/toggle">
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={coupon.isActive}
                            onChange={() => onToggle(coupon.id, coupon.isActive)}
                        />
                        <div className="w-9 h-5 bg-surface-lighter rounded-full peer peer-checked:bg-primary/20 transition-all border border-border-subtle peer-checked:border-primary/30 after:content-[''] after:absolute after:top-[4px] after:left-[4px] after:size-3 after:bg-gray-400 dark:after:bg-gray-600 after:rounded-full after:transition-all peer-checked:after:translate-x-4 peer-checked:after:bg-primary"></div>
                    </label>
                    <span className={`text-[9px] font-black uppercase tracking-widest ${coupon.isActive ? 'text-primary' : 'text-text-muted italic'}`}>
                        {coupon.isActive ? 'Live Mode' : 'Campaign Paused'}
                    </span>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/5 rounded-full border border-primary/20 shadow-sm">
                    <CheckCircle2 size={12} className="text-primary" />
                    <span className="text-[9px] font-black text-primary uppercase tracking-widest">Verified Offer</span>
                </div>
            </div>
        </div>
    );
}

function CouponModal({ editingCoupon, onClose }: { editingCoupon: any, onClose: () => void }) {
    const { activeBranchId, role, branchAccess } = useAuth();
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

    useEffect(() => {
        const fetchProducts = async () => {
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
            const dataToSave = { ...formData };
            delete (dataToSave as any).showOnAllBranches;

            if (formData.showOnAllBranches) {
                dataToSave.branchIds = ['all'];
            }

            if (dataToSave.branchIds.length === 0) {
                alert("Please select at least one branch for this campaign.");
                setLoading(false);
                return;
            }

            const data = {
                ...dataToSave,
                code: formData.code.toUpperCase().replace(/\s/g, ''),
                updatedAt: serverTimestamp()
            };

            if (editingCoupon) {
                await updateDoc(doc(db, 'coupons', editingCoupon.id), data);
            } else {
                await addDoc(collection(db, 'coupons'), {
                    ...data,
                    usedCount: 0,
                    createdAt: serverTimestamp()
                });
            }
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
            <div className="relative bg-surface border border-border-subtle w-full max-w-xl rounded-[2.5rem] p-6 md:p-10 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                {/* Modal Glow */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-1 bg-primary blur-xl opacity-30"></div>

                <h2 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tighter mb-8 bg-gradient-to-r from-primary to-text-main bg-clip-text text-transparent">
                    {editingCoupon ? 'Edit Campaign' : 'New Campaign'}
                </h2>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Promo Code</label>
                            <input
                                required
                                className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-4 px-5 text-text-main font-mono font-black text-lg focus:ring-2 focus:ring-primary/50 focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/30"
                                value={formData.code}
                                onChange={e => setFormData({ ...formData, code: e.target.value })}
                                placeholder="SUPERSAVE"
                            />
                        </div>
                        <div className="space-y-2.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Offer Type</label>
                            <select
                                className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-4 px-5 text-text-main font-black text-xs uppercase tracking-widest focus:ring-2 focus:ring-primary/50 focus:border-primary/50 outline-none transition-all appearance-none cursor-pointer"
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
                    <div className="space-y-4 p-5 bg-surface-lighter rounded-3xl border border-border-subtle">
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
                                        onChange={e => setFormData({ ...formData, showOnAllBranches: e.target.checked })}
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
                                        <label key={b.id} className={`flex items-center gap-2 p-3 bg-surface border rounded-2xl cursor-pointer hover:border-primary/50 transition-all ${formData.branchIds.includes(b.id) ? 'border-primary bg-primary/5' : 'border-border-subtle'} `}>
                                            <input
                                                type="checkbox"
                                                className="sr-only"
                                                checked={formData.branchIds.includes(b.id)}
                                                onChange={(e) => {
                                                    const newIds = e.target.checked
                                                        ? [...formData.branchIds, b.id]
                                                        : formData.branchIds.filter(id => id !== b.id);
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
                        <div className="space-y-5 bg-surface-light p-5 md:p-6 rounded-[2rem] border border-border-subtle shadow-inner">
                            <div className="space-y-3">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Add Free Items</label>
                                <select
                                    className="w-full bg-surface border border-border-subtle rounded-2xl py-4 px-5 text-text-main text-xs font-black uppercase tracking-widest focus:ring-2 focus:ring-primary/50 outline-none transition-all appearance-none cursor-pointer"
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
                                <div className="space-y-3 p-4 bg-primary/5 rounded-2xl border border-primary/20 animate-in slide-in-from-top-2">
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-[10px] font-black text-primary uppercase tracking-widest ml-1">Select Variant</label>
                                        <button onClick={() => setSelectedProductForVariant(null)} className="text-text-muted hover:text-text-main transition-colors">
                                            <X size={14} />
                                        </button>
                                    </div>
                                    <select
                                        className="w-full bg-surface border border-primary/30 rounded-2xl py-4 px-5 text-text-main text-xs font-black uppercase tracking-widest focus:ring-2 focus:ring-primary/50 outline-none transition-all appearance-none cursor-pointer"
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

                            <div className="space-y-2 max-h-40 overflow-y-auto no-scrollbar pr-1">
                                {formData.freeItems.map((item: any, idx: number) => (
                                    <div key={item.id} className="flex items-center justify-between bg-surface p-3 rounded-2xl border border-border-subtle group hover:border-primary/20 transition-all shadow-sm">
                                        <div className="flex items-center gap-3">
                                            <div className="size-10 rounded-xl border border-border-subtle overflow-hidden bg-black shadow-lg">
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
                                            className="size-8 rounded-xl bg-surface-lighter text-text-muted hover:text-red-500 transition-all cursor-pointer flex items-center justify-center border border-border-subtle hover:border-red-500/30"
                                        >
                                            <X size={14} />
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
                        <div className="space-y-2.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Discount Amount</label>
                            <div className="relative">
                                <span className="absolute left-5 top-1/2 -translate-y-1/2 text-primary font-black text-lg">
                                    {formData.type === 'percentage' ? '%' : ''}
                                </span>
                                <input
                                    required
                                    type="number"
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-4 pl-12 pr-5 text-text-main font-black text-lg focus:ring-2 focus:ring-primary/50 outline-none transition-all placeholder:text-text-muted/30"
                                    value={formData.value}
                                    onChange={e => setFormData({ ...formData, value: parseFloat(e.target.value) })}
                                />
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Min Order Amount</label>
                            <input
                                required
                                type="number"
                                className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-4 px-5 text-text-main font-black text-lg focus:ring-2 focus:ring-primary/50 outline-none transition-all"
                                value={formData.minOrderAmount}
                                onChange={e => setFormData({ ...formData, minOrderAmount: parseFloat(e.target.value) })}
                            />
                        </div>
                        <div className="space-y-2.5">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Usage Limit</label>
                            <input
                                required
                                type="number"
                                className="w-full bg-surface-lighter border border-border-subtle rounded-2xl py-4 px-5 text-text-main font-black text-lg focus:ring-2 focus:ring-primary/50 outline-none transition-all"
                                value={formData.usageLimit}
                                onChange={e => setFormData({ ...formData, usageLimit: parseInt(e.target.value) })}
                            />
                        </div>
                    </div>

                    <div className="flex flex-col md:flex-row gap-4 pt-6">
                        <button type="button" onClick={onClose} className="flex-1 py-4.5 rounded-full border border-border-subtle text-text-muted font-black hover:bg-surface-lighter transition-all uppercase tracking-[0.2em] text-[10px] order-2 md:order-1 outline-none cursor-pointer">Cancel</button>
                        <button type="submit" disabled={loading} className="flex-[1.5] py-4.5 bg-primary text-black font-black rounded-full shadow-[0_0_30px_rgba(var(--primary-rgb),0.2)] hover:shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all uppercase tracking-[0.2em] text-[10px] flex items-center justify-center gap-3 order-1 md:order-2 outline-none cursor-pointer">
                            {loading ? <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin"></div> : <Zap size={16} strokeWidth={3} />}
                            {editingCoupon ? 'Update Campaign' : 'Create Campaign'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
