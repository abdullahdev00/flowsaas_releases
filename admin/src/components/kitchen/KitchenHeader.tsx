import React from 'react';

interface KitchenHeaderProps {
    orderCount: number;
    pendingCount: number;
    autoPrint: boolean;
    onToggleAutoPrint: () => void;
    soundEnabled: boolean;
    onToggleSound: () => void;
    onConnectPrinter?: () => void;
    isPrinterConnected?: boolean;
}

const testBeep = () => {
    const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
    audio.play().catch(e => {
        console.error('Manual audio play failed:', e);
        alert('Browser is blocking sound. Please click anywhere on the page and try again.');
    });
};

export const KitchenHeader: React.FC<KitchenHeaderProps> = ({
    orderCount,
    pendingCount,
    autoPrint,
    onToggleAutoPrint,
    soundEnabled,
    onToggleSound,
    onConnectPrinter,
    isPrinterConnected = false
}) => {
    return (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                    <div className="size-3 rounded-full bg-primary animate-pulse shadow-[0_0_10px_rgba(212,175,55,0.5)]"></div>
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Live Feed Active</span>
                </div>
                <h1 className="text-4xl md:text-6xl font-black text-white tracking-tighter uppercase leading-none">
                    Kitchen <span className="text-primary italic">Display</span>
                </h1>
                <p className="text-gray-500 text-xs mt-2 font-black uppercase tracking-widest opacity-40 italic">Real-time Fulfillment Analytics & Queue Management</p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
                {/* Auto Print Control */}
                <div className="bg-white/5 border border-white/10 p-4 rounded-2xl flex items-center gap-4 hover:border-primary/20 transition-all group">
                    <div className="flex flex-col">
                        <span className="text-[8px] font-black uppercase tracking-widest text-primary leading-none mb-1">Automation</span>
                        <span className="text-[10px] font-bold text-white uppercase tracking-tight">Auto Print KOT</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            checked={autoPrint}
                            onChange={onToggleAutoPrint}
                            className="sr-only peer"
                        />
                        <div className="w-10 h-5 bg-white/10 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-gray-600 after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary peer-checked:after:bg-black border border-white/5"></div>
                    </label>
                </div>

                {/* Sound Controls Combined */}
                <div className="bg-white/5 border border-white/10 p-2 md:p-3 rounded-2xl flex items-center gap-2 md:gap-4 hover:border-primary/20 transition-all group">
                    <button
                        onClick={onToggleSound}
                        className={`flex items-center gap-2 p-2 rounded-xl transition-all ${soundEnabled ? 'bg-primary/10 text-primary' : 'bg-red-500/10 text-red-500'}`}
                    >
                        <span className="material-symbols-outlined text-xl">
                            {soundEnabled ? 'volume_up' : 'volume_off'}
                        </span>
                        <span className="text-[10px] font-bold uppercase hidden sm:inline">
                            {soundEnabled ? 'Sound On' : 'Muted'}
                        </span>
                    </button>

                    <div className="w-[1px] h-8 bg-white/10"></div>

                    <button
                        onClick={testBeep}
                        className="p-2 text-primary/60 hover:text-primary transition-colors flex flex-col items-center group/test"
                        title="Test Sound"
                    >
                        <span className="material-symbols-outlined text-xl group-active/test:scale-90 transition-transform">play_circle</span>
                        <span className="text-[7px] font-black uppercase tracking-tighter">Test</span>
                    </button>
                </div>

                {/* Printer Connection */}
                <div className="bg-white/5 border border-white/10 p-2 md:p-4 rounded-2xl flex items-center gap-4 hover:border-primary/20 transition-all group">
                    <div className="flex flex-col">
                        <span className="text-[8px] font-black uppercase tracking-widest text-primary leading-none mb-1 text-center">Hardware</span>
                        <button
                            onClick={onConnectPrinter}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all ${isPrinterConnected
                                ? 'bg-green-500/10 border-green-500/20 text-green-500'
                                : 'bg-primary/10 border-primary/20 text-primary hover:bg-primary/20'
                                }`}
                        >
                            <span className="material-symbols-outlined text-base">
                                {isPrinterConnected ? 'print_connect' : 'print'}
                            </span>
                            <span className="text-[10px] font-black uppercase tracking-tighter">
                                {isPrinterConnected ? 'Printer Ready' : 'Setup Printer'}
                            </span>
                        </button>
                    </div>
                </div>

                <div className="bg-surface border border-white/5 p-4 rounded-2xl flex flex-col items-center min-w-[120px]">
                    <span className="text-3xl font-black text-white">{orderCount}</span>
                    <span className="text-[8px] font-black uppercase tracking-widest text-gray-500">Active Tickets</span>
                </div>
                <div className="bg-primary/10 border border-primary/20 p-4 rounded-2xl flex flex-col items-center min-w-[120px]">
                    <span className="text-3xl font-black text-primary">{pendingCount}</span>
                    <span className="text-[8px] font-black uppercase tracking-widest text-primary/60">New Requests</span>
                </div>
            </div>
        </div>
    );
};
