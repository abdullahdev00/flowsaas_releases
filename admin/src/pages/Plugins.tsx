import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { doc, updateDoc, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useBranchStore } from '../store/useBranchStore';
import {
    ShieldAlert,
    QrCode,
    CheckCircle2,
    X,
    Lock,
    Sparkles,
    Loader2,
    CreditCard,
    ArrowRight,
    Star,
    Zap,
    ChevronDown
} from 'lucide-react';

interface Plugin {
    id: string;
    title: string;
    tagline: string;
    description: string;
    price: number;
    icon: React.ReactNode;
    features: string[];
    badge?: string;
    colorFrom: string;
    colorTo: string;
    textColor: string;
    bgAccent: string;
}

const pluginsList: Plugin[] = [
    {
        id: 'advancedSecurity',
        title: 'Advanced Security & Audit',
        tagline: 'Full cashier accountability',
        description: 'Complete order modification history with cashier-level accountability. Track every item change, quantity adjustment, and cancellation — with timestamps and staff attribution.',
        price: 500,
        icon: <ShieldAlert size={28} />,
        features: [
            'Cashier-level edit history logging',
            'Quantity change logs (+ / - details)',
            'Visual timeline: who edited, what & when',
            'Canceled & voided item verification',
        ],
        badge: 'Most Popular',
        colorFrom: 'from-amber-500',
        colorTo: 'to-orange-600',
        textColor: 'text-amber-500',
        bgAccent: 'bg-amber-500/10 border-amber-500/20',
    },
    {
        id: 'receiptQrPayment',
        title: 'QR Code Payments',
        tagline: 'Contactless bill settlement',
        description: 'Print dynamic payment QR codes directly on customer receipts. Customers pay instantly via their banking app — no change handling, no delays, no discrepancies.',
        price: 500,
        icon: <QrCode size={28} />,
        features: [
            'Dynamic QR code on customer receipt',
            'Exact amount encoded inside QR',
            'Instant walk-in & table checkout',
            'Eliminates cash register discrepancies',
        ],
        colorFrom: 'from-blue-500',
        colorTo: 'to-indigo-600',
        textColor: 'text-blue-400',
        bgAccent: 'bg-blue-500/10 border-blue-500/20',
    },
];

interface CheckoutState {
    isOpen: boolean;
    plugin: Plugin | null;
    selectedBranchId: string;
    isLoading: boolean;
    isDone: boolean;
}

