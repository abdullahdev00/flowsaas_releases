import { BarChart3, Info } from 'lucide-react';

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
            <div className="bg-surface border border-border-subtle rounded-3xl p-6 relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary/50 to-transparent"></div>
                <h2 className="text-xs font-black uppercase tracking-widest text-text-muted mb-6 flex items-center justify-between">
                    Total Preparation
                    <BarChart3 className="size-4 opacity-50" />
                </h2>

                <div className="space-y-4">
                    {productionSummary.length === 0 ? (
                        <p className="text-[9px] text-text-muted italic uppercase font-black py-10 text-center">No items in production</p>
                    ) : (
                        productionSummary.map((item, idx) => (
                            <div key={idx} className="flex items-center justify-between group/item">
                                <div className="flex flex-col">
                                    <span className="text-sm font-black text-text-main uppercase group-hover/item:text-primary transition-colors">{item.title}</span>
                                    <span className="text-[8px] text-text-muted font-bold uppercase tracking-tighter">Current Queue</span>
                                </div>
                                <div className="size-10 rounded-xl bg-surface-light border border-border-subtle flex items-center justify-center font-black text-primary text-xl">
                                    {item.quantity}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            <div className="bg-surface border border-primary/10 rounded-3xl p-6 flex flex-col gap-4">
                <div className="flex items-center gap-3">
                    <Info className="size-5 text-primary" />
                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Protocol Instructions</span>
                </div>
                <ul className="space-y-2">
                    <li className="text-[9px] text-text-muted leading-relaxed">• Process orders in <span className="text-text-main font-bold">ASCENDING</span> chronological order.</li>
                    <li className="text-[9px] text-text-muted leading-relaxed">• Immediate escalation for orders exceeding <span className="text-danger font-bold">15 MINUTES</span>.</li>
                    <li className="text-[9px] text-text-muted leading-relaxed">• Verify all condiments & special instructions before marking <span className="text-primary font-bold">READY</span>.</li>
                </ul>
            </div>
        </div>
    );
};
