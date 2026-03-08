import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { WifiOff, RefreshCw } from 'lucide-react';

export default function OfflineOverlay() {
    const [isOffline, setIsOffline] = useState(false);
    const [isChecking, setIsChecking] = useState(false);
    const failureCount = useRef(0);
    const lastCheckTime = useRef(0);
    const { pathname } = useLocation();

    const checkConnection = useCallback(async () => {
        // Prevent overlapping checks - limit to once every 5 seconds for heartbeat
        if (Date.now() - lastCheckTime.current < 5000) return;
        lastCheckTime.current = Date.now();

        // If navigateur says we are offline, trust it immediately
        if (!window.navigator.onLine) {
            failureCount.current = Math.max(failureCount.current + 1, 3);
            setIsOffline(true);
            return;
        }

        try {
            const controller = new AbortController();
            // Increased timeout to 5s to be more forgiving for slow internet
            const timeoutId = setTimeout(() => controller.abort(), 5000);

            // Using Google's favicon as a reliable, non-blocked endpoint
            await fetch('https://www.google.com/favicon.ico', {
                mode: 'no-cors',
                cache: 'no-store',
                signal: controller.signal
            });

            clearTimeout(timeoutId);
            failureCount.current = 0; // Reset on success
            setIsOffline(false);
        } catch (e) {
            // Only show overlay if we fail 3 times in a row
            failureCount.current += 1;
            if (failureCount.current >= 3) {
                setIsOffline(true);
            }
        }
    }, []);

    useEffect(() => {
        const handleOnline = () => {
            // When browser says online, verify before hiding
            checkConnection();
        };
        const handleOffline = () => {
            // When browser says offline, show it faster but still verify
            failureCount.current = 3;
            setIsOffline(true);
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        // Heartbeat: Check every 10 seconds (slower is better for slow connections)
        const heartbeat = setInterval(() => {
            checkConnection();
        }, 10000);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            clearInterval(heartbeat);
        };
    }, [checkConnection]);

    const handleManualCheck = async () => {
        setIsChecking(true);
        // Force reset counter for manual check
        failureCount.current = 0;
        await checkConnection();
        setIsChecking(false);
    };

    const excludedRoutes = ['/order-taker', '/orders', '/kitchen', '/dispatch'];
    if (!isOffline || excludedRoutes.includes(pathname)) return null;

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
