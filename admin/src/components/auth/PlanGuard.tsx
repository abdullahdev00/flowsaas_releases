import React from 'react';
import { usePlan } from '../../context/PlanContext';
import { ShieldAlert, LogOut, Phone } from 'lucide-react';
import { auth } from '../../firebase';

export default function PlanGuard({ children }: { children: React.ReactNode }) {
    const { isExpired, loading, plan } = usePlan();

    if (loading) {
        return (
            <div className="min-h-screen bg-dark w-full flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="size-16 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                    <p className="text-primary font-bold tracking-widest uppercase text-sm animate-pulse">Security Integrity Check...</p>
                </div>
            </div>
        );
    }

    if (isExpired) {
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

                        <h1 className="text-3xl md:text-5xl font-black text-text-main tracking-tighter uppercase mb-4">
                            Access <span className="text-red-500">Terminated</span>
                        </h1>

                        <div className="h-1 w-20 bg-red-500/20 rounded-full mb-8"></div>

                        <p className="text-text-muted text-sm md:text-lg mb-12 max-w-md leading-relaxed font-medium">
                            Your system plan <span className="text-text-main font-bold">[{plan?.name || "ENTERPRISE"}]</span> has reached its operational end-of-life.
                            Security clearance for <span className="text-primary font-bold">Techdine</span> has been revoked.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full mb-12">
                            <div className="p-6 rounded-3xl bg-dark/40 border border-border-subtle flex flex-col items-center gap-2">
                                <Phone size={24} className="text-primary" />
                                <p className="text-[10px] uppercase font-black tracking-[0.2em] text-text-muted">Renew Access</p>
                                <p className="text-sm font-black text-text-main">0305 4288892</p>
                            </div>
                            <div className="p-6 rounded-3xl bg-dark/40 border border-border-subtle flex flex-col items-center gap-2">
                                <ShieldAlert size={24} className="text-red-500" />
                                <p className="text-[10px] uppercase font-black tracking-[0.2em] text-text-muted">Plan Status</p>
                                <p className="text-sm font-black text-red-500 uppercase">Expired</p>
                            </div>
                        </div>

                        <button
                            onClick={() => auth.signOut()}
                            className="bg-red-500 hover:bg-red-600 text-white font-black uppercase text-xs tracking-[0.2em] px-10 py-4 rounded-2xl transition-all cursor-pointer shadow-xl shadow-red-500/20 flex items-center gap-3 group"
                        >
                            <LogOut size={18} className="group-hover:-translate-x-1 transition-transform" />
                            Terminate Session
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}
