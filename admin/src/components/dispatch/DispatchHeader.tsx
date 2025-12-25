import React from 'react';

interface DispatchHeaderProps {
    readyCount: number;
    outForDeliveryCount: number;
}

export const DispatchHeader: React.FC<DispatchHeaderProps> = ({ readyCount, outForDeliveryCount }) => {
    return (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
                <h1 className="text-3xl md:text-5xl font-black text-white tracking-tighter uppercase leading-none">
                    Dispatch <span className="text-primary italic">Terminal</span>
                </h1>
                <p className="text-gray-500 text-[10px] md:text-xs italic font-black uppercase tracking-[0.3em] mt-2 flex items-center gap-2">
                    <span className="size-1.5 bg-primary rounded-full animate-pulse"></span>
                    Logistics Fulfillment Protocol
                </p>
            </div>

            <div className="flex items-center gap-4">
                <div className="px-6 py-3 bg-surface border border-white/5 rounded-2xl flex flex-col items-center min-w-[100px]">
                    <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1">Ready</span>
                    <span className="text-2xl font-black text-primary leading-none">{readyCount}</span>
                </div>
                <div className="px-6 py-3 bg-surface border border-white/5 rounded-2xl flex flex-col items-center min-w-[100px]">
                    <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1">Dispatched</span>
                    <span className="text-2xl font-black text-blue-400 leading-none">{outForDeliveryCount}</span>
                </div>
            </div>
        </div>
    );
};
