import { useState, useEffect, useCallback, useRef } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';

export default function OfflineOverlay() {
    const [isOffline, setIsOffline] = useState(false);
    const [isChecking, setIsChecking] = useState(false);
    const failureCount = useRef(0);
    const lastCheckTime = useRef(0);

    const checkConnection = useCallback(async () => {
        if (Date.now() - lastCheckTime.current < 5000) return;
        lastCheckTime.current = Date.now();

        if (!window.navigator.onLine) {
            failureCount.current = Math.max(failureCount.current + 1, 3);
            setIsOffline(true);
            return;
        }

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000);

            await fetch('https://www.google.com/favicon.ico', {
                mode: 'no-cors',
                cache: 'no-store',
                signal: controller.signal
            });

            clearTimeout(timeoutId);
            failureCount.current = 0;
            setIsOffline(false);
        } catch (e) {
            failureCount.current += 1;
            if (failureCount.current >= 3) {
                setIsOffline(true);
            }
        }
    }, []);

    useEffect(() => {
        window.addEventListener('online', () => checkConnection());
        window.addEventListener('offline', () => { failureCount.current = 3; setIsOffline(true); });

        const heartbeat = setInterval(() => checkConnection(), 5000);
        return () => clearInterval(heartbeat);
    }, [checkConnection]);

    if (!isOffline) return null;

    return (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[45] animate-in slide-in-from-bottom-5 duration-500">
            <div className="bg-red-600 text-white px-6 py-4 rounded-3xl shadow-2xl flex items-center gap-4 border border-white/20 backdrop-blur-xl">
                <div className="size-10 bg-white/20 rounded-full flex items-center justify-center">
                    <WifiOff size={20} className="animate-pulse" />
                </div>
                <div>
                    <h4 className="text-[10px] font-black uppercase tracking-widest">No Connection</h4>
                    <p className="text-[9px] font-bold opacity-80 uppercase tracking-tight">Syncing Paused</p>
                </div>
                <button
                    onClick={async () => {
                        setIsChecking(true);
                        failureCount.current = 0;
                        // Minimum animation time for visual feedback
                        const startTime = Date.now();
                        await checkConnection();
                        const elapsed = Date.now() - startTime;
                        if (elapsed < 800) {
                            await new Promise(resolve => setTimeout(resolve, 800 - elapsed));
                        }
                        setIsChecking(false);
                    }}
                    disabled={isChecking}
                    className="ml-2 p-2 hover:bg-white/10 rounded-xl transition-all disabled:opacity-50 active:scale-95"
                >
                    <RefreshCw size={18} className={`transition-transform duration-500 ${isChecking ? 'animate-spin' : 'group-hover:rotate-180'}`} />
                </button>
            </div>
        </div>
    );
}
