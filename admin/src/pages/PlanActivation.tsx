import React, { useState, useEffect } from 'react';
import { usePlan } from '../context/PlanContext';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { doc, setDoc, addDoc, collection, serverTimestamp, Timestamp } from 'firebase/firestore';
import { 
    Calendar, 
    Infinity, 
    Lock, 
    Save, 
    RefreshCw, 
    AlertCircle,
    CheckCircle2,
    Settings2,
    Terminal,
    Key,
    Activity,
    ToggleRight,
    Database
} from 'lucide-react';
import { format } from 'date-fns';

const AVAILABLE_PERMISSIONS = [
    'analytics',
    'branches',
    'coupons',
    'customers',
    'dashboard',
    'deals',
    'dispatch',
    'display-settings',
    'expenses',
    'finance',
    'health',
    'inventory',
    'kitchen',
    'menu-managment',
    'order-taker',
    'orders',
    'receipt-settings',
    'settings',
    'staff',
    'suppliers',
    'tables',
    'tax-management',
    'delivery-partners'
];

export default function PlanActivation() {
    const { plan, refreshPlan, loading: planLoading } = usePlan();
    const { isDeveloper, role, businessId } = useAuth();
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const isSuperAdmin = role?.toLowerCase() === 'superadmin';

    // Form State
    const [formData, setFormData] = useState({
        businessId: '',
        planId: '',
        name: '',
        isLifetime: false,
        expiryDate: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        startDate: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        status: 'active' as 'active' | 'expired' | 'warning',
        allowedPermissions: [] as string[],
        maxBranches: 1,
        devNumber: '+92 000 0000000'
    });

    useEffect(() => {
        if (plan) {
            setFormData({
                businessId: plan.businessId || businessId || '',
                planId: plan.planId || '',
                name: plan.name || '',
                isLifetime: plan.isLifetime || false,
                expiryDate: plan.expiryDate ? format(plan.expiryDate.toDate(), "yyyy-MM-dd'T'HH:mm") : format(new Date(), "yyyy-MM-dd'T'HH:mm"),
                startDate: plan.startDate ? format(plan.startDate.toDate(), "yyyy-MM-dd'T'HH:mm") : format(new Date(), "yyyy-MM-dd'T'HH:mm"),
                status: plan.status || 'active',
                allowedPermissions: plan.allowedPermissions || [],
                maxBranches: plan.maxBranches || 1,
                devNumber: plan.devNumber || '+92 000 0000000'
            });
        }
    }, [plan, businessId]);

    if (!isDeveloper && !isSuperAdmin) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center animate-in fade-in duration-500">
                <div className="size-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500 mb-6 shadow-lg shadow-red-500/5">
                    <Lock size={32} strokeWidth={1.5} />
                </div>
                <h2 className="text-xl font-bold text-text-main uppercase tracking-tight mb-2">Access Restricted</h2>
                <p className="text-text-muted text-xs max-w-xs font-medium">
                    This terminal is only accessible by verified system developers with superadmin clearance.
                </p>
            </div>
        );
    }

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setSuccess(false);

        try {
            const updateData = {
                ...formData,
                expiryDate: Timestamp.fromDate(new Date(formData.expiryDate)),
                startDate: Timestamp.fromDate(new Date(formData.startDate)),
                updatedAt: serverTimestamp(),
                updatedBy: 'DevConsole'
            };

            // If we have an existing doc ID from the loaded plan, update it
            const existingDocId = plan?._docId;
            if (existingDocId) {
                await setDoc(doc(db, 'clientPlans', existingDocId), updateData, { merge: true });
            } else {
                // First time save — create new doc with auto-ID
                await addDoc(collection(db, 'clientPlans'), {
                    ...updateData,
                    createdAt: serverTimestamp(),
                });
            }

            // --- AUTO INITIALIZE/UPDATE clientConfigs COLLECTION ---
            if (formData.businessId) {
                const { getDocs, query, collection, where, limit, doc, setDoc } = await import('firebase/firestore');
                const configQ = query(
                    collection(db, 'clientConfigs'),
                    where('businessId', '==', formData.businessId),
                    limit(1)
                );
                const configSnap = await getDocs(configQ);
                let configRef;
                if (!configSnap.empty) {
                    configRef = doc(db, 'clientConfigs', configSnap.docs[0].id);
                } else {
                    configRef = doc(collection(db, 'clientConfigs'));
                }

                const configData = {
                    businessId: formData.businessId,
                    branding: {
                        restaurantName: formData.name || 'New Restaurant',
                        primaryColor: '#D4AF37'
                    },
                    features: {
                        onlinePayment: false,
                        loyaltyPoints: false,
                        tableOrdering: false,
                        advancedAnalytics: true,
                        inventoryManagement: true,
                        expenseTracking: true,
                        advancedAccounting: true,
                        marketplace: false
                    },
                    updatedAt: serverTimestamp()
                };

                await setDoc(configRef, configData, { merge: true });

                // Also update legacy settings/config for backward compatibility
                await setDoc(doc(db, 'settings', 'config'), configData, { merge: true });
            }

            await refreshPlan();
            setSuccess(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setTimeout(() => setSuccess(false), 5000);
        } catch (err: any) {
            setError(err.message || 'Operation Failed');
        } finally {
            setLoading(false);
        }
    };

    const togglePermission = (perm: string) => {
        setFormData(prev => ({
            ...prev,
            allowedPermissions: prev.allowedPermissions.includes(perm)
                ? prev.allowedPermissions.filter(p => p !== perm)
                : [...prev.allowedPermissions, perm]
        }));
    };

    const selectAllPermissions = () => {
        setFormData(prev => ({ ...prev, allowedPermissions: [...AVAILABLE_PERMISSIONS] }));
    };

    const deselectAllPermissions = () => {
        setFormData(prev => ({ ...prev, allowedPermissions: [] }));
    };

    return (
        <div className="max-w-7xl mx-auto p-4 md:p-6 lg:p-8 animate-in fade-in duration-500 shadow-2xl">
            {/* Minimal Header */}
            <div className="flex items-center justify-between gap-4 mb-6 pb-4 border-b border-border-subtle">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-sm">
                        <Terminal size={20} />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-base font-black text-text-main tracking-tight uppercase leading-none">Developer Terminal</h1>
                            <span className="px-1.5 py-0.5 rounded bg-text-main/5 border border-text-main/10 text-[9px] font-black text-text-muted uppercase tracking-tighter">v4.0.2</span>
                        </div>
                        <p className="text-[10px] text-text-muted font-bold mt-1 uppercase tracking-tight opacity-60">System Configuration & Feature Management</p>
                    </div>
                </div>
                
                <div className="flex items-center gap-2">
                    <div className="hidden sm:flex items-center gap-2 px-2 py-1 rounded bg-text-main/[0.02] border border-text-main/5">
                        <Activity size={10} className="text-green-500 animate-pulse" />
                        <span className="text-[9px] font-black text-text-muted uppercase tracking-tighter">Live Sync</span>
                    </div>
                    <button
                        onClick={refreshPlan}
                        disabled={planLoading || loading}
                        className="p-2 rounded-lg bg-surface-light border border-border-subtle text-text-muted hover:text-primary transition-all cursor-pointer group active:scale-95 shadow-sm"
                        title="Refresh Plan Configuration"
                    >
                        <RefreshCw size={16} className={`${planLoading ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left: Configuration Grid */}
                <div className="lg:col-span-8 space-y-6">
                    {/* Status & Alerts */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {success && (
                            <div className="sm:col-span-2 p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-500 text-xs font-bold flex items-center gap-3 animate-in slide-in-from-top-2">
                                <CheckCircle2 size={16} /> Configuration synced successfully.
                            </div>
                        )}
                        {error && (
                            <div className="sm:col-span-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold flex items-center gap-3 animate-in slide-in-from-top-2">
                                <AlertCircle size={16} /> {error}
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Plan Architecture Card */}
                        <div className="bg-surface border border-border-subtle rounded-2xl p-5 space-y-5 shadow-sm">
                            <div className="flex items-center gap-3 pb-3 border-b border-text-main/5">
                                <Settings2 size={16} className="text-primary" />
                                <h3 className="text-xs font-bold text-text-main uppercase tracking-wider">Core Architecture</h3>
                            </div>
                            
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold uppercase text-text-muted ml-1 tracking-widest text-primary/70">Business Unique ID</label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.businessId}
                                        onChange={e => setFormData({ ...formData, businessId: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                                        className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-lg text-xs font-medium text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/20"
                                        placeholder="e.g., ip-italian-pizza"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold uppercase text-text-muted ml-1 tracking-widest">Plan Unique ID</label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.planId}
                                        onChange={e => setFormData({ ...formData, planId: e.target.value })}
                                        className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-lg text-xs font-medium text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/20"
                                        placeholder="e.g., enterprise-platinum"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold uppercase text-text-muted ml-1 tracking-widest">Display Alias</label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-lg text-xs font-medium text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/20"
                                        placeholder="e.g., Annual Pro"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold uppercase text-text-muted ml-1 tracking-widest">Max Allowed Branches</label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={formData.maxBranches}
                                        onChange={e => setFormData({ ...formData, maxBranches: parseInt(e.target.value) || 1 })}
                                        className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-lg text-xs font-medium text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/20"
                                        placeholder="No. of branches"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold uppercase text-text-muted ml-1 tracking-widest text-primary/70">Support Contact (WA)</label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.devNumber}
                                        onChange={e => setFormData({ ...formData, devNumber: e.target.value })}
                                        className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-lg text-xs font-medium text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/20"
                                        placeholder="e.g., +92 300 1234567"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Lifecycle Card */}
                        <div className="bg-surface border border-border-subtle rounded-2xl p-5 space-y-5 shadow-sm">
                            <div className="flex items-center gap-3 pb-3 border-b border-text-main/5">
                                <Calendar size={16} className="text-secondary" />
                                <h3 className="text-xs font-bold text-text-main uppercase tracking-wider">Plan Lifecycle</h3>
                            </div>

                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold uppercase text-text-muted ml-1 tracking-widest text-green-500/70">Activation Date</label>
                                    <input
                                        type="datetime-local"
                                        required
                                        value={formData.startDate}
                                        onChange={e => setFormData({ ...formData, startDate: e.target.value })}
                                        className="w-full h-11 px-4 bg-surface-light border border-border-subtle rounded-lg text-xs font-medium text-text-main focus:border-primary/50 outline-none transition-all"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-bold uppercase text-text-muted ml-1 tracking-widest text-red-500/70">Termination Date</label>
                                    <input
                                        type="datetime-local"
                                        required={!formData.isLifetime}
                                        disabled={formData.isLifetime}
                                        value={formData.expiryDate}
                                        onChange={e => setFormData({ ...formData, expiryDate: e.target.value })}
                                        className={`w-full h-11 px-4 border rounded-lg text-xs font-medium transition-all ${formData.isLifetime ? 'bg-text-main/5 border-text-main/5 text-text-muted/30 cursor-not-allowed' : 'bg-surface-light border-border-subtle text-text-main focus:border-red-500/50'}`}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Operational Toggles */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button
                            type="button"
                            onClick={() => setFormData({ ...formData, isLifetime: !formData.isLifetime })}
                            className={`flex items-center justify-between px-5 py-4 rounded-xl border transition-all cursor-pointer active:scale-98 ${formData.isLifetime ? 'bg-secondary/10 border-secondary/30 text-secondary' : 'bg-surface border-border-subtle text-text-muted hover:border-text-main/20'}`}
                        >
                            <div className="flex items-center gap-3">
                                <Infinity size={18} />
                                <div className="text-left leading-none">
                                    <p className="text-[10px] font-black uppercase tracking-widest">Lifetime Mode</p>
                                    <p className="text-[9px] font-medium opacity-50 mt-1 uppercase">Unlimited access override</p>
                                </div>
                            </div>
                            <ToggleRight size={20} className={formData.isLifetime ? 'text-secondary' : 'opacity-10'} />
                        </button>

                        <div className="flex items-center justify-between px-5 py-4 bg-surface border border-border-subtle rounded-xl group focus-within:border-primary/40 transition-all">
                            <div className="flex items-center gap-3">
                                <Database size={18} className="text-primary/70" />
                                <div className="text-left leading-none">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Global Status</p>
                                    <select
                                        value={formData.status}
                                        onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                                        className="bg-transparent text-[10px] font-bold uppercase tracking-tighter text-text-main outline-none cursor-pointer mt-1"
                                    >
                                        <option value="active" className="bg-surface text-text-main">Operational</option>
                                        <option value="warning" className="bg-surface text-yellow-500 underline">Grace Period</option>
                                        <option value="expired" className="bg-surface text-red-500">Suspended</option>
                                    </select>
                                </div>
                            </div>
                            <div className={`size-2 rounded-full shadow-sm animate-pulse ${formData.status === 'active' ? 'bg-green-500' : formData.status === 'warning' ? 'bg-yellow-500' : 'bg-red-500'}`} />
                        </div>
                    </div>

                    {/* Footer Commit */}
                    <div className="pt-4 flex items-center justify-end border-t border-border-subtle mt-4">
                         <button
                            type="submit"
                            disabled={loading}
                            className={`flex items-center gap-3 px-8 py-3.5 rounded-xl bg-primary text-black font-bold uppercase text-[11px] tracking-widest transition-all hover:bg-primary/90 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-primary/10 cursor-pointer ${loading ? 'animate-pulse' : ''}`}
                        >
                            {loading ? <RefreshCw className="animate-spin" size={14} /> : <Save size={14} />}
                            Broadcast Configuration
                        </button>
                    </div>
                </div>

                {/* Right: Permission Matrix */}
                <div className="lg:col-span-4 flex flex-col h-full bg-surface border border-border-subtle rounded-2xl overflow-hidden shadow-xl">
                    <div className="p-5 border-b border-text-main/5 bg-text-main/[0.02] space-y-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Key size={14} className="text-primary/70" />
                                <h3 className="text-xs font-bold text-text-main uppercase tracking-widest">Feature Locks</h3>
                            </div>
                            <span className="text-[9px] font-black text-text-muted bg-text-main/5 px-2 py-0.5 rounded uppercase tracking-tighter">
                                {formData.allowedPermissions.length}/{AVAILABLE_PERMISSIONS.length}
                            </span>
                        </div>
                        
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={selectAllPermissions}
                                className="flex-1 py-2 px-3 rounded-lg bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-tighter hover:bg-primary/20 transition-all cursor-pointer active:scale-95"
                            >
                                Select All
                            </button>
                            <button
                                type="button"
                                onClick={deselectAllPermissions}
                                className="flex-1 py-2 px-3 rounded-lg bg-text-main/5 border border-text-main/10 text-text-muted text-[10px] font-black uppercase tracking-tighter hover:bg-text-main/10 transition-all cursor-pointer active:scale-95"
                            >
                                Deselect All
                            </button>
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[520px] scrollbar-thin scrollbar-thumb-text-main/10">
                        {AVAILABLE_PERMISSIONS.map(perm => {
                            const isSelected = formData.allowedPermissions.includes(perm);
                            return (
                                <button
                                    key={perm}
                                    type="button"
                                    onClick={() => togglePermission(perm)}
                                    className={`w-full group flex items-center justify-between p-3 rounded-lg border transition-all duration-200 cursor-pointer ${isSelected ? 'bg-primary/5 border-primary/20 text-primary shadow-[inset_0_0_20px_rgba(var(--primary),0.02)]' : 'bg-transparent border-transparent text-text-muted hover:bg-text-main/[0.02] hover:border-text-main/10'}`}
                                >
                                    <span className="text-[10px] font-bold uppercase tracking-tight">{perm.replace('-', ' ')}</span>
                                    <div className={`size-4 rounded border transition-all flex items-center justify-center ${isSelected ? 'bg-primary border-primary text-black' : 'border-text-main/10 group-hover:border-text-main/30'}`}>
                                        {isSelected && <CheckCircle2 size={10} strokeWidth={4} />}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    <div className="p-4 bg-text-main/[0.02] border-t border-text-main/5">
                        <p className="text-[9px] text-text-muted font-medium text-center italic tracking-tight leading-relaxed opacity-40">
                            * Changes apply to all active branches immediately.
                        </p>
                    </div>
                </div>
            </form>
        </div>
    );
}
