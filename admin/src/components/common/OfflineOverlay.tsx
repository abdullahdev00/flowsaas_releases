import { useState, useEffect, useCallback, useRef } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';

export default function OfflineOverlay() {
    const [isOffline, setIsOffline] = useState(!window.navigator.onLine);
    const [isChecking, setIsChecking] = useState(false);
    const lastCheckTime = useRef(0);

    const checkConnection = useCallback(async () => {
        // Prevent overlapping checks
        if (Date.now() - lastCheckTime.current < 2000) return;
        lastCheckTime.current = Date.now();

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 3000);

            // Real-world check to detect physical WiFi off
            await fetch('https://www.google.com/favicon.ico', {
                mode: 'no-cors',
                cache: 'no-store',
                signal: controller.signal
            });

            clearTimeout(timeoutId);
            setIsOffline(false);
        } catch (e) {
            // If fetch fails, we are physically offline
            setIsOffline(true);
        }
    }, []);

    useEffect(() => {
        const handleOnline = () => checkConnection();
        const handleOffline = () => setIsOffline(true);

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        // Heartbeat: Check every 3 seconds to catch physical disconnects
        const heartbeat = setInterval(() => {
            if (navigator.onLine) {
                checkConnection();
            } else {
                setIsOffline(true);
            }
        }, 3000);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            clearInterval(heartbeat);
        };
    }, [checkConnection]);

    const handleManualCheck = async () => {
        setIsChecking(true);
        await checkConnection();
        setIsChecking(false);
    };

    if (!isOffline) return null;

    return (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-dark/95 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-surface border border-red-500/20 w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl text-center space-y-6">
                <div className="size-20 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-red-500/20">
                    <WifiOff className="text-red-500 animate-pulse" size={36} />
                </div>

                <div className="space-y-2">
                    <h3 className="text-xl font-black text-text-main uppercase tracking-tighter">Connection Lost</h3>
                    <p className="text-text-muted text-sm font-medium">
                        Physical signal lost or internet is down. Attempting to reconnect...
                    </p>
                </div>

                <button
                    onClick={handleManualCheck}
                    disabled={isChecking}
                    className="w-full py-5 bg-text-main text-surface font-black uppercase text-xs tracking-[0.2em] rounded-3xl hover:bg-text-muted transition-all cursor-pointer flex items-center justify-center gap-2 group disabled:opacity-50"
                >
                    {isChecking ? (
                        <div className="size-4 border-2 border-black/20 border-t-black rounded-full animate-spin"></div>
                    ) : (
                        <RefreshCw className="text-lg group-hover:rotate-180 transition-transform duration-500" size={18} />
                    )}
                    {isChecking ? 'Verifying...' : 'Reconnect Signal'}
                </button>

                <p className="text-[9px] text-text-muted uppercase font-bold tracking-widest animate-pulse">
                    Auto-Check Active (Every 3s)
                </p>
            </div>
        </div>
    );
}
