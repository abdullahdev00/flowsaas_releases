import { Printer, Settings, Eye, EyeOff, MoreVertical, Clock, Filter, Check } from 'lucide-react';
import React, { useState, useRef, useEffect } from 'react';
import { useOrderStore } from '../../store/useOrderStore';

interface KitchenHeaderProps {
    orderCount: number;
    pendingCount: number;
    onConnectPrinter?: () => void;
    onOpenCalibration?: () => void;
    isPrinterConnected?: boolean;
    showSummary: boolean;
    onToggleSummary: () => void;
    onToggleHeader: () => void;
    sortOrder: 'asc' | 'desc';
    onSortOrderChange: (order: 'asc' | 'desc') => void;
    selectedOrderType: string;
    onOrderTypeChange: (type: string) => void;
    isOnline?: boolean;
}

const ActionMenu = ({
    onConnectPrinter,
    onOpenCalibration,
    isPrinterConnected,
    showSummary,
    onToggleSummary,
    onToggleHeader,
    sortOrder,
    onSortOrderChange
}: any) => {
    const { pulseHours, setPulseHours, currentResetTimestamp } = useOrderStore();
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        if (isOpen) document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    return (
        <div className="relative" ref={menuRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`flex items-center justify-center size-10 rounded-xl cursor-pointer transition-all border bg-surface-light border-border-subtle text-text-muted hover:text-primary hover:border-primary/50 ${isOpen ? 'ring-2 ring-primary/20 border-primary shadow-lg shadow-primary/10' : ''}`}
            >
                <MoreVertical size={20} />
            </button>

            {isOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] bg-surface-dark/95 backdrop-blur-xl border border-border-subtle rounded-2xl shadow-2xl p-2 z-[100] animate-in fade-in zoom-in-95 duration-200">
                    <div className="px-3 py-2 border-b border-border-subtle/50 mb-1">
                        <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary/60">System Matrix</span>
                    </div>

                    <button
                        onClick={() => { onConnectPrinter(); setIsOpen(false); }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all mb-1 ${isPrinterConnected ? 'bg-green-500/10 text-green-500 font-bold' : 'hover:bg-surface-light text-text-muted hover:text-primary'}`}
                    >
                        <Printer size={18} />
                        <span className="text-[11px] font-black uppercase tracking-wider">{isPrinterConnected ? 'Printer Active' : 'Setup Printer'}</span>
                    </button>

                    <button
                        onClick={() => { onOpenCalibration(); setIsOpen(false); }}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all mb-1 hover:bg-surface-light text-text-muted hover:text-primary"
                    >
                        <Settings size={18} />
                        <span className="text-[11px] font-black uppercase tracking-wider">Terminal Calibration</span>
                    </button>

                    <button
                        onClick={() => { onToggleSummary(); setIsOpen(false); }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all mb-1 ${showSummary ? 'bg-primary/10 text-primary font-bold' : 'text-text-muted hover:bg-surface-light hover:text-primary'}`}
                    >
                        {showSummary ? <EyeOff size={18} /> : <Eye size={18} />}
                        <span className="text-[11px] font-black uppercase tracking-wider">{showSummary ? 'Hide Summary' : 'Show Summary'}</span>
                    </button>

                    <button
                        onClick={() => { onSortOrderChange(sortOrder === 'asc' ? 'desc' : 'asc'); setIsOpen(false); }}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all mb-1 hover:bg-surface-light text-text-muted hover:text-primary"
                    >
                        <div className={`p-1 rounded-md bg-surface-lighter border border-border-subtle group-hover:border-primary/30 transition-all ${sortOrder === 'desc' ? 'rotate-180' : ''}`}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m3 16 4 4 4-4" /><path d="M7 20V4" /><path d="m21 8-4-4-4 4" /><path d="M17 4v16" /></svg>
                        </div>
                        <div className="flex flex-col items-start leading-none">
                            <span className="text-[11px] font-black uppercase tracking-wider">{sortOrder === 'asc' ? 'Oldest First' : 'Newest First'}</span>
                            <span className="text-[8px] opacity-60 font-medium uppercase mt-0.5 tracking-tighter">Switch to {sortOrder === 'asc' ? 'Newest' : 'Oldest'}</span>
                        </div>
                    </button>


                    <div className="h-px bg-border-subtle my-1 mx-2"></div>

                    <div className="px-3 py-1 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-text-muted shrink-0">
                            <Clock size={12} />
                            <span className="text-[9px] font-black uppercase tracking-wider italic">Pulse Range</span>
                        </div>
                        <div className="relative flex-1">
                            <select
                                value={pulseHours}
                                onChange={(e) => setPulseHours(parseInt(e.target.value))}
                                className="w-full bg-surface-light border border-border-subtle rounded-lg px-3 py-1.5 text-[10px] font-black uppercase appearance-none text-text-main focus:ring-1 focus:ring-primary focus:border-primary outline-none cursor-pointer"
                            >
                                <option value={0} disabled={!currentResetTimestamp}>
                                    Current {!currentResetTimestamp ? '(Never Reset)' : ''}
                                </option>
                                <option value={12}>12 Hours</option>
                                <option value={16}>16 Hours</option>
                                <option value={24}>24 Hours</option>
                            </select>
                            <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-text-muted">
                                <svg width="10" height="6" viewBox="0 0 10 6" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </div>
                        </div>
                    </div>

                    <div className="h-px bg-border-subtle my-1 mx-2"></div>

                    <button
                        onClick={() => { onToggleHeader(); setIsOpen(false); }}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all text-text-muted hover:bg-red-500/10 hover:text-red-500"
                    >
                        <EyeOff size={18} />
                        <span className="text-[11px] font-black uppercase tracking-wider">Hide Header</span>
                    </button>
                </div>
            )}
        </div>
    );
};