export default function Plugins() {
    const { businessId, isFirebaseLegacy } = useAuth();
    const { branches, sync, unsync } = useBranchStore();

    // Track features per branch (map of branchId -> features object)
    const [allBranchFeatures, setAllBranchFeatures] = useState<Record<string, Record<string, boolean>>>({});

    const [checkout, setCheckout] = useState<CheckoutState>({
        isOpen: false,
        plugin: null,
        selectedBranchId: '',
        isLoading: false,
        isDone: false,
    });

    useEffect(() => {
        sync('plugins_page', businessId, isFirebaseLegacy);
        return () => unsync('plugins_page');
    }, [businessId, isFirebaseLegacy]);

    // Set default branch on first load
    useEffect(() => {
        if (branches.length > 0 && !checkout.selectedBranchId) {
            setCheckout(prev => ({ ...prev, selectedBranchId: branches[0].id }));
        }
    }, [branches]);

    // Listen to features for all branches simultaneously
    useEffect(() => {
        if (branches.length === 0) return;
        const unsubs = branches.map(branch => {
            return onSnapshot(doc(db, 'branches', branch.id), (snap) => {
                if (snap.exists()) {
                    const data = snap.data();
                    setAllBranchFeatures(prev => ({
                        ...prev,
                        [branch.id]: data.features || {},
                    }));
                }
            });
        });
        return () => unsubs.forEach(u => u());
    }, [branches]);

    const handleUnlockClick = (plugin: Plugin) => {
        setCheckout(prev => ({
            ...prev,
            isOpen: true,
            plugin,
            isLoading: false,
            isDone: false,
            selectedBranchId: prev.selectedBranchId || (branches[0]?.id ?? ''),
        }));
    };

    const handleConfirmUnlock = async () => {
        if (!checkout.selectedBranchId || !checkout.plugin) return;
        setCheckout(prev => ({ ...prev, isLoading: true }));
        try {
            const branchRef = doc(db, 'branches', checkout.selectedBranchId);
            await updateDoc(branchRef, {
                [`features.${checkout.plugin.id}`]: true,
            });
            setCheckout(prev => ({ ...prev, isLoading: false, isDone: true }));
            setTimeout(() => {
                setCheckout(prev => ({ ...prev, isOpen: false, isDone: false }));
            }, 1800);
        } catch (error) {
            console.error('Error unlocking plugin:', error);
            setCheckout(prev => ({ ...prev, isLoading: false }));
        }
    };

    const selectedBranchFeatures = allBranchFeatures[checkout.selectedBranchId] || {};
    const isSelectedPluginActive = checkout.plugin ? !!selectedBranchFeatures[checkout.plugin.id] : false;

    // Count how many branches have each plugin active
    const getActiveCount = (pluginId: string) =>
        Object.values(allBranchFeatures).filter(f => !!f[pluginId]).length;

    return (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-16">

            {/* Header */}
            <div className="relative overflow-hidden rounded-2xl bg-surface border border-border-subtle px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {/* Glow */}
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent pointer-events-none" />
                <div className="absolute -right-10 -top-10 w-52 h-52 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

                <div className="z-10 space-y-1">
                    <div className="flex items-center gap-2">
                        <Sparkles size={13} className="text-primary animate-pulse" />
                        <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary">Plugin Store</span>
                    </div>
                    <h1 className="text-xl font-black text-text-main uppercase tracking-tight">
                        Extend Your POS
                    </h1>
                    <p className="text-[11px] text-text-muted font-medium max-w-md">
                        Add powerful capabilities to specific branches. Pay only for what each location needs.
                    </p>
                </div>

                <div className="z-10 flex items-center gap-2 shrink-0 bg-surface-light border border-border-subtle rounded-xl px-4 py-2.5">
                    <Star size={12} className="text-primary fill-primary" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-text-main">
                        PKR 500 / branch / month
                    </span>
                </div>
            </div>

            {/* Plugin Cards Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {pluginsList.map((plugin) => {
                    const activeCount = getActiveCount(plugin.id);
                    const totalBranches = branches.length;
                    const anyActive = activeCount > 0;

                    return (
                        <div
                            key={plugin.id}
                            className="relative bg-surface border border-border-subtle rounded-2xl overflow-hidden flex flex-col hover:border-border-strong transition-all duration-200 group"
                        >
                            {/* Top gradient bar */}
                            <div className={`h-px bg-gradient-to-r ${plugin.colorFrom} ${plugin.colorTo} opacity-60`} />

                            {/* Card Body */}
                            <div className="p-5 flex flex-col gap-4 flex-1">

                                {/* Top row: icon + title + badge */}
                                <div className="flex items-start gap-4">
                                    <div className={`shrink-0 size-12 rounded-xl flex items-center justify-center border ${plugin.bgAccent} ${plugin.textColor}`}>
                                        {plugin.icon}
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h2 className="text-sm font-black text-text-main uppercase tracking-tight leading-tight">
                                                {plugin.title}
                                            </h2>
                                            {plugin.badge && (
                                                <span className="px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[8px] font-black uppercase tracking-wider">
                                                    {plugin.badge}
                                                </span>
                                            )}
                                        </div>
                                        <p className={`text-[10px] font-bold mt-0.5 ${plugin.textColor} opacity-80`}>
                                            {plugin.tagline}
                                        </p>
                                    </div>

                                    {/* Price badge */}
                                    <div className="shrink-0 text-right">
                                        <p className="text-base font-black text-text-main">500</p>
                                        <p className="text-[8px] font-bold text-text-muted uppercase tracking-wider">PKR/mo</p>
                                    </div>
                                </div>

                                {/* Description */}
                                <p className="text-[11px] text-text-muted font-medium leading-relaxed">
                                    {plugin.description}
                                </p>

                                {/* Features list */}
                                <ul className="space-y-1.5">
                                    {plugin.features.map((f, i) => (
                                        <li key={i} className="flex items-center gap-2 text-[11px] text-text-main font-semibold">
                                            <Zap size={10} className={`${plugin.textColor} shrink-0`} />
                                            {f}
                                        </li>
                                    ))}
                                </ul>

                                {/* Branch Status row */}
                                {totalBranches > 0 && (
                                    <div className="flex items-center gap-2 pt-1 border-t border-border-subtle/50">
                                        <div className={`flex items-center gap-1.5 text-[9px] font-black uppercase tracking-wider ${anyActive ? 'text-green-500' : 'text-text-muted'}`}>
                                            {anyActive ? (
                                                <>
                                                    <CheckCircle2 size={10} />
                                                    Active on {activeCount}/{totalBranches} branch{activeCount !== 1 ? 'es' : ''}
                                                </>
                                            ) : (
                                                <>
                                                    <Lock size={10} />
                                                    Not active on any branch
                                                </>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* CTA Button */}
                                <button
                                    onClick={() => handleUnlockClick(plugin)}
                                    className="mt-auto w-full flex items-center justify-center gap-2 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all duration-150 active:scale-[0.98] cursor-pointer bg-surface-light border border-border-subtle hover:border-primary/30 hover:bg-primary/5 text-text-main group-hover:border-primary/20"
                                >
                                    <Lock size={11} className="text-text-muted" />
                                    <span>Manage Plugin</span>
                                    <ArrowRight size={11} className="text-text-muted" />
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Info footer */}
            <p className="text-center text-[10px] text-text-muted font-medium opacity-60">
                All plugins are billed per branch · Contact support to manage subscriptions
            </p>

            {/* Checkout / Branch Unlock Modal */}
            {checkout.isOpen && checkout.plugin && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
                        onClick={() => !checkout.isLoading && !checkout.isDone && setCheckout(prev => ({ ...prev, isOpen: false }))}
                    />

                    <div className="relative bg-surface border border-border-subtle w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">

                        {/* Done screen */}
                        {checkout.isDone ? (
                            <div className="p-8 flex flex-col items-center gap-4 text-center">
                                <div className="size-16 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center animate-in zoom-in-50 duration-300">
                                    <CheckCircle2 size={32} className="text-green-500" />
                                </div>
                                <div>
                                    <p className="text-sm font-black text-text-main uppercase tracking-tight">Plugin Activated!</p>
                                    <p className="text-[10px] text-text-muted font-medium mt-1">
                                        {checkout.plugin.title} is now active on{' '}
                                        <span className="text-primary font-black">
                                            {branches.find(b => b.id === checkout.selectedBranchId)?.name}
                                        </span>
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <>
                                {/* Header */}
                                <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`size-9 rounded-lg flex items-center justify-center border ${checkout.plugin.bgAccent} ${checkout.plugin.textColor}`}>
                                            {checkout.plugin.icon}
                                        </div>
                                        <div>
                                            <p className="text-[11px] font-black text-text-main uppercase tracking-tight">{checkout.plugin.title}</p>
                                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-wider">Unlock for branch</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => setCheckout(prev => ({ ...prev, isOpen: false }))}
                                        disabled={checkout.isLoading}
                                        className="size-7 flex items-center justify-center rounded-full hover:bg-surface-lighter text-text-muted transition-colors cursor-pointer disabled:opacity-40"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>

                                {/* Body */}
                                <div className="p-5 space-y-4">
                                    {/* Branch selector */}
                                    <div className="space-y-1.5">
                                        <label className="text-[9px] font-black uppercase tracking-widest text-text-muted block">
                                            Select Branch
                                        </label>
                                        <div className="relative">
                                            <select
                                                value={checkout.selectedBranchId}
                                                onChange={(e) => setCheckout(prev => ({ ...prev, selectedBranchId: e.target.value }))}
                                                className="w-full appearance-none bg-surface-light border border-border-subtle rounded-xl px-4 py-2.5 text-xs font-black text-text-main uppercase tracking-tight outline-none cursor-pointer pr-8"
                                            >
                                                {branches.map(b => (
                                                    <option key={b.id} value={b.id} className="bg-surface text-text-main normal-case font-normal">
                                                        {b.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
                                        </div>

                                        {/* Already active warning */}
                                        {isSelectedPluginActive && (
                                            <div className="flex items-center gap-1.5 text-green-500 text-[9px] font-black uppercase tracking-wider mt-1">
                                                <CheckCircle2 size={10} />
                                                Already active on this branch
                                            </div>
                                        )}
                                    </div>

                                    {/* Price summary */}
                                    <div className="bg-surface-light border border-border-subtle rounded-xl p-3.5 flex justify-between items-center">
                                        <div>
                                            <p className="text-[10px] font-black text-text-main uppercase">Monthly Subscription</p>
                                            <p className="text-[9px] text-text-muted font-medium mt-0.5">
                                                Per branch · Recurring
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-base font-black text-text-main">PKR 500</p>
                                            <p className="text-[8px] text-text-muted uppercase tracking-wider">/ month</p>
                                        </div>
                                    </div>

                                    {/* QR stunt */}
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-text-muted">
                                            <CreditCard size={12} className={checkout.plugin.textColor} />
                                            <span>Scan to pay & activate</span>
                                        </div>
                                        <div className="bg-white rounded-xl p-4 flex flex-col items-center gap-2 max-w-[140px] mx-auto">
                                            <div className="relative size-[100px] bg-gray-100 rounded-lg border-2 border-gray-900 flex items-center justify-center overflow-hidden">
                                                <div className="grid grid-cols-5 gap-[3px] p-1.5">
                                                    {[...Array(25)].map((_, i) => (
                                                        <div
                                                            key={i}
                                                            className={`size-[14px] rounded-[2px] ${[0,1,2,5,10,14,15,16,20,24,23,22].includes(i) ? 'bg-gray-900' : 'bg-gray-200'}`}
                                                        />
                                                    ))}
                                                </div>
                                            </div>
                                            <span className="text-[7px] text-gray-700 font-bold uppercase tracking-wider">TechDine Pay</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Footer */}
                                <div className="px-5 py-4 border-t border-border-subtle flex gap-2.5">
                                    <button
                                        onClick={() => setCheckout(prev => ({ ...prev, isOpen: false }))}
                                        disabled={checkout.isLoading}
                                        className="flex-1 py-2.5 rounded-xl border border-border-subtle bg-surface-light hover:bg-surface-lighter text-[10px] font-black uppercase tracking-wider text-text-main transition-colors cursor-pointer disabled:opacity-40"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleConfirmUnlock}
                                        disabled={checkout.isLoading || isSelectedPluginActive}
                                        className="flex-1 py-2.5 rounded-xl bg-primary text-black font-black uppercase text-[10px] tracking-widest hover:opacity-90 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                        {checkout.isLoading ? (
                                            <>
                                                <Loader2 size={12} className="animate-spin" />
                                                <span>Processing</span>
                                            </>
                                        ) : isSelectedPluginActive ? (
                                            <>
                                                <CheckCircle2 size={12} />
                                                <span>Active</span>
                                            </>
                                        ) : (
                                            <>
                                                <span>Unlock Demo</span>
                                                <ArrowRight size={12} />
                                            </>
                                        )}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
