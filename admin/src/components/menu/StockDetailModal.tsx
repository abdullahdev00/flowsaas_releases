
import { X, BarChart3, Package, ShoppingCart, ArrowDownToLine, Info } from 'lucide-react';
import { useConfig } from '../../context/ConfigContext';

interface StockDetailModalProps {
    item: any;
    inventory: Record<string, number>;
    onClose: () => void;
}

export default function StockDetailModal({ item, inventory, onClose }: StockDetailModalProps) {
    const { branding } = useConfig();
    const renderStockStats = (config: any, label?: string) => {
        if (!config || config.mode === 'none') {
            return (
                <div className="p-4 bg-surface-lighter rounded-2xl border border-border-subtle flex items-center gap-3">
                    <Info className="w-5 h-5 text-text-muted" />
                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">No inventory tracking for {label || 'this item'}</p>
                </div>
            );
        }

        if (config.mode === 'recipe') {
            return (
                <div className="p-6 bg-purple-500/5 rounded-3xl border border-purple-500/10 space-y-4">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-2xl bg-purple-500/20 flex items-center justify-center">
                            <Package className="w-5 h-5 text-purple-500" />
                        </div>
                        <div>
                            <h4 className="text-xs font-black text-text-main uppercase tracking-widest">{label || 'Recipe Mode'}</h4>
                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-tight">Tracked via ingredients</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                        {config.recipe?.map((ing: any, idx: number) => (
                            <div key={idx} className="flex justify-between items-center p-3 bg-surface rounded-xl border border-border-subtle">
                                <span className="text-[10px] font-black text-text-main uppercase">{ing.name || 'Ingredient'}</span>
                                <span className="text-[10px] font-black text-purple-500 uppercase">{ing.quantity} / Unit</span>
                            </div>
                        ))}
                    </div>
                </div>
            );
        }

        // Calculate Stats for Stock/Ready
        let current = config.currentStock ?? 0;
        let total = config.totalStock ?? config.stockIn ?? current;

        // Handle Ready Mode (Link to Inventory)
        if (config.mode === 'ready' && config.readyItemId && inventory[config.readyItemId] !== undefined) {
            current = inventory[config.readyItemId];
            // For linked items, the 'total' should ideally be the linked inventory's limit, 
            // but we fallback to the product's own totalStock if it exists.
            total = config.totalStock ?? config.stockIn ?? current;
        }

        const consumed = Math.max(0, total - current);
        const percent = total > 0 ? (current / total) * 100 : 0;
        const color = percent > 50 ? 'bg-green-500' : (percent > 20 ? 'bg-orange-500' : 'bg-red-500');

        return (
            <div className="p-6 bg-surface-lighter rounded-[2rem] border border-border-subtle space-y-6">
                {label && (
                    <div className="flex items-center gap-2 mb-2">
                        <div className="size-2 rounded-full bg-primary shadow-[0_0_10px_rgba(212,175,55,0.5)]" />
                        <h4 className="text-[10px] font-black text-text-main uppercase tracking-widest">{label}</h4>
                    </div>
                )}

                <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="space-y-1">
                        <div className="flex items-center justify-center gap-1.5 text-blue-500 mb-1">
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                            <span className="text-[8px] font-black uppercase tracking-widest">Total</span>
                        </div>
                        <p className="text-lg font-black text-text-main">{total}</p>
                    </div>
                    <div className="space-y-1 border-x border-border-subtle">
                        <div className="flex items-center justify-center gap-1.5 text-orange-500 mb-1">
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span className="text-[8px] font-black uppercase tracking-widest">Used</span>
                        </div>
                        <p className="text-lg font-black text-text-main">{consumed}</p>
                    </div>
                    <div className="space-y-1">
                        <div className="flex items-center justify-center gap-1.5 text-green-500 mb-1">
                            <Package className="w-3.5 h-3.5" />
                            <span className="text-[8px] font-black uppercase tracking-widest">Left</span>
                        </div>
                        <p className="text-lg font-black text-text-main">{current}</p>
                    </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-2">
                    <div className="h-2 w-full bg-surface rounded-full overflow-hidden border border-border-subtle">
                        <div
                            className={`h-full ${color} transition-all duration-1000 ease-out shadow-[0_0_15px_rgba(0,0,0,0.2)]`}
                            style={{ width: `${percent}%` }}
                        />
                    </div>
                    <div className="flex justify-between items-center text-[8px] font-black uppercase tracking-tight text-text-muted">
                        <span>Physical Stock health</span>
                        <span className={percent < 20 ? 'text-red-500' : ''}>{Math.round(percent)}% Remaining</span>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300 cursor-pointer"
            onClick={onClose}
        >
            <div
                className="bg-surface w-full max-w-xl rounded-[3rem] border border-border-subtle shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 cursor-default"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-8 py-6 border-b border-border-subtle flex justify-between items-center bg-surface-lighter/50">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                            <BarChart3 className="w-6 h-6 text-primary" />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-text-main tracking-tight uppercase leading-none">{item.title}</h2>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-1">Inventory Performance Analytics</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="size-10 rounded-full bg-surface-light border border-border-subtle text-text-muted hover:text-text-main flex items-center justify-center transition-all cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-8 max-h-[70vh] overflow-y-auto space-y-8 scrollbar-hide">
                    {/* Main Stats */}
                    {(!item.variants || item.variants.length === 0) ? (
                        renderStockStats(item.inventoryConfig)
                    ) : (
                        <div className="space-y-6">
                            <div className="p-4 bg-primary/5 rounded-2xl border border-primary/10">
                                <p className="text-[9px] font-black text-primary uppercase tracking-widest text-center">Multi-Variant Stock Breakdown</p>
                            </div>
                            <div className="grid grid-cols-1 gap-6">
                                {item.variants.map((v: any) => (
                                    <div key={v.id}>
                                        {renderStockStats(v.inventoryConfig, v.label)}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Footer Warning */}
                    <div className="flex gap-4 p-4 rounded-2xl bg-orange-500/5 border border-orange-500/10">
                        <Info className="w-5 h-5 text-orange-500 shrink-0" />
                        <p className="text-[9px] font-bold text-text-muted leading-relaxed uppercase tracking-tight">
                            Low stock alerts are automatically triggered when units fall below the minimum threshold.
                            The product will be marked as <span className="text-orange-500">Unavailable</span> in the customer app once stock hits 0.
                        </p>
                    </div>
                </div>

                {/* Bottom Bar */}
                <div className="p-6 bg-surface-lighter/50 border-t border-border-subtle text-center">
                    <p className="text-[8px] font-black text-text-muted uppercase tracking-[0.3em]">{branding.restaurantName} • Powered by TechDine Intelligence</p>
                </div>
            </div>
        </div>
    );
}