const FilterMenu = ({
    selectedOrderType,
    onOrderTypeChange
}: {
    selectedOrderType: string,
    onOrderTypeChange: (type: string) => void
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    const orderTypes = [
        { id: 'all', label: 'All Orders', color: 'bg-surface-lighter', dot: 'bg-text-muted/30' },
        { id: 'dine_in', label: 'Dine In', color: 'bg-blue-500/10', dot: 'bg-blue-500' },
        { id: 'pickup', label: 'Pickup', color: 'bg-orange-500/10', dot: 'bg-orange-500' },
        { id: 'delivery', label: 'Delivery', color: 'bg-purple-500/10', dot: 'bg-purple-500' },
        { id: 'kiosk', label: 'Kiosk', color: 'bg-emerald-500/10', dot: 'bg-emerald-500' }
    ];

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        if (isOpen) document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    const activeType = orderTypes.find(t => t.id === selectedOrderType);

    return (
        <div className="relative" ref={menuRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`flex items-center gap-2 px-4 h-10 rounded-xl cursor-pointer transition-all border bg-surface-light border-border-subtle text-text-muted hover:text-primary hover:border-primary/50 group ${isOpen ? 'ring-2 ring-primary/20 border-primary shadow-lg shadow-primary/10' : ''}`}
            >
                <Filter size={18} className={selectedOrderType !== 'all' ? 'text-primary' : ''} />
                <span className="text-[10px] font-black uppercase tracking-widest hidden sm:block">
                    {activeType?.label || 'Filter'}
                </span>
                {selectedOrderType !== 'all' && (
                    <div className="size-1.5 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(var(--primary-rgb),0.8)]" />
                )}
            </button>

            {isOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 bg-surface-dark/95 backdrop-blur-xl border border-border-subtle rounded-2xl shadow-2xl p-2 z-[100] animate-in fade-in zoom-in-95 duration-200">
                    <div className="px-3 py-2 border-b border-border-subtle/50 mb-1">
                        <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary/60">Service Filters</span>
                    </div>

                    <div className="space-y-1">
                        {orderTypes.map((type) => (
                            <button
                                key={type.id}
                                onClick={() => { onOrderTypeChange(type.id); setIsOpen(false); }}
                                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-all cursor-pointer group ${selectedOrderType === type.id ? 'bg-primary/5 text-primary' : 'hover:bg-surface-light text-text-muted hover:text-text-main'}`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`size-2 rounded-full ${type.dot} shadow-sm group-hover:scale-125 transition-transform`} />
                                    <span className="text-[11px] font-black uppercase tracking-wider">{type.label}</span>
                                </div>
                                {selectedOrderType === type.id && (
                                    <Check size={14} className="text-primary" />
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export const KitchenHeader: React.FC<KitchenHeaderProps> = ({
    orderCount,
    pendingCount,
    onConnectPrinter,
    onOpenCalibration,
    isPrinterConnected = false,
    showSummary,
    onToggleSummary,
    onToggleHeader,
    sortOrder,
    onSortOrderChange,
    selectedOrderType,
    onOrderTypeChange,
    isOnline
}) => {

    return (
        <div className="flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4 lg:items-center">
                <div className="flex-1">
                    <div className="flex flex-col">
                        <h1 className="text-xl md:text-3xl font-black text-text-main tracking-tighter uppercase leading-none">
                            Kitchen <span className="text-primary italic">Display</span>
                        </h1>
                        <div className="flex items-center gap-2 mt-1">
                            <p className="text-text-muted text-[8px] md:text-[10px] font-black uppercase tracking-widest opacity-40 italic">Fulfillment & Queue Management</p>
                            <div className={`px-1.5 py-0.5 rounded border text-[7px] font-black uppercase tracking-widest flex items-center gap-1 ${isOnline ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500 animate-pulse'}`}>
                                <div className={`size-1 rounded-full ${isOnline ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]'}`}></div>
                                {isOnline ? 'Online' : 'Offline'}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 md:gap-3">
                    <div className="hidden sm:flex items-center gap-2">
                        <div className="bg-surface border border-border-subtle py-2 px-4 rounded-xl flex flex-col items-center min-w-[90px]">
                            <span className="text-xl font-black text-text-main leading-none">{orderCount}</span>
                            <span className="text-[7px] font-black uppercase tracking-widest text-text-muted mt-1">All orders</span>
                        </div>
                        <div className="bg-primary/10 border border-primary/20 py-2 px-4 rounded-xl flex flex-col items-center min-w-[90px]">
                            <span className="text-xl font-black text-primary leading-none">{pendingCount}</span>
                            <span className="text-[7px] font-black uppercase tracking-widest text-primary/60 mt-1">New orders</span>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <FilterMenu
                            selectedOrderType={selectedOrderType}
                            onOrderTypeChange={onOrderTypeChange}
                        />

                        <ActionMenu
                            onConnectPrinter={onConnectPrinter}
                            onOpenCalibration={onOpenCalibration}
                            isPrinterConnected={isPrinterConnected}
                            showSummary={showSummary}
                            onToggleSummary={onToggleSummary}
                            onToggleHeader={onToggleHeader}
                            sortOrder={sortOrder}
                            onSortOrderChange={onSortOrderChange}
                        />
                    </div>
                </div>
            </div>

            {/* Mobile Stats Grid */}
            <div className="grid grid-cols-2 lg:hidden gap-3">
                <div className="bg-surface border border-border-subtle p-3 rounded-2xl flex flex-col items-center">
                    <span className="text-2xl font-black text-text-main leading-tight">{orderCount}</span>
                    <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted">All orders</span>
                </div>
                <div className="bg-primary/10 border border-primary/20 p-3 rounded-2xl flex flex-col items-center">
                    <span className="text-2xl font-black text-primary leading-tight">{pendingCount}</span>
                    <span className="text-[8px] font-bold uppercase tracking-widest text-primary/60">New orders</span>
                </div>
            </div>
        </div>
    );
};
