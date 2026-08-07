import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X } from 'lucide-react';

export default function ReloadPrompt() {
    const {
        needRefresh: [needRefresh, setNeedRefresh],
        updateServiceWorker,
    } = useRegisterSW({
        onRegisterError(_error) {
            console.error('SW registration error:', error);
        },
    });

    useEffect(() => {
        let intervalId: any;

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.ready.then(registration => {
                intervalId = setInterval(() => {
                    registration.update().catch(err => console.error('SW manual update failed', err));
                }, 10 * 60 * 1000);
            });
        }

        return () => {
            if (intervalId) clearInterval(intervalId);
        };
    }, []);

    const handleRefresh = async () => {
        console.log('User requested app refresh for new version...');
        try {
            await updateServiceWorker(true);
            // Fallback: If page doesn't reload automatically within 2 seconds, force it
            setTimeout(() => {
                console.log('Automatic reload timed out, forcing reload...');
                window.location.reload();
            }, 2000);
        } catch (err) {
            console.error('Failed to update service worker, forcing reload...', err);
            window.location.reload();
        }
    };

    const close = () => {
        setNeedRefresh(false);
    };

    // Only show the prompt if a REFRESH (update) is needed. 
    // Ignore offlineReady as per user request to remove "app is cached" message.
    if (!needRefresh) return null;

    return (
        <div className="fixed top-24 right-6 z-[99999] animate-in fade-in slide-in-from-top-5 duration-500">
            <div className="bg-surface/90 backdrop-blur-2xl border border-border-subtle shadow-2xl rounded-3xl p-6 pr-12 relative max-w-sm flex items-center gap-5 overflow-hidden">
                {/* Glow Effect */}
                <div
                    className="absolute top-0 right-0 p-12 rounded-full blur-3xl -z-10 opacity-20"
                    style={{ backgroundColor: 'var(--primary)' }}
                />

                <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20">
                    <RefreshCw className="size-7 text-primary animate-spin" style={{ animationDuration: '3s' }} />
                </div>

                <div className="space-y-1">
                    <h4 className="text-sm font-black text-text-main uppercase tracking-tight">
                        New App Version!
                    </h4>
                    <p className="text-[10px] text-text-muted font-medium leading-relaxed">
                        A fresh version is available. Update now to get the latest features.
                    </p>

                    <div className="pt-3 flex gap-2">
                        <button
                            onClick={handleRefresh}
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
