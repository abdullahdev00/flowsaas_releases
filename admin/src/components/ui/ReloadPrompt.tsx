import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X, Wifi } from 'lucide-react';

export default function ReloadPrompt() {
    const {
        offlineReady: [offlineReady, setOfflineReady],
        needRefresh: [needRefresh, setNeedRefresh],
        updateServiceWorker,
    } = useRegisterSW({
        onRegistered(r: ServiceWorkerRegistration | undefined) {
            console.log('SW Registered: ' + r);
            // Check for updates every 10 minutes (600,000 ms)
            if (r) {
                const interval = setInterval(() => {
                    r.update().catch(err => console.error('SW manual update failed', err));
                }, 10 * 60 * 1000);
                return () => clearInterval(interval);
            }
        },
        onRegisterError(error: any) {
            console.log('SW registration error', error);
        },
    });

    useEffect(() => {
        // Initial manual check on component mount if needed
    }, []);

    const close = () => {
        setOfflineReady(false);
        setNeedRefresh(false);
    };

    if (!offlineReady && !needRefresh) return null;

    return (
        <div className="fixed bottom-6 right-6 z-[9999] animate-in fade-in slide-in-from-bottom-5 duration-500">
            <div className="bg-surface-light border border-border-subtle shadow-2xl rounded-[2rem] p-6 pr-12 relative max-w-sm flex items-center gap-5 overflow-hidden">
                {/* Glow Effect */}
                <div
                    className="absolute top-0 right-0 p-12 rounded-full blur-3xl -z-10 opacity-30"
                    style={{ backgroundColor: 'var(--primary)' }}
                />

                <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
                    {needRefresh ? (
                        <RefreshCw className="size-7 text-primary animate-spin" style={{ animationDuration: '3s' }} />
                    ) : (
                        <Wifi className="size-7 text-primary" />
                    )}
                </div>

                <div className="space-y-1">
                    <h4 className="text-sm font-black text-text-main uppercase tracking-tight">
                        {needRefresh ? 'New App Version!' : 'Ready Offline'}
                    </h4>
                    <p className="text-[10px] text-text-muted font-medium leading-relaxed">
                        {needRefresh
                            ? 'A fresh version is available. Update now to get the latest features.'
                            : 'The app is now cached and ready to work without internet.'}
                    </p>

                    {needRefresh && (
                        <div className="pt-3 flex gap-2">
                            <button
                                onClick={() => updateServiceWorker(true)}
                                className="px-5 py-2.5 bg-primary text-black text-[10px] font-black uppercase tracking-widest rounded-xl hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20 cursor-pointer"
                            >
                                Refresh Now
                            </button>
                            <button
                                onClick={() => close()}
                                className="px-4 py-2 text-text-muted text-[9px] font-black uppercase tracking-widest hover:text-text-main transition-all cursor-pointer"
                            >
                                Later
                            </button>
                        </div>
                    )}
                </div>

                <button
                    onClick={() => close()}
                    className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main hover:bg-surface-lighter rounded-xl transition-all cursor-pointer"
                >
                    <X className="size-4" />
                </button>
            </div>
        </div>
    );
}
