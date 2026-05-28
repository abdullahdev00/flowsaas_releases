import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useBranchStore } from '../store/useBranchStore';
import { usePlan } from '../context/PlanContext';
import {
    ShieldAlert,
    QrCode,
    CheckCircle2,
    X,
    Lock,
    Sparkles,
    Star,
    Zap,
    MessageCircle,
    Phone,
    HelpCircle,
    ArrowRight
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
    const { plan } = usePlan();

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

    const getWhatsAppUrl = (num: string) => {
        let clean = num.replace(/\D/g, '');
        if (clean.startsWith('0')) {
            clean = '92' + clean.slice(1);
        }
        return `https://wa.me/${clean}`;
    };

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
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div
                        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
                        onClick={() => setCheckout(prev => ({ ...prev, isOpen: false }))}
                    />

                    <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
                        {/* Header */}
                        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className={`size-9 rounded-lg flex items-center justify-center border ${checkout.plugin.bgAccent} ${checkout.plugin.textColor}`}>
                                    {checkout.plugin.icon}
                                </div>
                                <div>
                                    <p className="text-[11px] font-black text-text-main uppercase tracking-tight">{checkout.plugin.title}</p>
                                    <p className="text-[9px] text-text-muted font-bold uppercase tracking-wider">Unlock Plugin Info</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setCheckout(prev => ({ ...prev, isOpen: false }))}
                                className="size-7 flex items-center justify-center rounded-full hover:bg-surface-lighter text-text-muted transition-colors cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="p-5 space-y-4">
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

                            {/* Branch Status List */}
                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black uppercase tracking-widest text-text-muted block">
                                    Branch Activation Status
                                </label>
                                {branches.length === 0 ? (
                                    <p className="text-[10px] text-text-muted italic">No branches available.</p>
                                ) : (
                                    <div className="max-h-[140px] overflow-y-auto border border-border-subtle rounded-xl p-3 bg-surface-light/25 space-y-2 no-scrollbar">
                                        {branches.map(b => {
                                            const isPluginActive = !!allBranchFeatures[b.id]?.[checkout.plugin!.id];
                                            return (
                                                <div key={b.id} className="flex items-center justify-between text-[11px] py-1 border-b border-border-subtle/30 last:border-0 last:pb-0">
                                                    <span className="font-semibold text-text-main truncate max-w-[65%]">{b.name}</span>
                                                    {isPluginActive ? (
                                                        <span className="px-2 py-0.5 rounded bg-green-500/10 border border-green-500/20 text-green-500 text-[8px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0">
                                                            <CheckCircle2 size={8} /> Active
                                                        </span>
                                                    ) : (
                                                        <span className="px-2 py-0.5 rounded bg-text-main/5 border border-text-main/10 text-text-muted text-[8px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0">
                                                            <Lock size={8} /> Locked
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Support Activation Card */}
                            <div className="bg-surface-light border border-border-subtle rounded-xl p-4 space-y-3.5">
                                <div className="flex items-start gap-3">
                                    <div className="size-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                                        <HelpCircle size={18} />
                                    </div>
                                    <div className="space-y-0.5">
                                        <p className="text-[10px] font-black text-text-main uppercase">Contact to Unlock</p>
                                        <p className="text-[9px] text-text-muted font-medium leading-relaxed">
                                            Premium plugins must be enabled by the developer. Please contact support with your Business ID: <span className="font-mono text-primary font-bold">{businessId}</span>
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2 pt-1">
                                    <a
                                        href={getWhatsAppUrl(plan?.devNumber || '+92 300 0000000')}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-green-500 hover:bg-green-600 text-black font-black uppercase text-[9px] tracking-wider transition-all cursor-pointer text-center hover:scale-[1.02] active:scale-[0.98]"
                                    >
                                        <MessageCircle size={12} className="fill-black" />
                                        <span>WhatsApp</span>
                                    </a>
                                    <a
                                        href={`tel:${plan?.devNumber || '+923000000000'}`}
                                        className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-surface-lighter hover:bg-surface-strong border border-border-subtle text-text-main font-black uppercase text-[9px] tracking-wider transition-all cursor-pointer text-center hover:scale-[1.02] active:scale-[0.98]"
                                    >
                                        <Phone size={12} />
                                        <span>Call Support</span>
                                    </a>
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="px-5 py-4 border-t border-border-subtle bg-surface-light/10 flex justify-end">
                            <button
                                onClick={() => setCheckout(prev => ({ ...prev, isOpen: false }))}
                                className="px-4 py-2 rounded-xl border border-border-subtle bg-surface-light hover:bg-surface-lighter text-[10px] font-black uppercase tracking-wider text-text-main transition-colors cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
