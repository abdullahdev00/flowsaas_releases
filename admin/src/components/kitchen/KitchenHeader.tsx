import React from 'react';

interface KitchenHeaderProps {
    orderCount: number;
    pendingCount: number;
    autoPrint: boolean;
    onToggleAutoPrint: () => void;
}

export const KitchenHeader: React.FC<KitchenHeaderProps> = ({
    orderCount,
    pendingCount,
    autoPrint,
    onToggleAutoPrint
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
