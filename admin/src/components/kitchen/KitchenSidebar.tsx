import React from 'react';

interface ProductionItem {
    title: string;
    quantity: number;
}

interface KitchenSidebarProps {
    productionSummary: ProductionItem[];
}

export const KitchenSidebar: React.FC<KitchenSidebarProps> = ({ productionSummary }) => {
    return (
        <div className="lg:col-span-1 space-y-6">
            <div className="bg-surface border border-white/5 rounded-3xl p-6 relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary/50 to-transparent"></div>
                <h2 className="text-xs font-black uppercase tracking-widest text-gray-400 mb-6 flex items-center justify-between">
                    Total Preparation
                    <span className="material-symbols-outlined text-sm opacity-50">analytics</span>
                </h2>

                <div className="space-y-4">
                    {productionSummary.length === 0 ? (
                        <p className="text-[9px] text-gray-600 italic uppercase font-black py-10 text-center">No items in production</p>
                    ) : (
                        productionSummary.map((item, idx) => (
                            <div key={idx} className="flex items-center justify-between group/item">
                                <div className="flex flex-col">
                                    <span className="text-sm font-black text-white uppercase group-hover/item:text-primary transition-colors">{item.title}</span>
                                    <span className="text-[8px] text-gray-500 font-bold uppercase tracking-tighter">Current Queue</span>
                                </div>
                                <div className="size-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center font-black text-primary text-xl">
                                    {item.quantity}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            <div className="bg-darker border border-primary/10 rounded-3xl p-6 flex flex-col gap-4">
                <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-primary text-xl">info</span>
                    <span className="text-[10px] font-black text-white uppercase tracking-widest">Protocol Instructions</span>
                </div>
                <ul className="space-y-2">
                    <li className="text-[9px] text-gray-500 leading-relaxed">• Process orders in <span className="text-white">ASCENDING</span> chronological order.</li>
                    <li className="text-[9px] text-gray-500 leading-relaxed">• Immediate escalation for orders exceeding <span className="text-danger font-bold">15 MINUTES</span>.</li>
                    <li className="text-[9px] text-gray-500 leading-relaxed">• Verify all condiments & special instructions before marking <span className="text-primary font-bold">READY</span>.</li>
                </ul>
            </div>
        </div>
    );
};
