import { useState, useEffect } from 'react';

export default function OfflineOverlay() {
    const [isOffline, setIsOffline] = useState(!window.navigator.onLine);
    const [isChecking, setIsChecking] = useState(false);

    useEffect(() => {
        const handleOnline = () => setIsOffline(false);
        const handleOffline = () => setIsOffline(true);

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    const checkConnection = async () => {
        setIsChecking(true);
        try {
            // Try to fetch a small resource to confirm actual connectivity
            await fetch('https://www.google.com/favicon.ico', { mode: 'no-cors', cache: 'no-store' });
            setIsOffline(false);
        } catch (e) {
            setIsOffline(true);
        } finally {
            setIsChecking(false);
        }
    };

    if (!isOffline) return null;

    return (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-500">
            <div className="bg-[#0A0A0A] border border-red-500/20 w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl text-center space-y-6 relative overflow-hidden">
                {/* Background glow */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-red-600/10 blur-[60px] rounded-full"></div>

                <div className="relative">
                    <div className="size-20 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-red-500/20">
                        <span className="material-symbols-outlined text-4xl text-red-500 animate-pulse">
                            wifi_off
                        </span>
                    </div>

                    <h3 className="text-xl font-black text-white uppercase tracking-tighter">Connection Lost</h3>
                    <p className="text-[10px] text-red-500/60 uppercase font-black tracking-widest mt-1">Status: Operational Offline</p>
                </div>

                <p className="text-gray-500 text-sm font-medium">
                    It seems you're disconnected from the grid. Check your router or data connection to sync with the headquarters.
                </p>

                <button
                    onClick={checkConnection}
                    disabled={isChecking}
                    className="w-full py-5 bg-white text-black font-black uppercase text-xs tracking-[0.2em] rounded-3xl hover:bg-gray-200 transition-all cursor-pointer flex items-center justify-center gap-2 group disabled:opacity-50"
                >
                    {isChecking ? (
                        <div className="size-4 border-2 border-black/20 border-t-black rounded-full animate-spin"></div>
                    ) : (
                        <span className="material-symbols-outlined text-lg group-hover:rotate-180 transition-transform duration-500">sync</span>
                    )}
                    {isChecking ? 'Verifying Signal...' : 'Reconnect Signal'}
                </button>

                <p className="text-[8px] text-gray-700 uppercase font-bold tracking-[0.2em] animate-pulse">
                    Manual override enabled while offline
                </p>
            </div>
        </div>
    );
}
