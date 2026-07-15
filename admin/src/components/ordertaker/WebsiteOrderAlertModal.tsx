import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, Printer, X, Settings, Volume2, VolumeX, Minimize2 } from 'lucide-react';
import { usePlan } from '../../context/PlanContext';

interface Order {
    id: string;
    orderNumber: string;
    source: 'qr' | 'website';
    contactInfo?: {
        fullName?: string;
    };
    total?: number;
}

interface WebsiteOrderAlertModalProps {
    pendingOrders: Order[];
    onAccept: (orderId: string) => void;
    onCancel: (orderId: string) => void;
    onPrint: (orderId: string, printTarget: 'customer' | 'kot' | 'all') => void;
    onViewDetails?: (orderId: string) => void;
}

export const WebsiteOrderAlertModal: React.FC<WebsiteOrderAlertModalProps> = ({
    pendingOrders,
    onAccept,
    onCancel,
    onPrint,
    onViewDetails,
}) => {
    const { plan } = usePlan();
    const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';
    const [confirmingCancelId, setConfirmingCancelId] = useState<string | null>(null);
    const [showSettings, setShowSettings] = useState(false);
    const [activePrintDropdownId, setActivePrintDropdownId] = useState<string | null>(null);
    
    // Minimize state
    const [isMinimized, setIsMinimized] = useState(() => {
        const saved = localStorage.getItem('website_alert_minimized');
        return saved === 'true';
    });

    useEffect(() => {
        localStorage.setItem('website_alert_minimized', String(isMinimized));
    }, [isMinimized]);

    // Handle outside clicks to close the print dropdown
    useEffect(() => {
        if (!activePrintDropdownId) return;
        const handleOutsideClick = () => setActivePrintDropdownId(null);
        window.addEventListener('click', handleOutsideClick);
        return () => window.removeEventListener('click', handleOutsideClick);
    }, [activePrintDropdownId]);

    // Persistent Settings
    const [alertConfig, setAlertConfig] = useState(() => {
        const saved = localStorage.getItem('website_alert_config');
        return saved ? JSON.parse(saved) : {
            showAccept: true,
            showPrint: true,
            showCancel: true,
            soundEnabled: true,
        };
    });

    useEffect(() => {
        localStorage.setItem('website_alert_config', JSON.stringify(alertConfig));
    }, [alertConfig]);

    const prevCountRef = useRef(pendingOrders.length);

    useEffect(() => {
        if (pendingOrders.length > prevCountRef.current && alertConfig.soundEnabled) {
            // Professional beep sound
            const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
            audio.play().catch(() => {});
        }
        prevCountRef.current = pendingOrders.length;
    }, [pendingOrders.length, alertConfig.soundEnabled]);

    useEffect(() => {
        if (isMinimized || pendingOrders.length === 0) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            const activeEl = document.activeElement;
            const isTyping = activeEl && (
                activeEl.tagName === 'INPUT' || 
                activeEl.tagName === 'TEXTAREA' || 
                activeEl.getAttribute('contenteditable') === 'true'
            );
            if (isTyping) return;

            const targetOrder = pendingOrders[0];

            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                onAccept(targetOrder.id);
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
                e.preventDefault();
                e.stopPropagation();
                onPrint(targetOrder.id, isRestaurant ? 'all' : 'customer');
            }
        };

        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [isMinimized, pendingOrders, onAccept, onPrint, isRestaurant]);

    if (pendingOrders.length === 0) return null;

    // Render Minimized Top Notification Bar
    if (isMinimized) {
        return (
            <div 
                onClick={() => setIsMinimized(false)}
                className="fixed top-4 right-4 z-[9999] bg-[#111111]/95 border border-primary/30 backdrop-blur-xl rounded-2xl p-3.5 shadow-2xl cursor-pointer flex items-center gap-3 transition-all duration-300 hover:scale-[1.03] hover:border-primary/60 active:scale-95 animate-in slide-in-from-top duration-300"
            >
                <div className="relative size-8 shrink-0">
                    <div className="absolute inset-0 bg-primary rounded-full animate-ping opacity-25"></div>
                    <div className="relative size-8 bg-primary/10 text-primary rounded-full flex items-center justify-center border border-primary/20">
                        <Bell size={15} className="animate-bounce" />
                    </div>
                    <div className="absolute -top-1 -right-1 bg-primary text-black text-[7px] font-black size-3.5 rounded-full flex items-center justify-center border-2 border-[#111111] shadow-md">
                        {pendingOrders.length}
                    </div>
                </div>
                <div className="text-left pr-2">
                    <p className="text-[10px] font-black text-white uppercase tracking-tight leading-none">
                        New Online Orders
                    </p>
                    <p className="text-[8px] text-primary font-black uppercase tracking-wider mt-1.5 animate-pulse">
                        {pendingOrders.length} Pending Acceptance
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
            <div className="w-full max-w-md bg-[#111111] border border-white/10 rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-500 flex flex-col max-h-[90vh]">
                {/* Header - Ultra Compact Row */}
                <div className="p-2.5 px-4 flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-primary/5 to-transparent shrink-0">
                    <div className="relative size-8 shrink-0">
                        <div className="absolute inset-0 bg-primary rounded-full animate-ping opacity-20"></div>
                        <div className="relative size-8 bg-primary/10 text-primary rounded-full flex items-center justify-center border border-primary/20">
                            <Bell size={16} className="animate-bounce" />
                        </div>
                        <div className="absolute -top-1 -right-1 bg-primary text-black text-[7px] font-black size-3.5 rounded-full flex items-center justify-center border-2 border-[#111111] shadow-lg">
                            {pendingOrders.length}
                        </div>
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-black text-white uppercase tracking-tight leading-none">
                            New Online Orders
                        </h3>
                        <p className="text-[7px] text-white/30 font-black uppercase tracking-[0.2em] leading-tight mt-0.5">
                            Action Required
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button 
                            type="button"
                            onClick={() => setIsMinimized(true)}
                            className="size-8 flex items-center justify-center rounded-xl bg-white/5 text-white/30 hover:text-white hover:bg-white/10 transition-all active:scale-95 cursor-pointer"
                            title="Minimize Alert"
                        >
                            <Minimize2 size={15} />
                        </button>
                        <button 
                            type="button"
                            onClick={() => setShowSettings(!showSettings)}
                            className={`size-8 flex items-center justify-center rounded-xl transition-all duration-300 cursor-pointer ${showSettings ? 'bg-primary text-black' : 'bg-white/5 text-white/30 hover:text-white hover:bg-white/10'}`}
                            title="Alert Settings"
                        >
                            <Settings size={16} className={showSettings ? 'rotate-90' : 'rotate-0'} />
                        </button>
                    </div>
                </div>

                {/* Content Area */}
                <div className={`relative flex-1 overflow-hidden transition-all duration-500 ease-in-out ${showSettings ? 'min-h-[420px]' : 'min-h-[100px]'}`}>
                    {/* Settings Panel */}
                    <div className={`absolute inset-0 z-10 bg-[#111111] p-5 overflow-y-auto transition-all duration-500 ease-in-out ${showSettings ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-full pointer-events-none'}`}>
                        <div className="space-y-6">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-primary">
                                    <Settings size={14} />
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">Quick Settings</span>
                                </div>
                                <button 
                                    type="button"
                                    onClick={() => setShowSettings(false)} 
                                    className="px-3 py-1 bg-white/5 hover:bg-white/10 text-white/40 hover:text-white text-[9px] font-black uppercase rounded-lg transition-all cursor-pointer"
                                >
                                    Done
                                </button>
                            </div>
                            
                            <div className="space-y-1.5">
                                <span className="text-[9px] font-black text-white/20 uppercase tracking-widest block mb-3">Visible Action Buttons</span>
                                <div className="grid grid-cols-1 gap-2">
                                    {[
                                        { key: 'showAccept', label: 'Accept Order', icon: Check, color: 'text-primary' },
                                        { key: 'showPrint', label: 'Print Receipt', icon: Printer, color: 'text-blue-400' },
                                        { key: 'showCancel', label: 'Cancel Order', icon: X, color: 'text-red-400' },
                                    ].map((item) => (
                                        <button
                                            key={item.key}
                                            type="button"
                                            onClick={() => setAlertConfig((prev: any) => ({ ...prev, [item.key]: !prev[item.key] }))}
                                            className={`flex items-center justify-between p-3 rounded-2xl border transition-all duration-300 cursor-pointer ${alertConfig[item.key] ? 'bg-white/5 border-white/10' : 'bg-transparent border-white/5 opacity-40'}`}
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className={`size-7 rounded-xl flex items-center justify-center bg-white/5 ${alertConfig[item.key] ? item.color : 'text-white/20'}`}>
                                                    <item.icon size={14} />
                                                </div>
                                                <span className={`text-[11px] font-bold ${alertConfig[item.key] ? 'text-white' : 'text-white/40'}`}>{item.label}</span>
                                            </div>
                                            <div className={`w-8 h-4 rounded-full p-1 transition-all duration-300 ${alertConfig[item.key] ? 'bg-primary/20' : 'bg-white/5'}`}>
                                                <div className={`size-2 rounded-full transition-all duration-300 ${alertConfig[item.key] ? 'bg-primary translate-x-4' : 'bg-white/20 translate-x-0'}`} />
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <span className="text-[9px] font-black text-white/20 uppercase tracking-widest block mb-3">Sound & Feedback</span>
                                <button
                                    type="button"
                                    onClick={() => setAlertConfig((prev: any) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
                                    className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-all duration-300 cursor-pointer ${alertConfig.soundEnabled ? 'bg-white/5 border-white/10' : 'bg-transparent border-white/5 opacity-40'}`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`size-7 rounded-xl flex items-center justify-center bg-white/5 ${alertConfig.soundEnabled ? 'text-orange-400' : 'text-white/20'}`}>
                                            {alertConfig.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                                        </div>
                                        <span className={`text-[11px] font-bold ${alertConfig.soundEnabled ? 'text-white' : 'text-white/40'}`}>Notification Sound</span>
                                    </div>
                                    <div className={`w-8 h-4 rounded-full p-1 transition-all duration-300 ${alertConfig.soundEnabled ? 'bg-orange-500/20' : 'bg-white/5'}`}>
                                        <div className={`size-2 rounded-full transition-all duration-300 ${alertConfig.soundEnabled ? 'bg-orange-500 translate-x-4' : 'bg-white/20 translate-x-0'}`} />
                                    </div>
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Order List */}
                    <div className="max-h-[60vh] overflow-y-auto p-3 space-y-2.5 scrollbar-thin scrollbar-track-white/5 scrollbar-thumb-white/10 hover:scrollbar-thumb-primary/50 transition-colors">
                        {pendingOrders.map((order) => (
                            <div 
                                key={order.id} 
                                onClick={() => onViewDetails?.(order.id)}
                                className="bg-white/5 border border-white/5 rounded-2xl p-3.5 flex items-center justify-between group hover:border-primary/30 transition-all duration-300 cursor-pointer"
                            >
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-base font-bold text-white tracking-tight">#{order.orderNumber}</span>
                                        <span className={`text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-md border ${order.source === 'qr' ? 'bg-orange-500/10 text-orange-500 border-orange-500/20' : 'bg-blue-500/10 text-blue-500 border-blue-500/20'}`}>
                                            {order.source === 'qr' ? 'QR' : 'WEB'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-white/30 text-[10px] font-medium">
                                        <span className="truncate max-w-[100px]">{order.contactInfo?.fullName || 'Guest'}</span>
                                        <span>•</span>
                                        <span className="text-white/60 font-bold">{order.total?.toLocaleString()}</span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0 relative">
                                    {confirmingCancelId === order.id ? (
                                        <div className="flex items-center gap-1.5 animate-in fade-in slide-in-from-right-2 duration-300">
                                            <button 
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setConfirmingCancelId(null);
                                                }}
                                                className="px-3 h-8 bg-white/5 text-white/50 text-[9px] font-black uppercase rounded-lg hover:bg-white/20 hover:text-white transition-all duration-200 active:scale-95 cursor-pointer"
                                            >
                                                No
                                            </button>
                                            <button 
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onCancel(order.id);
                                                    setConfirmingCancelId(null);
                                                }}
                                                className="px-3 h-8 bg-red-500 text-white text-[9px] font-black uppercase rounded-lg hover:bg-red-600 hover:scale-105 hover:shadow-[0_0_15px_rgba(239,68,68,0.4)] transition-all duration-200 active:scale-95 cursor-pointer"
                                            >
                                                Confirm
                                            </button>
                                        </div>
                                    ) : activePrintDropdownId === order.id ? (
                                        <div className="flex items-center gap-1.5 animate-in fade-in slide-in-from-right-2 duration-300">
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onPrint(order.id, 'customer');
                                                    setActivePrintDropdownId(null);
                                                }}
                                                className="px-2.5 h-8 bg-white/10 hover:bg-primary hover:text-black text-[9px] font-black uppercase rounded-xl transition-all cursor-pointer flex items-center justify-center"
                                            >
                                                Receipt
                                            </button>
                                            {isRestaurant && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onPrint(order.id, 'kot');
                                                            setActivePrintDropdownId(null);
                                                        }}
                                                        className="px-2.5 h-8 bg-white/10 hover:bg-primary hover:text-black text-[9px] font-black uppercase rounded-xl transition-all cursor-pointer flex items-center justify-center"
                                                    >
                                                        KOT
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onPrint(order.id, 'all');
                                                            setActivePrintDropdownId(null);
                                                        }}
                                                        className="px-2.5 h-8 bg-primary text-black hover:scale-105 text-[9px] font-black uppercase rounded-xl transition-all cursor-pointer flex items-center justify-center"
                                                    >
                                                        Both
                                                    </button>
                                                </>
                                            )}
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setActivePrintDropdownId(null);
                                                }}
                                                className="size-8 bg-[#1f1f1f] hover:bg-white/10 text-white/50 hover:text-white rounded-xl flex items-center justify-center transition-all cursor-pointer border border-white/5"
                                                title="Back"
                                            >
                                                <X size={14} />
                                            </button>
                                        </div>
                                    ) : (
                                        <>
                                            {alertConfig.showCancel && (
                                                <button 
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setConfirmingCancelId(order.id);
                                                    }}
                                                    className="size-9 bg-red-500/5 text-red-500/50 rounded-xl hover:bg-red-500/10 hover:text-red-500 transition-all active:scale-90 flex items-center justify-center border border-white/5 cursor-pointer"
                                                    title="Cancel Order"
                                                >
                                                    <X size={16} />
                                                </button>
                                            )}
                                            {alertConfig.showPrint && (
                                                <button 
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setActivePrintDropdownId(order.id);
                                                    }}
                                                    className="size-9 bg-white/5 text-white/60 rounded-xl hover:bg-white/10 hover:text-white transition-all active:scale-90 flex items-center justify-center border border-white/5 cursor-pointer"
                                                    title="Print Options"
                                                >
                                                    <Printer size={16} />
                                                </button>
                                            )}
                                            {alertConfig.showAccept && (
                                                <button 
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onAccept(order.id);
                                                    }}
                                                    className="px-4 h-9 bg-primary text-black font-black uppercase text-[10px] tracking-widest rounded-xl hover:bg-primary hover:scale-105 hover:shadow-[0_0_20px_rgba(var(--primary-rgb),0.3)] transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
                                                >
                                                    <Check size={14} strokeWidth={4} />
                                                    Accept
                                                </button>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};
