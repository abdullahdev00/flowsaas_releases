import { useState, useEffect } from 'react';
import { WifiOff, RefreshCw, SignalHigh } from 'lucide-react';

export default function OfflineOverlay() {
    const [isOffline, setIsOffline] = useState(!window.navigator.onLine);
    const [isChecking, setIsChecking] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);

    useEffect(() => {
        const handleOnline = () => {
            setShowSuccess(true);
            setTimeout(() => {
                setIsOffline(false);
                setShowSuccess(false);
            }, 2000);
        };
        const handleOffline = () => {
            setIsOffline(true);
            setShowSuccess(false);
        };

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
            // Verify actual internet access, not just local network connection
            const response = await fetch('https://www.google.com/favicon.ico', {
                mode: 'no-cors',
                cache: 'no-store',
                signal: AbortSignal.timeout(5000)
            });
            if (response) {
                setShowSuccess(true);
                setTimeout(() => {
                    setIsOffline(false);
                    setShowSuccess(false);
                }, 2000);
            }
        } catch (e) {
            // Still offline
            console.log("Still offline...");
        } finally {
            setIsChecking(false);
        }
    };

    if (!isOffline && !showSuccess) return null;

    return (
        <div className="fixed inset-0 z-[999999] flex items-center justify-center p-6 bg-dark/80 backdrop-blur-xl animate-in fade-in duration-500">
            <div className="relative bg-surface border border-white/5 w-full max-w-sm rounded-[2.5rem] p-10 shadow-2xl overflow-hidden transition-all duration-500">
                {/* Decorative background elements */}
                <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-40 h-40 blur-[80px] rounded-full transition-colors duration-1000 ${showSuccess ? 'bg-success/20' : 'bg-danger/20'}`} />
                <div className="absolute top-0 right-0 p-4 opacity-5">
                    <WifiOff size={120} />
                </div>

                <div className="relative z-10 text-center space-y-8">
                    {/* Icon Section */}
                    <div className="relative mx-auto size-24">
                        {showSuccess ? (
                            <div className="size-full bg-success/10 rounded-3xl flex items-center justify-center text-success border border-success/20 animate-pop">
                                <SignalHigh size={40} />
                            </div>
                        ) : (
                            <div className="size-full bg-danger/10 rounded-3xl flex items-center justify-center text-danger border border-danger/20 animate-pulse">
                                <WifiOff size={40} />
                            </div>
                        )}

                        {!showSuccess && (
                            <div className="absolute -bottom-2 -right-2 bg-dark border border-white/10 rounded-full px-3 py-1 text-[8px] font-black uppercase tracking-widest text-danger">
                                No Signal
                            </div>
                        )}
                    </div>

                    {/* Text Section */}
                    <div className="space-y-3">
                        <h3 className="text-3xl font-black text-white uppercase tracking-tighter">
                            {showSuccess ? 'Signal Restored' : 'Connection Lost'}
                        </h3>
                        <p className="text-muted text-sm font-medium leading-relaxed">
                            {showSuccess
                                ? 'Your connection is back online. Synchronizing with the restaurant...'
                                : 'It seems you\'re disconnected from the grid. Check your connection to continue your culinary journey.'
                            }
                        </p>
                    </div>

                    {/* Button Section */}
                    {!showSuccess && (
                        <button
                            onClick={checkConnection}
                            disabled={isChecking}
                            className="w-full py-5 bg-white text-black font-black uppercase text-xs tracking-[0.2em] rounded-2xl hover:bg-primary hover:text-white transition-all duration-300 transform active:scale-95 flex items-center justify-center gap-3 disabled:opacity-50 group cursor-pointer"
                        >
                            {isChecking ? (
                                <RefreshCw className="animate-spin" size={18} />
                            ) : (
                                <RefreshCw className="group-hover:rotate-180 transition-transform duration-700" size={18} />
                            )}
                            {isChecking ? 'Verifying Signal...' : 'Try Reconnecting'}
                        </button>
                    )}

                    {/* Footer Status */}
                    <div className="pt-4 flex items-center justify-center gap-2">
                        <div className={`size-1.5 rounded-full ${showSuccess ? 'bg-success animate-pulse' : 'bg-danger'}`} />
                        <span className="text-[10px] font-black uppercase tracking-[0.25em] text-gray-600">
                            {showSuccess ? 'Online Mode Active' : 'Offline Mode Active'}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
