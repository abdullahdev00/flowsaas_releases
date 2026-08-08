import React, { useState } from 'react';
import { usePlan } from '../../context/PlanContext';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { ShieldAlert, LogOut, Phone, RefreshCw } from 'lucide-react';
import { auth } from '../../firebase';

export default function PlanGuard({ children }: { children: React.ReactNode }) {
    const { isExpired, loading: planLoading, plan, refreshPlan } = usePlan();
    const { loading: authLoading, role, isDeveloper } = useAuth();
    const { loading: configLoading } = useConfig();
    const [isRetrying, setIsRetrying] = useState(false);

    const isGlobalLoading = planLoading || authLoading || configLoading;

    const handleRetry = async () => {
        setIsRetrying(true);
        refreshPlan();
        // Artificial delay for UX
        setTimeout(() => setIsRetrying(false), 1000);
    };

    const [showTimeoutOptions, setShowTimeoutOptions] = useState(false);

    React.useEffect(() => {
        let timer: any;
        if (isGlobalLoading) {
            timer = setTimeout(() => {
                setShowTimeoutOptions(true);
            }, 4000);
        } else {
            setShowTimeoutOptions(false);
        }
        return () => clearTimeout(timer);
    }, [isGlobalLoading]);

    if (isGlobalLoading) {
        return (
            <div className="min-h-screen bg-dark w-full flex items-center justify-center p-6">
                <div className="flex flex-col items-center gap-6 max-w-sm text-center">
                    <div className="relative">
                        <div className="size-20 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                        {showTimeoutOptions && <ShieldAlert className="absolute inset-0 m-auto text-primary animate-pulse" size={32} />}
                    </div>
                    
                    <div className="space-y-2">
                        <p className="text-primary font-black tracking-[0.3em] uppercase text-[10px] animate-pulse">Establishing Security Link...</p>
                        <div className="space-y-2 animate-in fade-in slide-in-from-bottom-2">
                            {showTimeoutOptions && (
                                <p className="text-text-muted text-xs font-medium">
                                    Synchronization is taking longer than usual.
                                </p>
                            )}
                            <div className="flex flex-wrap justify-center gap-2">
                                <span className={`text-[9px] px-2 py-0.5 rounded-full border uppercase font-bold transition-colors ${authLoading ? 'bg-surface-light border-border-subtle text-text-muted' : 'bg-green-500/10 border-green-500/20 text-green-500'}`}>
                                    Auth: {authLoading ? 'Syncing' : 'Handshake OK'}
                                </span>
                                <span className={`text-[9px] px-2 py-0.5 rounded-full border uppercase font-bold transition-colors ${planLoading ? 'bg-surface-light border-border-subtle text-text-muted' : 'bg-green-500/10 border-green-500/20 text-green-500'}`}>
                                    Plan: {planLoading ? 'Syncing' : 'Active'}
                                </span>
                                <span className={`text-[9px] px-2 py-0.5 rounded-full border uppercase font-bold transition-colors ${configLoading ? 'bg-surface-light border-border-subtle text-text-muted' : 'bg-green-500/10 border-green-500/20 text-green-500'}`}>
                                    Config: {configLoading ? 'Syncing' : 'Ready'}
                                </span>
                            </div>

                            {showTimeoutOptions && (
                                <div className="mt-4 p-3 bg-red-500/5 border border-red-500/10 rounded-lg text-left overflow-hidden">
                                    <p className="text-[8px] text-text-muted uppercase font-black tracking-widest mb-1 opacity-50">System Diagnostic</p>
                                    <p className="text-[9px] text-text-muted truncate">Project: <span className="text-primary">{(auth.app.options as any).projectId}</span></p>
                                    <p className="text-[9px] text-text-muted truncate">Account: <span className="text-primary truncate">{auth.currentUser?.email || 'Unauthorized'}</span></p>
                                </div>
                            )}
                        </div>
                    </div>

                    {showTimeoutOptions && (
                        <div className="flex flex-col gap-3 w-full mt-4 animate-in zoom-in-95 duration-300">
                            <button
                                onClick={refreshPlan}
                                className="w-full bg-surface-light hover:bg-surface-lighter text-text-main font-bold uppercase text-[10px] tracking-widest py-4 rounded-xl border border-border-subtle transition-all active:scale-95 flex items-center justify-center gap-2"
                            >
                                <RefreshCw size={14} />
                                Force Retry Sync
                            </button>
                            <button
                                onClick={() => auth.signOut()}
                                className="w-full bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white font-bold uppercase text-[10px] tracking-widest py-4 rounded-xl transition-all active:scale-95"
                            >
                                Logout & Fix Credentials
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    const isLocalMode = typeof window !== 'undefined' && 
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    // SuperAdmin and Developer bypasses the global block to allow plan fixing
    if (isExpired && role !== 'superadmin' && !isDeveloper && !isLocalMode) {
        return (
            <div className="min-h-screen bg-dark flex items-center justify-center p-6 sm:p-10 relative overflow-hidden">
                {/* Background Decor */}
                <div className="absolute top-0 right-0 size-96 bg-red-500/10 blur-[120px] -mr-48 -mt-48 animate-pulse"></div>
                <div className="absolute bottom-0 left-0 size-96 bg-primary/10 blur-[120px] -ml-48 -mb-48"></div>

                <div className="relative z-10 w-full max-w-2xl bg-surface border border-red-500/20 rounded-[3rem] p-10 md:p-16 shadow-2xl text-center backdrop-blur-sm">
                    <div className="flex flex-col items-center">
                        <div className="size-24 rounded-[2rem] bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-500 mb-8 shadow-inner shadow-red-500/20">
                            <ShieldAlert size={56} strokeWidth={2.5} />
                        </div>

                        <h1 className="text-3xl md:text-5xl font-black text-white tracking-tighter uppercase mb-4">
                            Access <span className="text-red-500">Terminated</span>
                        </h1>

                        <div className="h-1 w-20 bg-red-500/20 rounded-full mb-8"></div>

                        <p className="text-text-muted text-sm md:text-lg mb-12 max-w-md leading-relaxed font-medium">
                            Your system plan <span className="text-white font-bold">[{plan?.name || "MONTHLY"}]</span> has reached its operational end-of-life.
                            Security clearance for <span className="text-primary font-bold">Techdine</span> has been revoked.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full mb-8">
                            <div className="p-6 rounded-3xl bg-dark/40 border border-border-subtle flex flex-col items-center gap-2">
                                <Phone size={24} className="text-primary" />
                                <p className="text-[10px] uppercase font-black tracking-[0.2em] text-text-muted">Renew Access</p>
                                <p className="text-sm font-black text-white">{plan?.devNumber || 'Number Not Available'}</p>
                            </div>
                            <div className="p-6 rounded-3xl bg-dark/40 border border-border-subtle flex flex-col items-center gap-2">
                                <ShieldAlert size={24} className="text-red-500" />
                                <p className="text-[10px] uppercase font-black tracking-[0.2em] text-text-muted">Plan Status</p>
                                <p className="text-sm font-black text-red-500 uppercase">{plan?.status === 'expired' ? 'Disabled' : 'Expired'}</p>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-center gap-4 w-full">
                            <button
                                onClick={handleRetry}
                                disabled={isRetrying}
                                className="flex-1 w-full bg-surface-light hover:bg-surface-lighter text-text-main font-black uppercase text-[10px] tracking-[0.2em] px-8 py-5 rounded-2xl transition-all cursor-pointer border border-border-subtle flex items-center justify-center gap-3 active:scale-95 disabled:opacity-50"
                            >
                                <RefreshCw size={18} className={`${isRetrying ? 'animate-spin' : ''}`} />
                                Re-verify Plan
                            </button>

                            <button
                                onClick={() => auth.signOut()}
                                className="flex-1 w-full bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/20 font-black uppercase text-[10px] tracking-[0.2em] px-8 py-5 rounded-2xl transition-all cursor-pointer flex items-center justify-center gap-3 active:scale-95 group"
                            >
                                <LogOut size={18} className="group-hover:-translate-x-1 transition-transform" />
                                Terminate
                            </button>
                        </div>

                        <p className="mt-8 text-[10px] text-text-muted italic opacity-40">
                            Attempting to clear sync delays? Use Re-verify Plan button.
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}
