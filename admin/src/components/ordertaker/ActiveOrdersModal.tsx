import { useState, type FC, useEffect, useRef, useMemo } from 'react';
import { useOrderStore } from '../../store/useOrderStore';
import {
    History,
    X,
    PackageOpen,
    Printer,
    Utensils,
    ShoppingBag,
    Bike,
    LayoutGrid,
    Search,
    Settings,
    Check,
    Mic,
    MicOff,
    SlidersHorizontal,
    ArrowUpDown
} from 'lucide-react';
import { useConfig } from '../../context/ConfigContext';
import { useSpeechToText } from '../../hooks/useSpeechToText';
import { useAuth } from '../../context/AuthContext';
import OrderDetailsModal from '../orders/OrderDetailsModal';
import { usePlan } from '../../context/PlanContext';

interface ActiveOrdersModalProps {
    orders: any[];
    onClose: () => void;
    onEdit: (order: any) => void;
    onPrint: (order: any, type?: 'customer' | 'kot' | 'all') => void;
    config: {
        fetchActiveOrders: boolean;
        activeOrderTypes: string[];
        [key: string]: any;
    };
    onUpdateConfig: (config: any) => void;
    canEditOrder: boolean;
}

const ActiveOrdersModal: FC<ActiveOrdersModalProps> = ({ orders, onClose, onEdit, onPrint, config, onUpdateConfig, canEditOrder }) => {
    const { role, deliveryMethodAccess } = useAuth();
    const { plan } = usePlan();
    const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';
    const { pulseHours, setPulseHours, currentResetTimestamp } = useOrderStore();
    const isSuperAdmin = role === 'superadmin';

    const [filter, setFilter] = useState<'all' | 'dine_in' | 'pickup' | 'delivery'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isSortOpen, setIsSortOpen] = useState(false);
    const [sortBy, setSortBy] = useState<'time' | 'number'>('time');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [selectedOrderDetail, setSelectedOrderDetail] = useState<any | null>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    // Printing Animation and Selection States
    const [printingState, setPrintingState] = useState<Record<string, 'loading' | 'success' | null>>({});
    const [openPrintMenuId, setOpenPrintMenuId] = useState<string | null>(null);

    const handlePrintClick = (order: any, type: 'customer' | 'kot' | 'all') => {
        setOpenPrintMenuId(null);
        setPrintingState(prev => ({ ...prev, [order.id]: 'loading' }));
        
        onPrint(order, type);
        
        setTimeout(() => {
            setPrintingState(prev => ({ ...prev, [order.id]: 'success' }));
            setTimeout(() => {
                setPrintingState(prev => ({ ...prev, [order.id]: null }));
            }, 1200);
        }, 800);
    };

    const { isListening, isSupported, startListening, stopListening } = useSpeechToText(
        (transcript, isFinal) => {
            // Extract only numbers from the transcript
            const numbersOnly = transcript.replace(/\D/g, '');
            if (numbersOnly) {
                setSearchQuery(numbersOnly);
            } else if (isFinal && !isNaN(Number(transcript.trim()))) {
                setSearchQuery(transcript.trim());
            }
        },
        { continuous: true }
    );
    const { branding } = useConfig();

    const filteredOrders = useMemo(() => {
        const filtered = orders.filter(order => {
            const matchesFilter = filter === 'all' || order.deliveryMethod === filter;
            if (!matchesFilter) return false;

            if (!searchQuery.trim()) return true;
            const s = searchQuery.toLowerCase();
            const orderNum = (order.orderNumber || '').toString();
            const customer = (order.contactInfo?.fullName || '').toLowerCase();
            const table = (order.tableNumber || '').toString();

            return orderNum.includes(s) || customer.includes(s) || (table && `table ${table}`.includes(s)) || table.includes(s);
        });

        return [...filtered].sort((a: any, b: any) => {
            // Prioritize provisional (offline) orders at the top
            if (a.isProvisional && !b.isProvisional) return -1;
            if (!a.isProvisional && b.isProvisional) return 1;

            if (sortBy === 'number') {
                const orderA = String(a.orderNumber || '');
                const orderB = String(b.orderNumber || '');
                if (sortOrder === 'desc') {
                    return orderB.localeCompare(orderA, undefined, { numeric: true, sensitivity: 'base' });
                } else {
                    return orderA.localeCompare(orderB, undefined, { numeric: true, sensitivity: 'base' });
                }
            } else {
                const getTime = (o: any) => {
                    if (!o.createdAt) return 0;
                    if (o.createdAt.seconds) return o.createdAt.seconds * 1000 + (o.createdAt.nanoseconds || 0) / 1000000;
                    if (o.createdAt.toDate) return o.createdAt.toDate().getTime();
                    return new Date(o.createdAt).getTime();
                };

                const timeA = getTime(a);
                const timeB = getTime(b);

                if (sortOrder === 'desc') {
                    return timeB - timeA;
                } else {
                    return timeA - timeB;
                }
            }
        });
    }, [orders, filter, searchQuery, sortBy, sortOrder]);

    // Reset selection when filter/search/sort changes
    useEffect(() => {
        setSelectedIndex(0);
    }, [filter, searchQuery, sortBy, sortOrder]);

    // Auto-focus search and start voice on mount
    useEffect(() => {
        const timer = setTimeout(() => {
            if (config.autoFocusActiveOrders) {
                searchInputRef.current?.focus();
            }
            if (isSupported && !isSettingsOpen && config.autoVoiceActiveOrders) {
                startListening();
            }
        }, 300);
        return () => {
            clearTimeout(timer);
            stopListening();
        };
    }, [isSupported, config.autoFocusActiveOrders, config.autoVoiceActiveOrders]);

    // Re-focus search when closing settings
    useEffect(() => {
        if (!isSettingsOpen && config.autoFocusActiveOrders) {
            searchInputRef.current?.focus();
        }
    }, [isSettingsOpen, config.autoFocusActiveOrders]);

    // Keyboard Navigation & Shortcuts
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const key = e.key.toLowerCase();
            const ctrl = e.ctrlKey;
            const alt = e.altKey;

            // 1. Navigation
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex(prev => Math.min(prev + 1, filteredOrders.length - 1));
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex(prev => Math.max(prev - 1, 0));
            }

            // 2. Action for selected order
            else if (e.key === 'Enter') {
                const selected = filteredOrders[selectedIndex];
                if (selected && canEditOrder) {
                    e.preventDefault();
                    onEdit(selected);
                }
            } else if (ctrl && key === 'p') {
                const selected = filteredOrders[selectedIndex];
                if (selected) {
                    e.preventDefault();
                    onPrint(selected, 'customer');
                }
            } else if (ctrl && key === 'k') {
                const selected = filteredOrders[selectedIndex];
                if (selected && isRestaurant) {
                    e.preventDefault();
                    onPrint(selected, 'kot');
                }
            }

            // 3. Modal Controls
            else if (ctrl && key === 'f') {
                e.preventDefault();
                setIsFilterOpen(!isFilterOpen);
            } else if (alt && ['1', '2', '3', '4'].includes(key)) {
                e.preventDefault();
                const tabs: ('all' | 'dine_in' | 'pickup' | 'delivery')[] = ['all', 'dine_in', 'pickup', 'delivery'];
                setFilter(tabs[parseInt(key) - 1]);
            } else if (key === 'escape') {
                if (searchQuery) {
                    setSearchQuery('');
                } else if (!selectedOrderDetail) {
                    onClose();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [filteredOrders, selectedIndex, isFilterOpen, searchQuery, onClose, onEdit, onPrint, selectedOrderDetail]);

    const filterTabs = [
        { id: 'all' as const, label: 'All', icon: LayoutGrid },
        { id: 'dine_in' as const, label: 'Dine-In', icon: Utensils },
        { id: 'pickup' as const, label: 'Pickup', icon: ShoppingBag },
        { id: 'delivery' as const, label: 'Delivery', icon: Bike },
    ].filter(tab => tab.id === 'all' || isSuperAdmin || !deliveryMethodAccess || deliveryMethodAccess.includes(tab.id));

    // Reset filter if current filter is no longer allowed
    useEffect(() => {
        if (filter !== 'all' && !isSuperAdmin && deliveryMethodAccess && !deliveryMethodAccess.includes(filter)) {
            setFilter('all');
        }
    }, [deliveryMethodAccess, isSuperAdmin, filter]);

    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-dark/80 backdrop-blur-sm cursor-default"
            onClick={onClose}
        >
            <div
                className="bg-surface border border-border-subtle w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-border-subtle flex flex-col gap-4 bg-surface shrink-0">
                    <div className="flex justify-between items-center">
                        <div className="min-w-0">
                            <h2 className="text-[13px] sm:text-xl font-black text-text-main uppercase tracking-tighter flex items-center gap-1.5 sm:gap-2 leading-none whitespace-nowrap">
                                <History className="text-primary w-4.5 h-4.5 sm:w-6 sm:h-6 shrink-0" />
                                Active Orders
                            </h2>
                            <p className="text-[8px] sm:text-[9px] text-text-muted font-bold uppercase tracking-widest mt-1 opacity-50 whitespace-nowrap">
                                {canEditOrder ? 'You can Edit any Order' : 'View only mode'}
                            </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                onClick={() => { setIsFilterOpen(!isFilterOpen); if (!isFilterOpen) { setIsSettingsOpen(false); setIsSortOpen(false); } }}
                                className={`size-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${isFilterOpen ? 'bg-primary text-black' : 'hover:bg-surface-light text-text-muted'}`}
                                title="Toggle Filters (Ctrl+F)"
                            >
                                <SlidersHorizontal size={18} />
                            </button>
                            <button
                                onClick={() => { setIsSettingsOpen(!isSettingsOpen); if (!isSettingsOpen) { setIsFilterOpen(false); setIsSortOpen(false); } }}
                                className={`size-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${isSettingsOpen ? 'bg-primary text-black' : 'hover:bg-surface-light text-text-muted'}`}
                                title="Active Order Settings"
                            >
                                <Settings size={18} className={isSettingsOpen ? 'animate-spin-slow' : ''} />
                            </button>
                            <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center text-text-muted transition-colors cursor-pointer">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    {!isSettingsOpen && (
                        <div className="relative animate-in slide-in-from-top-2 duration-300">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={16} />
                            <input
                                ref={searchInputRef}
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search Name, Table or Order #..."
                                className="w-full bg-dark/40 border border-border-subtle rounded-2xl py-3.5 pl-12 pr-28 text-xs font-bold text-text-main placeholder:text-text-muted/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all shadow-inner"
                            />
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                                {searchQuery && (
                                    <button
                                        onClick={() => { setSearchQuery(''); searchInputRef.current?.focus(); }}
                                        className="p-1.5 rounded-lg text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer"
                                        title="Clear Search"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                                <button
                                    onClick={() => { setIsSortOpen(!isSortOpen); if (!isSortOpen) { setIsFilterOpen(false); setIsSettingsOpen(false); } }}
                                    className={`p-1.5 rounded-lg transition-all cursor-pointer ${isSortOpen ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main hover:bg-surface-light'}`}
                                    title="Sort Settings"
                                >
                                    <ArrowUpDown size={14} />
                                </button>
                                {isSupported && (
                                    <button
                                        onClick={() => isListening ? stopListening() : startListening()}
                                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${isListening ? 'bg-primary text-black scale-110' : 'text-text-muted hover:text-text-main hover:bg-surface-light'}`}
                                        title={isListening ? 'Stop Listening' : 'Start Voice Search'}
                                    >
                                        {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {!isSettingsOpen && isSortOpen && (
                        <div className="flex flex-col sm:flex-row gap-2 bg-dark/40 p-2 rounded-2xl border border-border-subtle w-full animate-in slide-in-from-top-2 duration-300">
                            {/* Sort By Field */}
                            <div className="flex-1 flex bg-surface p-1 rounded-xl border border-border-subtle items-center">
                                <span className="text-[8px] sm:text-[9px] font-black uppercase text-text-muted tracking-widest px-2 select-none">Sort By</span>
                                <div className="flex-1 flex gap-1">
                                    <button
                                        onClick={() => setSortBy('time')}
                                        className={`flex-1 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer ${sortBy === 'time' ? 'bg-primary text-black shadow-md shadow-primary/10' : 'text-text-muted hover:bg-surface-light'}`}
                                    >
                                        Time
                                    </button>
                                    <button
                                        onClick={() => setSortBy('number')}
                                        className={`flex-1 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer ${sortBy === 'number' ? 'bg-primary text-black shadow-md shadow-primary/10' : 'text-text-muted hover:bg-surface-light'}`}
                                    >
                                        Number
                                    </button>
                                </div>
                            </div>

                            {/* Sort Direction */}
                            <div className="flex-1 flex bg-surface p-1 rounded-xl border border-border-subtle items-center">
                                <span className="text-[8px] sm:text-[9px] font-black uppercase text-text-muted tracking-widest px-2 select-none">Order</span>
                                <div className="flex-1 flex gap-1">
                                    <button
                                        onClick={() => setSortOrder('desc')}
                                        className={`flex-1 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer ${sortOrder === 'desc' ? 'bg-primary text-black shadow-md shadow-primary/10' : 'text-text-muted hover:bg-surface-light'}`}
                                    >
                                        {sortBy === 'time' ? 'Latest' : 'Highest'}
                                    </button>
                                    <button
                                        onClick={() => setSortOrder('asc')}
                                        className={`flex-1 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer ${sortOrder === 'asc' ? 'bg-primary text-black shadow-md shadow-primary/10' : 'text-text-muted hover:bg-surface-light'}`}
                                    >
                                        {sortBy === 'time' ? 'Oldest' : 'Lowest'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {!isSettingsOpen && isFilterOpen && (
                        <div className="flex bg-dark/40 p-1 rounded-2xl border border-border-subtle w-full animate-in slide-in-from-top-2 duration-300">
                            {filterTabs.map((tab, idx) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setFilter(tab.id)}
                                    className={`flex-1 flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${filter === tab.id
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                        : 'text-text-muted hover:text-text-main hover:bg-surface-light group'
                                        }`}
                                >
                                    <tab.icon className="size-4" />
                                    <div className="flex items-center gap-1.5">
                                        <span className="hidden sm:inline">{tab.label}</span>
                                        <span className="text-[7px] opacity-30">Alt+{idx + 1}</span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-hidden flex flex-col bg-surface">
                    {isSettingsOpen ? (
                        <div className="flex-1 flex flex-col p-8 animate-in fade-in slide-in-from-bottom-4 duration-500 overflow-y-auto custom-scrollbar">
                            <div className="flex items-center justify-between mb-10 pb-6 border-b border-border-subtle">
                                <div className="space-y-1">
                                    <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary flex items-center gap-3">
                                        <Settings size={12} />
                                        Cloud Sync
                                    </h3>
                                    <p className="text-[7px] text-text-muted font-bold uppercase tracking-widest leading-none">Enable live order updates</p>
                                </div>
                                <button
                                    onClick={() => onUpdateConfig({ ...config, fetchActiveOrders: !config.fetchActiveOrders })}
                                    className={`relative w-10 min-w-[40px] h-5 rounded-full transition-all duration-300 ${config.fetchActiveOrders ? 'bg-primary' : 'bg-surface-lighter border border-border-subtle'}`}
                                >
                                    <div className={`absolute top-1 w-3 h-3 rounded-full transition-all duration-300 ${config.fetchActiveOrders ? 'left-6 bg-white shadow-sm' : 'left-1 bg-white'}`} />
                                </button>
                            </div>

                            {/* Time Window (Pulse) */}
                            <div className="flex bg-surface-light p-1 rounded-2xl border border-border-subtle w-full mb-8">
                                {[-1, 0, 24].map(h => {
                                    const isDisabled = h === 0 && !currentResetTimestamp;
                                    if (isDisabled && pulseHours === 0) {
                                        setTimeout(() => setPulseHours(24), 0);
                                    }
                                    return (
                                        <button
                                            key={h}
                                            onClick={() => !isDisabled && setPulseHours(h)}
                                            disabled={isDisabled}
                                            className={`flex-1 py-3.5 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all ${pulseHours === h ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-[1.02]' : 'text-text-muted hover:text-text-main hover:bg-surface-lighter'} ${isDisabled ? 'opacity-20 cursor-not-allowed' : 'cursor-pointer'}`}
                                            title={isDisabled ? "Counter never reset" : ""}
                                        >
                                            {h === -1 ? 'BUS' : (h === 0 ? 'CUR' : `${h}H`)}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="space-y-4">
                                {filterTabs.filter(t => t.id !== 'all').map(type => {
                                    const isSelected = config.activeOrderTypes?.includes(type.id);
                                    return (
                                        <div
                                            key={type.id}
                                            onClick={() => {
                                                const current = config.activeOrderTypes || [];
                                                const next = isSelected
                                                    ? current.filter((t: string) => t !== type.id)
                                                    : [...current, type.id];
                                                onUpdateConfig({ ...config, activeOrderTypes: next });
                                            }}
                                            className={`flex items-center justify-between p-5 rounded-2xl border transition-all cursor-pointer group ${isSelected ? 'bg-primary/5 border-primary/30' : 'bg-surface-light border-border-subtle hover:border-text-muted/30'}`}
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${isSelected ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                                    <type.icon size={18} />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className={`text-[11px] font-black uppercase tracking-widest ${isSelected ? 'text-primary' : 'text-text-main'}`}>{type.label}</span>
                                                    <span className="text-[8px] text-text-muted font-bold uppercase tracking-tighter opacity-50">Sync {type.label} updates</span>
                                                </div>
                                            </div>

                                            <button className={`size-6 rounded-lg flex items-center justify-center border transition-all ${isSelected ? 'bg-primary border-primary text-black scale-110 shadow-lg shadow-primary/30' : 'border-text-muted/30'}`}>
                                                {isSelected && <Check size={14} strokeWidth={4} />}
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="mt-8 space-y-4 pt-6 border-t border-border-subtle">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted mb-2">Automation & Focus</h4>

                                <button
                                    onClick={() => onUpdateConfig({ ...config, autoFocusActiveOrders: !config.autoFocusActiveOrders })}
                                    className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-all cursor-pointer ${config.autoFocusActiveOrders ? 'bg-primary/5 border-primary/30' : 'bg-surface-light border-border-subtle hover:border-text-muted/30'}`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`size-8 rounded-lg flex items-center justify-center ${config.autoFocusActiveOrders ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                            <Search size={14} />
                                        </div>
                                        <span className="text-[10px] font-black uppercase tracking-widest">Auto Focus Search</span>
                                    </div>
                                    <div className={`w-10 h-5 rounded-full relative transition-all ${config.autoFocusActiveOrders ? 'bg-primary' : 'bg-surface-lighter'}`}>
                                        <div className={`absolute top-1 size-3 rounded-full bg-white transition-all ${config.autoFocusActiveOrders ? 'right-1' : 'left-1'}`} />
                                    </div>
                                </button>

                                <button
                                    onClick={() => onUpdateConfig({ ...config, autoVoiceActiveOrders: !config.autoVoiceActiveOrders })}
                                    className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-all cursor-pointer ${config.autoVoiceActiveOrders ? 'bg-primary/5 border-primary/30' : 'bg-surface-light border-border-subtle hover:border-text-muted/30'}`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`size-8 rounded-lg flex items-center justify-center ${config.autoVoiceActiveOrders ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                            <Mic size={14} />
                                        </div>
                                        <span className="text-[10px] font-black uppercase tracking-widest">Auto Start Voice</span>
                                    </div>
                                    <div className={`w-10 h-5 rounded-full relative transition-all ${config.autoVoiceActiveOrders ? 'bg-primary' : 'bg-surface-lighter'}`}>
                                        <div className={`absolute top-1 size-3 rounded-full bg-white transition-all ${config.autoVoiceActiveOrders ? 'right-1' : 'left-1'}`} />
                                    </div>
                                </button>

                                <button
                                    onClick={() => onUpdateConfig({ ...config, showActiveOrdersPrint: !config.showActiveOrdersPrint })}
                                    className={`w-full flex items-center justify-between p-4 rounded-2xl border transition-all cursor-pointer ${config.showActiveOrdersPrint ? 'bg-primary/5 border-primary/30' : 'bg-surface-light border-border-subtle hover:border-text-muted/30'}`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`size-8 rounded-lg flex items-center justify-center ${config.showActiveOrdersPrint ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                                            <Printer size={14} />
                                        </div>
                                        <span className="text-[10px] font-black uppercase tracking-widest">Show Print Button</span>
                                    </div>
                                    <div className={`w-10 h-5 rounded-full relative transition-all ${config.showActiveOrdersPrint ? 'bg-primary' : 'bg-surface-lighter'}`}>
                                        <div className={`absolute top-1 size-3 rounded-full bg-white transition-all ${config.showActiveOrdersPrint ? 'right-1' : 'left-1'}`} />
                                    </div>
                                </button>
                            </div>

                            {!config.fetchActiveOrders && (
                                <div className="mt-8 p-5 bg-orange-500/5 border border-orange-500/10 rounded-2xl text-center">
                                    <p className="text-[9px] text-orange-400 font-bold uppercase tracking-widest animate-pulse">Orders will not be fetched from cloud while disabled.</p>
                                </div>
                            )}

                            <div className="mt-auto pt-10 text-center">
                                <p className="text-[8px] text-text-muted font-bold uppercase tracking-[0.2em] opacity-30">All changes are saved automatically</p>
                            </div>
                        </div>
                    ) : (
                        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 custom-scrollbar">
                            {filteredOrders.length === 0 ? (
                                <div className="py-24 text-center">
                                    <div className="size-20 bg-surface-light rounded-full flex items-center justify-center mx-auto mb-4 opacity-20">
                                        <PackageOpen className="w-10 h-10" />
                                    </div>
                                    <p className="font-black uppercase tracking-widest text-[10px] text-text-muted">No {filter !== 'all' ? filter.replace('_', ' ') : ''} orders found</p>
                                </div>
                            ) : (
                                filteredOrders.map((order: any, index: number) => (
                                    <div
                                        key={order.id}
                                        className={`border rounded-2xl p-3 sm:p-4 flex items-center justify-between group transition-all duration-300 relative ${index === selectedIndex
                                            ? 'bg-primary/10 border-primary ring-1 ring-primary/30 shadow-lg shadow-primary/5 translate-x-1'
                                            : 'bg-surface-light border-border-subtle hover:bg-surface-lighter'
                                            }`}
                                        onMouseEnter={() => setSelectedIndex(index)}
                                    >
                                        <div
                                            className="space-y-1 min-w-0 flex-1 mr-2 cursor-pointer no-select"
                                            onClick={() => setSelectedOrderDetail(order)}
                                        >
                                            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap mb-1">
                                                <span className={`text-[10px] sm:text-xs font-black uppercase tracking-tighter ${index === selectedIndex ? 'text-primary' : 'text-text-main'}`}>
                                                    #{order.orderNumber ? order.orderNumber.toString() : order.id.slice(-6).toUpperCase()}
                                                </span>
                                                {order.isProvisional && (
                                                    <span className="text-[7px] sm:text-[8px] px-1.5 sm:px-2 py-0.5 rounded-lg border border-orange-500/20 text-orange-400 uppercase font-black tracking-widest bg-orange-500/5 animate-pulse shrink-0">
                                                        Syncing...
                                                    </span>
                                                )}
                                                <span className={`text-[7px] sm:text-[8px] px-1.5 sm:px-2 py-0.5 rounded-lg border border-border-subtle text-primary uppercase font-black tracking-widest bg-primary/5 shrink-0`}>
                                                    {order.deliveryMethod}
                                                </span>
                                                {order.tableNumber && (
                                                    <span className="text-[7px] sm:text-[8px] px-1.5 sm:px-2 py-0.5 rounded-lg border border-border-subtle text-orange-400 uppercase font-black tracking-widest bg-orange-400/5 shrink-0">
                                                        Tab {order.tableNumber}
                                                    </span>
                                                )}
                                                <span className={`text-[7px] sm:text-[8px] px-1.5 sm:px-2 py-0.5 rounded-lg border font-black uppercase tracking-widest shrink-0 ${order.status === 'cooking' ? 'bg-orange-500/10 border-orange-500/20 text-orange-400' :
                                                    order.status === 'ready' ? 'bg-green-500/10 border-green-500/20 text-green-500' :
                                                        order.status === 'out_for_delivery' ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400' :
                                                            order.status === 'pending' ? 'bg-blue-500/10 border-blue-500/20 text-blue-400' :
                                                                'bg-surface border-border-subtle text-text-muted'
                                                    }`}>
                                                    {order.status || 'Active'}
                                                </span>
                                                <span className={`text-[7px] sm:text-[8px] px-1.5 sm:px-2 py-0.5 rounded-lg border font-black uppercase tracking-widest shrink-0 ${order.paymentStatus === 'paid' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' : 'bg-red-500/10 border-red-500/20 text-red-500'}`}>
                                                    {order.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                                                </span>
                                            </div>
                                            <p className={`text-xs sm:text-sm font-black uppercase tracking-tight truncate ${index === selectedIndex ? 'text-primary' : 'text-text-main'}`}>
                                                {order.contactInfo?.fullName || 'Customer'} • <span className="text-primary">{order.total?.toFixed(0) || '0'}</span>
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                                            {config.showActiveOrdersPrint !== false && (
                                                <div className="relative">
                                                    <button
                                                        onClick={(e) => { 
                                                            e.stopPropagation(); 
                                                            setOpenPrintMenuId(openPrintMenuId === order.id ? null : order.id); 
                                                        }}
                                                        className={`size-8 sm:size-10 rounded-xl bg-surface-light border border-border-subtle flex items-center justify-center transition-all cursor-pointer ${
                                                            index === selectedIndex ? 'border-primary/30 text-primary' : 'text-text-muted hover:text-text-main hover:bg-surface-lighter'
                                                        } ${printingState[order.id] ? 'scale-95' : ''}`}
                                                        title="Print Options"
                                                        disabled={!!printingState[order.id]}
                                                    >
                                                        {printingState[order.id] === 'loading' ? (
                                                            <div className="animate-spin text-primary">
                                                                <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                                                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" />
                                                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                                                </svg>
                                                            </div>
                                                        ) : printingState[order.id] === 'success' ? (
                                                            <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500 animate-in zoom-in-50 duration-200" />
                                                        ) : (
                                                            <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                                        )}
                                                    </button>
                                                    
                                                    {openPrintMenuId === order.id && (
                                                        <>
                                                            <div 
                                                                className="fixed inset-0 z-40" 
                                                                onClick={(e) => { e.stopPropagation(); setOpenPrintMenuId(null); }}
                                                            />
                                                            <div className="absolute right-full mr-2.5 top-1/2 -translate-y-1/2 z-50 bg-surface border border-border-subtle shadow-[0_10px_25px_-5px_rgba(0,0,0,0.5)] rounded-2xl p-1.5 flex flex-col gap-0.5 min-w-[140px] animate-in slide-in-from-right-2 fade-in duration-150">
                                                                <button
                                                                    onClick={(e) => { e.stopPropagation(); handlePrintClick(order, 'customer'); }}
                                                                    className="w-full text-left py-2 px-3 rounded-xl text-[9px] font-black uppercase tracking-wider hover:bg-primary hover:text-black hover:border-transparent transition-all flex items-center gap-2 cursor-pointer text-text-main hover:shadow-[0_2px_8px_rgba(var(--primary-rgb),0.2)]"
                                                                >
                                                                    <Printer size={12} />
                                                                    <span>Receipt</span>
                                                                </button>
                                                                {isRestaurant && (
                                                                    <>
                                                                        <button
                                                                            onClick={(e) => { e.stopPropagation(); handlePrintClick(order, 'kot'); }}
                                                                            className="w-full text-left py-2 px-3 rounded-xl text-[9px] font-black uppercase tracking-wider hover:bg-primary hover:text-black hover:border-transparent transition-all flex items-center gap-2 cursor-pointer text-text-main hover:shadow-[0_2px_8px_rgba(var(--primary-rgb),0.2)]"
                                                                        >
                                                                            <Utensils size={12} />
                                                                            <span>Kitchen KOT</span>
                                                                        </button>
                                                                        <div className="h-px bg-border-subtle my-0.5" />
                                                                        <button
                                                                            onClick={(e) => { e.stopPropagation(); handlePrintClick(order, 'all'); }}
                                                                            className="w-full text-left py-2 px-3 rounded-xl text-[9px] font-black uppercase tracking-wider hover:bg-primary hover:text-black hover:border-transparent transition-all flex items-center gap-2 cursor-pointer text-text-main hover:shadow-[0_2px_8px_rgba(var(--primary-rgb),0.2)]"
                                                                        >
                                                                            <LayoutGrid size={12} />
                                                                            <span>Print Both</span>
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                            {canEditOrder && (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); onEdit(order); }}
                                                    className={`px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl font-black uppercase text-[9px] sm:text-[10px] tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg cursor-pointer ${index === selectedIndex ? 'bg-primary text-black shadow-primary/20' : 'bg-surface-lighter text-text-muted hover:text-text-main border border-border-subtle'}`}
                                                >
                                                    {index === selectedIndex ? 'Edit' : 'Edit'}
                                                </button>
                                            )}
                                        </div>
                                        {index === selectedIndex && (
                                            <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-8 bg-primary rounded-full" />
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    )}
                </div>

                <div className="p-4 bg-dark/20 border-t border-border-subtle text-center">
                    <p className="text-[8px] text-text-muted font-black uppercase tracking-[0.3em]">{branding.restaurantName} POS Terminal — Filtered View</p>
                </div>
            </div>

            {/* Order Details Overlay */}
            {selectedOrderDetail && (
                <OrderDetailsModal
                    order={selectedOrderDetail}
                    onClose={() => setSelectedOrderDetail(null)}
                />
            )}
        </div>
    );
};

export default ActiveOrdersModal;
