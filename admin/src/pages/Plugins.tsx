import { Sparkles, ShieldAlert, QrCode, Zap, Lock } from 'lucide-react';

interface Plugin {
    id: string;
    title: string;
    tagline: string;
    description: string;
    icon: React.ReactNode;
    features: string[];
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
        icon: <ShieldAlert size={28} />,
        features: [
            'Cashier-level edit history logging',
            'Quantity change logs (+ / - details)',
            'Visual timeline: who edited, what & when',
            'Canceled & voided item verification',
        ],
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

export default function Plugins() {
    return (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-16">
            {/* Header */}
            <div className="relative overflow-hidden rounded-2xl bg-surface border border-border-subtle px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
            </div>

            {/* Coming Soon Big Banner */}
            <div className="bg-surface border border-border-subtle rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-4 relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none" />
                <div className="size-16 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-bounce">
                    <Sparkles size={32} />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-black text-text-main uppercase tracking-tight">
                        Plugin Store Coming Soon!
                    </h2>
                    <p className="text-xs text-text-muted font-medium max-w-md mx-auto leading-relaxed">
                        We are currently building and testing these features to ensure maximum reliability and performance. Stay tuned for a seamless experience!
                    </p>
                </div>
            </div>

            {/* Previews grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 opacity-75">
                {pluginsList.map((plugin) => (
                    <div
                        key={plugin.id}
                        className="relative bg-surface border border-border-subtle rounded-2xl overflow-hidden flex flex-col hover:border-border-strong transition-all duration-200"
                    >
                        <div className={`h-px bg-gradient-to-r ${plugin.colorFrom} ${plugin.colorTo} opacity-60`} />
                        <div className="p-5 flex flex-col gap-4 flex-1">
                            <div className="flex items-start gap-4">
                                <div className={`shrink-0 size-12 rounded-xl flex items-center justify-center border ${plugin.bgAccent} ${plugin.textColor}`}>
                                    {plugin.icon}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h2 className="text-sm font-black text-text-main uppercase tracking-tight leading-tight">
                                        {plugin.title}
                                    </h2>
                                    <p className={`text-[10px] font-bold mt-0.5 ${plugin.textColor} opacity-80`}>
                                        {plugin.tagline}
                                    </p>
                                </div>
                            </div>
                            <p className="text-[11px] text-text-muted font-medium leading-relaxed">
                                {plugin.description}
                            </p>
                            <ul className="space-y-1.5">
                                {plugin.features.map((f, i) => (
                                    <li key={i} className="flex items-center gap-2 text-[11px] text-text-main font-semibold">
                                        <Zap size={10} className={`${plugin.textColor} shrink-0`} />
                                        {f}
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-auto pt-4">
                                <div className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest bg-surface-lighter border border-border-subtle text-text-muted cursor-not-allowed">
                                    <Lock size={11} />
                                    <span>Coming Soon</span>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
