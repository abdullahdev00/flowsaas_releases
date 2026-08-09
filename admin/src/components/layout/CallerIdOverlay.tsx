import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneCall, FileSpreadsheet, X } from 'lucide-react';
import { collection, getDocs, query, where, limit } from 'firebase/firestore';
import { db } from '../../firebase';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { isTauriEnvironment } from '../../utils/tauriUtils';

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
        let unsubTauri: (() => void) | null = null;

        const handleIncomingCall = async (event: Event) => {
            const customEvent = event as CustomEvent;
            const detail = customEvent.detail;
            if (detail && detail.phone) {
                let phone = detail.phone;
                let customerExists = detail.customerExists;
                let customerName = detail.customerName;
                let customerObj = detail.customer;

                // Try resolving customer details from frontend database based on the active mode
                if (!customerExists || customerName === 'New Customer') {
                    console.log('[CallerID Overlay] Resolving customer from frontend database for:', phone);
                    try {
                        const { isSqliteLocalEnabled, isMongoLocalEnabled, mongoIp } = useLocalServerStore.getState();
                        let cleanNum = phone.replace(/[\s-+]/g, '');
                        if (cleanNum.startsWith('92')) cleanNum = cleanNum.slice(2);
                        if (cleanNum.startsWith('0')) cleanNum = cleanNum.slice(1);
                        const searchValues = ['0' + cleanNum, '+92' + cleanNum, '92' + cleanNum, cleanNum];

                        let matchedCustomer: any = null;

                        // 1. Try SQLite Local Mode
                        if (isSqliteLocalEnabled) {
                            try {
                                const { sqliteService } = await import('../../services/sqliteService');
                                await sqliteService.initialize();
                                for (const val of searchValues) {
                                    const wild = `%${val}%`;
                                    const rows = await sqliteService.query(
                                        "SELECT data FROM customers WHERE data LIKE ? LIMIT 1",
                                        [wild]
                                    );
                                    if (rows && rows.length > 0) {
                                        matchedCustomer = JSON.parse(rows[0].data);
                                        break;
                                    }
                                }
                            } catch (sqliteErr) {
                                console.warn('[CallerID Overlay] SQLite query failed:', sqliteErr);
                            }
                        }
                        // 2. Try MongoDB Local Mode
                        else if (isMongoLocalEnabled && mongoIp) {
                            try {
                                const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1') ? '127.0.0.1' : mongoIp;
                                for (const val of searchValues) {
                                    const response = await fetch(`http://${targetIp}:3001/api/customers?search=${encodeURIComponent(val)}&limit=1`);
                                    const data = await response.json();
                                    if (data.success && data.data && data.data.length > 0) {
                                        const c = data.data[0];
                                        matchedCustomer = {
                                            ...c,
                                            id: c.id || c._id
                                        };
                                        break;
                                    }
                                }
                            } catch (mongoErr) {
                                console.warn('[CallerID Overlay] Mongo query failed:', mongoErr);
                            }
                        }
                        // 3. Fallback to Cloud Firebase
                        else {
                            const q = query(collection(db, 'users'), where('phoneNumber', 'in', searchValues), limit(1));
                            const snap = await getDocs(q);
                            if (!snap.empty) {
                                matchedCustomer = { id: snap.docs[0].id, ...snap.docs[0].data() };
                            } else {
                                const q2 = query(collection(db, 'users'), where('whatsappNumber', 'in', searchValues), limit(1));
                                const snap2 = await getDocs(q2);
                                if (!snap2.empty) {
                                    matchedCustomer = { id: snap2.docs[0].id, ...snap2.docs[0].data() };
                                }
                            }
                        }

                        if (matchedCustomer) {
                            console.log('[CallerID Overlay] Resolved customer successfully:', matchedCustomer.displayName || matchedCustomer.fullName);
                            customerExists = true;
                            customerName = matchedCustomer.displayName || matchedCustomer.fullName || matchedCustomer.name || 'Registered Customer';
                            customerObj = matchedCustomer;
                        }
                    } catch (err) {
                        console.error('[CallerID Overlay] Customer resolution error:', err);
                    }
                }

                setActiveCall({
                    phone,
                    customerExists,
                    customerName,
                    customer: customerObj,
                    timestamp: detail.timestamp || Date.now()
                });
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

        if (isTauriEnvironment()) {
            import('@tauri-apps/api/event').then(({ listen }) => {
                listen('tauri_incoming_call', (evt: any) => {
                    if (evt.payload && evt.payload.phone) {
                        handleIncomingCall({ detail: evt.payload } as any);
                    }
                }).then(unsub => {
                    unsubTauri = unsub;
                });
            }).catch(() => {});
        }

        window.addEventListener('incoming-call-detected', handleIncomingCall);
        return () => {
            if (unsubTauri) unsubTauri();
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

    const dismissOverlay = useCallback(() => {
        setVisible(false);
        setTimeout(() => {
            setActiveCall(null);
        }, 500); // Wait for exit animation
    }, []);

    const handleTakeOrder = useCallback(() => {
        if (activeCall) {
            // Clean phone number to pass in query
            const cleanPhone = activeCall.phone.replace(/\s+/g, '');
            const nameParam = activeCall.customerName && activeCall.customerName !== 'New Customer'
                ? `&callerName=${encodeURIComponent(activeCall.customerName)}`
                : '';
            navigate(`/order-taker?callerPhone=${cleanPhone}${nameParam}&callTime=${Date.now()}`);
            dismissOverlay();
        }
    }, [activeCall, navigate, dismissOverlay]);

    // Global keyboard listener for Enter (Take Order) and Escape (Ignore)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!visible || !activeCall) return;

            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleTakeOrder();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                dismissOverlay();
            }
        };

        window.addEventListener('keydown', handleKeyDown, true);
        return () => {
            window.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [visible, activeCall, handleTakeOrder, dismissOverlay]);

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
                        {activeCall.customerName && activeCall.customerName !== 'New Customer' ? activeCall.customerName : activeCall.phone}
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
                            Phone: <span className="text-text-main">{activeCall.phone}</span>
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
