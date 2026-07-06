import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneCall, FileSpreadsheet, X } from 'lucide-react';

export default function CallerIdOverlay() {
    const navigate = useNavigate();
    const [activeCall, setActiveCall] = useState<{
        phone: string;
        customerExists: boolean;
        customerName: string;
        customer: any;
        timestamp: number;
    } | null>(null);
    const [visible, setVisible] = useState(false);

    useEffect(() => {

        const handleIncomingCall = (event: Event) => {
            const customEvent = event as CustomEvent;
            const detail = customEvent.detail;
            if (detail && detail.phone) {
                setActiveCall(detail);
                setVisible(true);

                // Play a warning or ringing sound if possible
                try {
                    const audio = new Audio('/notification-warning.mp3');
                    audio.play().catch(() => {});
                } catch (e) {
                    console.warn('[CallerID] Audio play failed:', e);
                }
            }
        };

        window.addEventListener('incoming-call-detected', handleIncomingCall);
        return () => {
            window.removeEventListener('incoming-call-detected', handleIncomingCall);
        };
    }, []);

    // Auto-dismiss call popup after 30 seconds
    useEffect(() => {
        if (visible && activeCall) {
            const timer = setTimeout(() => {
                dismissOverlay();
            }, 30000);
            return () => clearTimeout(timer);
        }
    }, [visible, activeCall]);

    const dismissOverlay = () => {
        setVisible(false);
        setTimeout(() => {
            setActiveCall(null);
        }, 500); // Wait for exit animation
    };

    const handleTakeOrder = () => {
        if (activeCall) {
            // Clean phone number to pass in query
            const cleanPhone = activeCall.phone.replace(/\s+/g, '');
            const nameParam = activeCall.customerName && activeCall.customerName !== 'New Customer'
                ? `&callerName=${encodeURIComponent(activeCall.customerName)}`
                : '';
            navigate(`/order-taker?callerPhone=${cleanPhone}${nameParam}`);
            dismissOverlay();
        }
    };

    if (!activeCall) return null;

    return (
        <div 
            className={`fixed bottom-6 right-6 z-[9999] max-w-sm w-full bg-surface/90 border border-border-subtle backdrop-blur-xl rounded-[2rem] p-6 shadow-2xl transition-all duration-500 ease-out transform ${
                visible 
                ? 'translate-y-0 opacity-100 scale-100' 
                : 'translate-y-12 opacity-0 scale-95 pointer-events-none'
            }`}
        >
            {/* Close Button */}
            <button 
                onClick={dismissOverlay}
                className="absolute top-4 right-4 text-text-muted hover:text-text-main p-1.5 rounded-full hover:bg-surface-light transition-all cursor-pointer"
            >
                <X size={16} />
            </button>

            <div className="flex items-start gap-4">
                {/* Ringing Avatar/Icon */}
                <div className="relative shrink-0">
                    <div className="absolute inset-0 bg-primary/20 rounded-2xl animate-ping opacity-75"></div>
                    <div className="relative size-12 bg-primary/10 border border-primary/20 rounded-2xl flex items-center justify-center text-primary">
                        <PhoneCall size={22} className="animate-pulse" />
                    </div>
                </div>

                {/* Call Metadata */}
                <div className="flex-1 min-w-0 space-y-1">
                    <span className="text-[10px] font-black text-primary uppercase tracking-widest block animate-pulse">
                        📞 INCOMING CALL
                    </span>
                    <h3 className="text-base font-black text-text-main tracking-tight truncate">
                        {activeCall.phone}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                        <span className={`text-[9px] font-black px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${
                            activeCall.customerExists 
                            ? 'bg-green-500/10 border-green-500/20 text-green-500' 
                            : 'bg-yellow-500/10 border-yellow-500/20 text-yellow-500'
                        }`}>
                            {activeCall.customerExists ? 'Registered Customer' : 'New Customer'}
                        </span>
                    </div>
                    {activeCall.customerName && activeCall.customerName !== 'New Customer' && (
                        <p className="text-xs text-text-muted font-bold mt-1">
                            Name: <span className="text-text-main">{activeCall.customerName}</span>
                        </p>
                    )}
                </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-3 mt-6">
                <button
                    onClick={dismissOverlay}
                    className="px-4 py-3 bg-surface-light hover:bg-surface-light/80 text-text-main text-[11px] font-black uppercase tracking-wider rounded-xl transition-all border border-border-subtle cursor-pointer text-center"
                >
                    Ignore
                </button>
                <button
                    onClick={handleTakeOrder}
                    className="px-4 py-3 bg-primary hover:scale-[1.03] active:scale-95 text-black text-[11px] font-black uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-primary/20 cursor-pointer text-center flex items-center justify-center gap-1.5"
                >
                    <FileSpreadsheet size={13} />
                    Take Order
                </button>
            </div>
        </div>
    );
}
