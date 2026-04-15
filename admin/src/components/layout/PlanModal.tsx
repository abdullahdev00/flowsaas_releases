import { createPortal } from 'react-dom';
import { usePlan } from '../../context/PlanContext';
import { ShieldCheck, Calendar, Clock, AlertCircle, X, Cpu, RefreshCw, Infinity } from 'lucide-react';
import packageJson from '../../../package.json';

interface PlanModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function PlanModal({ isOpen, onClose }: PlanModalProps) {
    const { plan, isExpired, loading, refreshPlan } = usePlan();
    
    const getTimeRemaining = () => {
        if (!plan?.expiryDate || plan.isLifetime || isExpired) return null;
        const now = new Date();
        const expiry = plan.expiryDate.toDate();
        const diff = expiry.getTime() - now.getTime();
        if (diff <= 0) return null;

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

        if (days > 0) return `${days} Days Left`;
        if (hours > 0) return `${hours} Hours Left`;
        return `${mins} Minutes Left`;
    };

    const timeRemaining = getTimeRemaining();

    if (!isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-dark/90 backdrop-blur-md animate-in fade-in duration-300"
                onClick={onClose}
            />

            <div className="relative w-full max-w-lg bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                {/* Decoration */}
                <div className="absolute top-0 right-0 size-64 bg-primary/5 blur-[80px] -mr-32 -mt-32"></div>
                <div className="absolute bottom-0 left-0 size-64 bg-secondary/5 blur-[80px] -ml-32 -mb-32"></div>

                <div className="relative z-10 p-8 md:p-10">
                    <div className="flex justify-between items-start mb-8">
                        <div className="flex items-center gap-4">
                            <div className={`size-14 rounded-2xl ${isExpired ? 'bg-red-500/10 text-red-500' : 'bg-primary/10 text-primary'} border border-current/20 flex items-center justify-center shadow-inner`}>
                                <ShieldCheck size={32} strokeWidth={2.5} />
                            </div>
                             <div>
                                <h2 className="text-xl md:text-2xl font-black text-text-main tracking-tighter uppercase">Plan</h2>
                                <p className="text-[8px] md:text-[10px] text-text-muted font-bold uppercase tracking-widest">Enterprise Class Security</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={refreshPlan}
                                disabled={loading}
                                className={`p-1.5 md:p-2 rounded-xl border border-border-subtle text-text-muted hover:text-text-main transition-all cursor-pointer bg-dark/20 ${loading ? 'animate-spin opacity-50' : ''}`}
                                title="Sync with Cloud"
                            >
                                <RefreshCw size={18} className="md:w-5 md:h-5" />
                            </button>
                            <button
                                onClick={onClose}
                                className="p-1.5 md:p-2 rounded-xl border border-border-subtle text-text-muted hover:text-text-main transition-all cursor-pointer bg-dark/20"
                            >
                                <X size={18} className="md:w-5 md:h-5" />
                            </button>
                        </div>
                    </div>

                    {!plan ? (
                        <div className="p-10 text-center opacity-30 grayscale italic text-xs">
                            No Subscription Active
                        </div>
                    ) : (
                        <div className="space-y-4 md:space-y-6">
                            {/* Main Plan Card */}
                            <div className="p-5 md:p-6 rounded-3xl bg-dark/40 border border-border-subtle relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-4 flex flex-col items-end gap-2 text-right">
                                    <span className={`px-2 md:px-2.5 py-0.5 md:py-1 rounded-lg text-[8px] md:text-[9px] font-black uppercase tracking-[0.1em] ${isExpired ? 'bg-red-500 text-white' : 'bg-primary text-black'}`}>
                                        {isExpired ? 'Terminated' : 'Active'}
                                    </span>
                                    {timeRemaining && (
                                        <span className="px-1.5 py-0.5 rounded-md bg-yellow-500/10 text-yellow-500 border border-yellow-500/20 text-[7px] md:text-[8px] font-black uppercase tracking-widest animate-pulse">
                                            {timeRemaining}
                                        </span>
                                    )}
                                </div>
                                <p className="text-[8px] md:text-[9px] font-black text-text-muted uppercase tracking-[0.2em] mb-1">Active Architecture</p>
                                <h3 className="text-xl md:text-3xl font-black text-text-main uppercase tracking-tight mb-2 group-hover:text-primary transition-colors">{plan.name}</h3>
                                <p className="text-[10px] md:text-xs text-text-muted leading-relaxed max-w-[80%] md:max-w-full">Your current deployment is optimized for efficiency and scale.</p>
                            </div>

                            {/* Details Grid */}
                            <div className="grid grid-cols-2 gap-3 md:gap-4">
                                <div className="p-4 md:p-5 rounded-2xl bg-surface-light border border-border-subtle">
                                    <div className="flex items-center gap-2 mb-2 md:mb-3 text-primary/70">
                                        <Calendar size={12} className="md:w-3.5 md:h-3.5" />
                                        <span className="text-[8px] md:text-[9px] font-black uppercase tracking-widest">Commenced</span>
                                    </div>
                                    <p className="text-xs md:text-sm font-black text-text-main font-mono">
                                        {plan.startDate?.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </p>
                                </div>
                                <div className="p-4 md:p-5 rounded-2xl bg-surface-light border border-border-subtle">
                                    <div className="flex items-center gap-2 mb-2 md:mb-3 text-primary/70">
                                        <Clock size={12} className="md:w-3.5 md:h-3.5" />
                                        <span className="text-[8px] md:text-[9px] font-black uppercase tracking-widest text-red-400">Expiration</span>
                                    </div>
                                    <p className="text-xs md:text-sm font-black text-text-main font-mono">
                                        {plan.isLifetime ? (
                                            <span className="flex items-center gap-1.5 text-secondary">
                                                <Infinity size={14} className="md:w-4 md:h-4" strokeWidth={3} />
                                                LIFETIME
                                            </span>
                                        ) : (
                                            plan.expiryDate?.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                                        )}
                                    </p>
                                </div>
                            </div>

                            {isExpired && (
                                <div className="p-4 md:p-5 rounded-2xl bg-red-500/10 border border-red-500/20 flex gap-3 md:gap-4 items-center">
                                    <AlertCircle className="text-red-500 shrink-0 md:w-6 md:h-6" size={20} />
                                    <p className="text-[9px] md:text-[10px] text-text-main font-bold uppercase leading-relaxed tracking-wide">
                                        Access Terminated. Please contact administrative support.
                                    </p>
                                </div>
                            )}

                            <div className="pt-2 md:pt-4 flex flex-col items-center gap-2 md:gap-3">
                                <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-surface-lighter border border-border-subtle">
                                    <Cpu size={10} className="text-primary" />
                                    <span className="text-[8px] md:text-[9px] font-black text-text-main uppercase tracking-[0.2em]">Build v{packageJson.version}</span>
                                </div>
                                <p className="text-[10px] md:text-xs text-text-main uppercase font-black tracking-widest">Support: {plan?.devNumber || 'Number Not Available'}</p>
                                <div className="flex items-center gap-1">
                                    <div className="size-1 rounded-full bg-primary/40"></div>
                                    <div className="size-1 rounded-full bg-primary"></div>
                                    <div className="size-1 rounded-full bg-primary/40"></div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}
