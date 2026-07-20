import { Volume2, VolumeX, LayoutGrid, Wallet, Bell, BellOff, MoreVertical, EyeOff, Clock, Map } from 'lucide-react';
import React, { useState, useRef, useEffect } from 'react';
import { useOrderStore } from '../../store/useOrderStore';

interface DispatchHeaderProps {
    readyCount: number;
    outForDeliveryCount: number;
    soundEnabled: boolean;
    onToggleSound: () => void;
    soundOnLimit: boolean;
    onToggleLimitSound: () => void;
    onToggleHeader: () => void;
    activeTab: 'queue' | 'ledger';
    onTabChange: (tab: 'queue' | 'ledger') => void;
    showLedgerTab?: boolean;
    sortOrder: 'asc' | 'desc';
    onSortOrderChange: (order: 'asc' | 'desc') => void;
    isOnline?: boolean;
    showMapToggle?: boolean;
    onToggleMapMode?: () => void;
}

const ActionMenu = ({
    soundEnabled,
    onToggleSound,
    soundOnLimit,
    onToggleLimitSound,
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
                        <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary/60">System Control</span>
                    </div>

                    <button
                        onClick={() => { onToggleSound(); }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all mb-1 ${soundEnabled ? 'bg-primary/10 text-primary font-bold' : 'hover:bg-surface-light text-text-muted hover:text-danger'}`}
                    >
                        {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
                        <span className="text-[11px] font-black uppercase tracking-wider">{soundEnabled ? 'Alerts: Online' : 'Alerts: Muted'}</span>
                    </button>

                    <button
                        onClick={() => { onToggleLimitSound(); }}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all mb-1 ${soundOnLimit ? 'bg-blue-500/10 text-blue-500 font-bold' : 'text-text-muted hover:bg-surface-light hover:text-blue-500'}`}
                    >
                        {soundOnLimit ? <Bell size={18} /> : <BellOff size={18} />}
                        <span className="text-[11px] font-black uppercase tracking-wider">{soundOnLimit ? 'Limit Alert: ON' : 'Limit Alert: OFF'}</span>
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
                                <option value={-1}>Business Date</option>
                                <option value={0} disabled={!currentResetTimestamp}>
                                    Current Session {!currentResetTimestamp ? '(Never Reset)' : ''}
                                </option>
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

export const DispatchHeader: React.FC<DispatchHeaderProps> = ({
    readyCount,
    outForDeliveryCount,
    soundEnabled,
    onToggleSound,
    soundOnLimit,
    onToggleLimitSound,
    onToggleHeader,
    activeTab,
    onTabChange,
    showLedgerTab = true,
    sortOrder,
    onSortOrderChange,
    isOnline,
    showMapToggle = false,
    onToggleMapMode
}) => {

    return (
        <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col">
                    <h1 className="text-xl md:text-3xl font-black text-text-main tracking-tighter uppercase leading-none">
                        Dispatch <span className="text-blue-500 italic">Terminal</span>
                    </h1>
                    <div className="flex items-center gap-2 mt-1">
                        <p className="text-text-muted text-[10px] font-black uppercase tracking-widest opacity-40 italic">Logistics Fulfillment Protocol</p>
                        <div className={`px-1.5 py-0.5 rounded border text-[7px] font-black uppercase tracking-widest flex items-center gap-1 ${isOnline ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500 animate-pulse'}`}>
                            <div className={`size-1 rounded-full ${isOnline ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]'}`}></div>
                            {isOnline ? 'Online' : 'Offline'}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2.5">
                    {/* Stats - Desktop View */}
                    <div className="hidden lg:flex items-center gap-3">
                        <div className="bg-surface border border-border-subtle py-2 px-4 rounded-xl flex flex-col items-center min-w-[100px]">
                            <span className="text-xl font-black text-text-main leading-none">{readyCount}</span>
                            <span className="text-[7px] font-black uppercase tracking-widest text-text-muted mt-1">Ready</span>
                        </div>
                        <div className="bg-blue-500/10 border border-blue-500/20 py-2 px-4 rounded-xl flex flex-col items-center min-w-[100px]">
                            <span className="text-xl font-black text-blue-500 leading-none">{outForDeliveryCount}</span>
                            <span className="text-[7px] font-black uppercase tracking-widest text-blue-500/60 mt-1">Dispatched</span>
                        </div>
                    </div>

                    {/* Live Map View Switcher Button */}
                    {showMapToggle && (
                        <button
                            onClick={onToggleMapMode}
                            className="flex items-center gap-2 px-3.5 h-10 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer border bg-surface-light border-border-subtle text-text-muted hover:border-primary hover:text-primary hover:shadow-lg hover:shadow-primary/5"
                            title="Live Rider Map"
                        >
                            <Map size={16} />
                            <span className="hidden sm:inline">Live Map</span>
                        </button>
                    )}

                    {/* View Toggle Button */}
                    {showLedgerTab && (
                        <button
                            onClick={() => onTabChange(activeTab === 'queue' ? 'ledger' : 'queue')}
                            className={`flex items-center gap-2.5 px-4 h-10 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer border ${activeTab === 'queue'
                                ? 'bg-surface-light border-border-subtle text-text-muted hover:border-primary hover:text-primary hover:shadow-lg hover:shadow-primary/5'
                                : 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/20 hover:bg-blue-500'}`}
                        >
                            {activeTab === 'queue' ? (
                                <>
                                    <Wallet size={16} />
                                    <span className="hidden sm:inline">Cash Ledger</span>
                                </>
                            ) : (
                                <>
                                    <LayoutGrid size={16} />
                                    <span className="hidden sm:inline">Active Queue</span>
                                </>
                            )}
                        </button>
                    )}

                    <ActionMenu
                        soundEnabled={soundEnabled}
                        onToggleSound={onToggleSound}
                        soundOnLimit={soundOnLimit}
                        onToggleLimitSound={onToggleLimitSound}
                        onToggleHeader={onToggleHeader}
                        sortOrder={sortOrder}
                        onSortOrderChange={onSortOrderChange}
                    />
                </div>
            </div>

            {/* Mobile Stats Grid */}
            <div className="grid grid-cols-2 lg:hidden gap-3">
                <div className="bg-surface border border-border-subtle p-3 rounded-2xl flex flex-col items-center">
                    <span className="text-2xl font-black text-text-main leading-tight">{readyCount}</span>
                    <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted">Ready Orders</span>
                </div>
                <div className="bg-blue-500/10 border border-blue-500/20 p-3 rounded-2xl flex flex-col items-center">
                    <span className="text-2xl font-black text-blue-500 leading-tight">{outForDeliveryCount}</span>
                    <span className="text-[8px] font-bold uppercase tracking-widest text-blue-500/60">Dispatched</span>
                </div>
            </div>
        </div>
    );
};
