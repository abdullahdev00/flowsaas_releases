import React from 'react';

interface KitchenHeaderProps {
    orderCount: number;
    pendingCount: number;
}

export const KitchenHeader: React.FC<KitchenHeaderProps> = ({ orderCount, pendingCount }) => {
    return (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
                <div className="flex items-center gap-3 mb-2">
                    <div className="size-3 rounded-full bg-primary animate-pulse shadow-[0_0_10px_rgba(212,175,55,0.5)]"></div>
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Live Feed Active</span>
                </div>
                <h1 className="text-4xl md:text-6xl font-black text-white tracking-tighter uppercase leading-none">
                    Kitchen <span className="text-primary italic">Display</span>
                </h1>
                <p className="text-gray-500 text-xs mt-2 font-black uppercase tracking-widest opacity-40 italic">Real-time Fulfillment Analytics & Queue Management</p>
            </div>

            <div className="flex gap-4">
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
