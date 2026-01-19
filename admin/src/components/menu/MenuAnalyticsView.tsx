import { useMemo } from 'react';
import { Package, ScrollText, Zap, TrendingUp } from 'lucide-react';

interface MenuItem {
    id: string;
    title: string;
    description: string;
    price: number;
    costPrice?: number;
    imageUrl: string;
    category: string;
    isAvailable: boolean;
    inventoryConfig?: {
        mode: 'none' | 'stock' | 'recipe' | 'ready';
        currentStock?: number;
        totalStock?: number;
        recipe: { ingredientId: string, quantity: number }[];
    };
    variants?: {
        id: string;
        label: string;
        price: number;
        costPrice?: number;
        isAvailable: boolean;
        inventoryConfig?: {
            mode: 'none' | 'stock' | 'recipe' | 'ready';
            currentStock?: number;
            totalStock?: number;
            recipe: { ingredientId: string, quantity: number }[];
        };
    }[];
}

interface MenuAnalyticsViewProps {
    items: MenuItem[];
    inventoryItems: any[]; // Full inventory objects with names/units
    categories: any[];
}

export default function MenuAnalyticsView({ items, inventoryItems, categories }: MenuAnalyticsViewProps) {
    const ingredientNameMap = useMemo(() => {
        const map: Record<string, { name: string, unit: string }> = {};
        inventoryItems.forEach(item => {
            map[item.id] = { name: item.name, unit: item.unit };
        });
        return map;
    }, [inventoryItems]);

    const stats = useMemo(() => {
        let itemsWithTracking = 0;
        let itemsWithRecipe = 0;
        let totalProfitMargin = 0;
        let validItemsCount = 0;

        items.forEach(item => {
            if (item.variants && item.variants.length > 0) {
                item.variants.forEach(v => {
                    if (v.inventoryConfig?.mode === 'stock' || v.inventoryConfig?.mode === 'ready') itemsWithTracking++;
                    if (v.inventoryConfig?.mode === 'recipe') itemsWithRecipe++;
                    if (v.price > 0 && v.costPrice && v.costPrice > 0) {
                        totalProfitMargin += ((v.price - v.costPrice) / v.price) * 100;
                        validItemsCount++;
                    }
                });
            } else {
                if (item.inventoryConfig?.mode === 'stock' || item.inventoryConfig?.mode === 'ready') itemsWithTracking++;
                if (item.inventoryConfig?.mode === 'recipe') itemsWithRecipe++;
                if (item.price > 0 && item.costPrice && item.costPrice > 0) {
                    totalProfitMargin += ((item.price - item.costPrice) / item.price) * 100;
                    validItemsCount++;
                }
            }
        });

        const avgMargin = validItemsCount > 0 ? (totalProfitMargin / validItemsCount).toFixed(1) : 0;

        return { itemsWithTracking, itemsWithRecipe, avgMargin };
    }, [items]);

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-top-4 duration-500">
            {/* Header / Stats Mini Block */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-surface p-4 rounded-3xl border border-border-subtle shadow-sm flex items-center gap-4">
                    <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                        <Package size={20} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-text-muted uppercase tracking-widest">Stock Tracking</p>
                        <p className="text-xl font-black text-text-main leading-none">{stats.itemsWithTracking} <span className="text-xs text-text-muted font-bold">Items</span></p>
                    </div>
                </div>
                <div className="bg-surface p-4 rounded-3xl border border-border-subtle shadow-sm flex items-center gap-4">
                    <div className="size-10 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500">
                        <ScrollText size={20} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-text-muted uppercase tracking-widest">Recipe Based</p>
                        <p className="text-xl font-black text-text-main leading-none">{stats.itemsWithRecipe} <span className="text-xs text-text-muted font-bold">Items</span></p>
                    </div>
                </div>
                <div className="bg-surface p-4 rounded-3xl border border-border-subtle shadow-sm flex items-center gap-4">
                    <div className="size-10 rounded-2xl bg-green-500/10 flex items-center justify-center text-green-500">
                        <TrendingUp size={20} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-text-muted uppercase tracking-widest">Avg Gross Margin</p>
                        <p className="text-xl font-black text-text-main leading-none">{stats.avgMargin}% <span className="text-xs text-text-muted font-bold">Profit</span></p>
                    </div>
                </div>
            </div>

            {/* Main Analytical Content */}
            <div className="space-y-4">
                {/* Mobile View (Cards) - Visible only on small screens */}
                <div className="grid grid-cols-1 gap-4 md:hidden">
                    {items.map((item) => {
                        const hasVariants = item.variants && item.variants.length > 0;
                        return (
                            <div key={item.id} className="bg-surface rounded-3xl border border-border-subtle shadow-lg p-5 space-y-6">
                                {/* Item Header */}
                                <div className="flex items-center gap-4">
                                    <div className="size-14 rounded-2xl overflow-hidden bg-surface-light border border-border-subtle shrink-0">
                                        {item.imageUrl ? (
                                            <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-text-muted/30"><Package size={24} /></div>
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-black text-text-main leading-tight truncate">{item.title}</p>
                                        <div className="flex items-center gap-2 mt-1">
                                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest">
                                                {categories.find(c => c.id === item.category)?.label || 'Uncategorized'}
                                            </p>
                                            <span className="size-1 bg-border-subtle rounded-full" />
                                            {hasVariants ? (
                                                <span className="text-[9px] text-primary font-black uppercase tracking-widest">{item.variants?.length} Variants</span>
                                            ) : (
                                                <span className="text-[9px] text-text-muted font-black uppercase tracking-widest">{item.inventoryConfig?.mode || 'None'}</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Analysis Section */}
                                <div className="space-y-4 pt-4 border-t border-border-subtle/50">
                                    {hasVariants ? (
                                        <div className="flex flex-col gap-4">
                                            {item.variants?.map(v => (
                                                <div key={v.id} className="bg-surface-light/40 p-4 rounded-2xl border border-border-subtle/50 space-y-4">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest bg-surface-light px-3 py-1 rounded-lg border border-border-subtle">{v.label}</span>
                                                        <div className="text-right">
                                                            <p className={`text-[10px] font-black ${(v.price - (v.costPrice || 0)) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                                P: Rs. {(v.price - (v.costPrice || 0)).toLocaleString()}
                                                            </p>
                                                            <p className="text-[7px] text-text-muted font-bold uppercase tracking-widest opacity-60">Cost: Rs. {v.costPrice?.toLocaleString() || '-'}</p>
                                                        </div>
                                                    </div>
                                                    <StockIndicator
                                                        current={v.inventoryConfig?.currentStock}
                                                        total={v.inventoryConfig?.totalStock}
                                                        mode={v.inventoryConfig?.mode}
                                                        compact
                                                    />
                                                    {v.inventoryConfig?.mode === 'recipe' && (
                                                        <div className="pt-3 border-t border-border-subtle/20">
                                                            <RecipeSummary
                                                                recipe={v.inventoryConfig?.recipe}
                                                                ingredientMap={ingredientNameMap}
                                                                compact
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="bg-surface-light/40 p-4 rounded-2xl border border-border-subtle/50">
                                                    <p className="text-[8px] font-black text-text-muted uppercase tracking-widest mb-3 opacity-60 ml-1">Financials</p>
                                                    <div className="space-y-1">
                                                        <p className="text-[10px] font-bold text-text-main flex justify-between">Sale: <span>Rs. {item.price.toLocaleString()}</span></p>
                                                        <p className="text-[10px] font-bold text-text-muted flex justify-between">Cost: <span>Rs. {item.costPrice?.toLocaleString() || '-'}</span></p>
                                                        <div className="h-[1px] bg-border-subtle/30 my-2" />
                                                        <p className={`text-xs font-black flex justify-between ${(item.price - (item.costPrice || 0)) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                            Profit: <span>Rs. {(item.price - (item.costPrice || 0)).toLocaleString()}</span>
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="bg-surface-light/40 p-4 rounded-2xl border border-border-subtle/50">
                                                    <p className="text-[8px] font-black text-text-muted uppercase tracking-widest mb-3 opacity-60 ml-1">Live Inventory</p>
                                                    <StockIndicator
                                                        current={item.inventoryConfig?.currentStock}
                                                        total={item.inventoryConfig?.totalStock}
                                                        mode={item.inventoryConfig?.mode}
                                                        compact
                                                    />
                                                </div>
                                            </div>
                                            {item.inventoryConfig?.mode === 'recipe' && (
                                                <div className="bg-blue-500/5 p-4 rounded-2xl border border-blue-500/10 space-y-3">
                                                    <p className="text-[8px] font-black text-blue-500/60 uppercase tracking-widest flex items-center gap-1.5 ml-1">
                                                        <ScrollText size={12} /> Full Recipe
                                                    </p>
                                                    <RecipeSummary
                                                        recipe={item.inventoryConfig?.recipe}
                                                        ingredientMap={ingredientNameMap}
                                                        compact
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Desktop view (Table) - Visible only on md screens and up */}
                <div className="hidden md:block bg-surface rounded-[40px] border border-border-subtle shadow-2xl overflow-hidden pb-8">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-border-subtle bg-surface-light/30 text-nowrap">
                                    <th className="px-8 py-6 text-[10px] font-black text-text-muted uppercase tracking-widest min-w-[200px]">Menu Item Details</th>
                                    <th className="px-8 py-6 text-[10px] font-black text-text-muted uppercase tracking-widest w-[120px]">Configuration</th>
                                    <th className="px-8 py-6 text-[10px] font-black text-text-muted uppercase tracking-widest text-center">Financial Analysis</th>
                                    <th className="px-8 py-6 text-[10px] font-black text-text-muted uppercase tracking-widest text-center">Inventory & Recipe Analysis</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border-subtle/50">
                                {items.map((item) => {
                                    const hasVariants = item.variants && item.variants.length > 0;
                                    const totalVariants = item.variants?.length || 0;

                                    return (
                                        <tr key={item.id} className="hover:bg-surface-light/10 transition-colors group">
                                            <td className="px-8 py-7 align-top">
                                                <div className="flex items-start gap-4">
                                                    <div className="size-14 rounded-2xl overflow-hidden bg-surface-light border border-border-subtle shrink-0 shadow-sm group-hover:border-primary/30 transition-all duration-300">
                                                        {item.imageUrl ? (
                                                            <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                                                        ) : (
                                                            <div className="w-full h-full flex items-center justify-center text-text-muted/30"><Package size={24} /></div>
                                                        )}
                                                    </div>
                                                    <div className="min-w-0 font-medium">
                                                        <p className="text-[15px] font-black text-text-main leading-tight truncate">{item.title}</p>
                                                        <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-2 opacity-60">
                                                            {categories.find(c => c.id === item.category)?.label || 'Uncategorized'}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-8 py-7 align-top">
                                                <div className="flex flex-col gap-2">
                                                    {hasVariants ? (
                                                        <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-primary/10 text-primary text-[9px] font-black uppercase tracking-widest border border-primary/20 w-fit">
                                                            {totalVariants} Variants
                                                        </span>
                                                    ) : (
                                                        <div className="flex items-center gap-1.5">
                                                            {item.inventoryConfig?.mode === 'recipe' ? (
                                                                <span className="px-3 py-1.5 rounded-full bg-blue-500/10 text-blue-500 text-[9px] font-black uppercase tracking-widest border border-blue-500/20 flex items-center gap-1.5">
                                                                    <ScrollText size={10} /> Recipe Based
                                                                </span>
                                                            ) : item.inventoryConfig?.mode === 'stock' || item.inventoryConfig?.mode === 'ready' ? (
                                                                <span className="px-3 py-1.5 rounded-full bg-orange-500/10 text-orange-500 text-[9px] font-black uppercase tracking-widest border border-orange-500/20 flex items-center gap-1.5">
                                                                    <Zap size={10} /> Limited Stock
                                                                </span>
                                                            ) : (
                                                                <span className="px-3 py-1.5 rounded-full bg-text-muted/10 text-text-muted text-[9px] font-black uppercase tracking-widest border border-border-subtle">
                                                                    Standard
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-8 py-7 align-top min-w-[150px]">
                                                <div className="flex flex-col gap-3">
                                                    {hasVariants ? (
                                                        <div className="space-y-2">
                                                            <p className="text-[8px] font-black text-text-muted uppercase tracking-widest opacity-50">Profit Range</p>
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-[13px] font-black text-green-500">
                                                                    Max Rs. {Math.max(...item.variants!.map(v => (v.price || 0) - (v.costPrice || 0))).toLocaleString()}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-2">
                                                            <div className="flex justify-between items-center text-[11px] font-bold">
                                                                <span className="text-text-muted">Sale:</span>
                                                                <span className="text-text-main">Rs. {item.price.toLocaleString()}</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-[11px] font-bold">
                                                                <span className="text-text-muted">Cost:</span>
                                                                <span className="text-text-main">Rs. {item.costPrice?.toLocaleString() || '-'}</span>
                                                            </div>
                                                            <div className="h-[1px] bg-border-subtle/30 my-1" />
                                                            <div className={`flex justify-between items-center text-sm font-black ${(item.price - (item.costPrice || 0)) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                                <span>Profit:</span>
                                                                <span>Rs. {(item.price - (item.costPrice || 0)).toLocaleString()}</span>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-8 py-7 align-top">
                                                <div className="flex flex-wrap gap-6 justify-center">
                                                    {hasVariants ? (
                                                        item.variants?.map(v => (
                                                            <div key={v.id} className="min-w-[280px] max-w-[320px] flex-1 bg-surface-light/30 p-5 rounded-[32px] border border-border-subtle/50 space-y-6 transition-all duration-300 hover:bg-surface-light/50">
                                                                <div className="flex items-center justify-between border-b border-border-subtle/30 pb-3">
                                                                    <div className="min-w-0">
                                                                        <p className="text-[11px] font-black text-text-main uppercase tracking-widest leading-none">{v.label}</p>
                                                                        <p className="text-[7px] text-text-muted font-bold uppercase mt-1 opacity-60">Price: Rs. {v.price.toLocaleString()}</p>
                                                                    </div>
                                                                    <div className="text-right">
                                                                        <p className={`text-[12px] font-black leading-none ${(v.price - (v.costPrice || 0)) >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                                            Rs. {(v.price - (v.costPrice || 0)).toLocaleString()}
                                                                        </p>
                                                                        <p className="text-[7px] text-text-muted font-bold uppercase mt-1 opacity-60">Profit</p>
                                                                    </div>
                                                                </div>
                                                                <div className="grid grid-cols-1 gap-5">
                                                                    <StockIndicator
                                                                        current={v.inventoryConfig?.currentStock}
                                                                        total={v.inventoryConfig?.totalStock}
                                                                        mode={v.inventoryConfig?.mode}
                                                                        compact
                                                                    />
                                                                    {v.inventoryConfig?.mode === 'recipe' && (
                                                                        <div className="space-y-2 pt-4 border-t border-border-subtle/30">
                                                                            <p className="text-[8px] font-black text-text-muted uppercase tracking-widest opacity-60 ml-1">Composition</p>
                                                                            <RecipeSummary
                                                                                recipe={v.inventoryConfig?.recipe}
                                                                                ingredientMap={ingredientNameMap}
                                                                            />
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        ))
                                                    ) : (
                                                        <div className="min-w-[400px] w-full flex gap-16 items-start bg-surface-light/20 p-8 rounded-[40px] border border-border-subtle/50 transition-all duration-300 hover:bg-surface-light/40">
                                                            <div className="flex-1 max-w-[260px]">
                                                                <p className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-4 opacity-60 ml-1">Live Inventory</p>
                                                                <StockIndicator
                                                                    current={item.inventoryConfig?.currentStock}
                                                                    total={item.inventoryConfig?.totalStock}
                                                                    mode={item.inventoryConfig?.mode}
                                                                />
                                                            </div>
                                                            {item.inventoryConfig?.mode === 'recipe' && (
                                                                <div className="flex-1 space-y-5">
                                                                    <p className="text-[10px] font-black text-text-muted uppercase tracking-widest opacity-60 ml-1">Full Recipe Details</p>
                                                                    <RecipeSummary
                                                                        recipe={item.inventoryConfig?.recipe}
                                                                        ingredientMap={ingredientNameMap}
                                                                    />
                                                                </div>
                                                            )}
                                                            {item.inventoryConfig?.mode === 'none' && (
                                                                <div className="flex-1 flex items-center justify-center p-8 border border-dashed border-border-subtle rounded-[32px] opacity-30">
                                                                    <p className="text-[11px] text-text-muted font-bold uppercase tracking-widest italic tracking-tighter">Inventory tracking disabled</p>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}

function StockIndicator({ current, total, mode, compact }: { current?: number, total?: number, mode?: string, compact?: boolean }) {
    if (mode === 'none' || !mode) return <span className="text-[10px] text-text-muted/50 font-bold uppercase tracking-widest">—</span>;
    if (mode === 'recipe') return <span className="text-[10px] text-blue-500/80 font-black uppercase tracking-widest italic flex items-center gap-1">Deducted on Sale</span>;

    const curr = current || 0;
    const tot = total || 0;
    const used = Math.max(0, tot - curr);
    const percentage = tot > 0 ? (curr / tot) * 100 : 0;
    const colorClass = percentage < 20 ? 'bg-red-500' : percentage < 50 ? 'bg-orange-500' : 'bg-green-500';

    return (
        <div className={`${compact ? 'w-full' : 'min-w-[120px] max-w-[200px]'} space-y-2`}>
            <div className="flex justify-between items-end">
                <div className="flex flex-col">
                    <span className={`${compact ? 'text-[12px]' : 'text-[14px]'} font-black text-text-main leading-none`}>{curr}</span>
                    <span className="text-[7px] font-black text-text-muted uppercase tracking-tighter">Remaining</span>
                </div>
                <div className="flex flex-col items-end">
                    <span className={`${compact ? 'text-[9px]' : 'text-[11px]'} font-bold text-text-muted leading-none`}>{used}</span>
                    <span className="text-[7px] font-black text-text-muted uppercase tracking-tighter text-right">Consumed</span>
                </div>
            </div>
            <div className={`${compact ? 'h-1' : 'h-1.5'} w-full bg-surface-light rounded-full overflow-hidden border border-border-subtle/50`}>
                <div
                    className={`h-full ${colorClass} transition-all duration-1000 shadow-[0_0_8px_rgba(0,0,0,0.1)]`}
                    style={{ width: `${Math.min(100, percentage)}%` }}
                />
            </div>
            <p className="text-[7px] font-black text-text-muted uppercase tracking-widest text-right opacity-60">Capacity: {tot}</p>
        </div>
    );
}

function RecipeSummary({ recipe, ingredientMap, compact }: { recipe?: { ingredientId: string, quantity: number }[], ingredientMap: Record<string, { name: string, unit: string }>, compact?: boolean }) {
    if (!recipe || recipe.length === 0) return <span className="text-[10px] text-text-muted/40 font-bold uppercase tracking-widest">—</span>;

    return (
        <div className="flex flex-wrap gap-1.5">
            {recipe.map((r, i) => {
                const ing = ingredientMap[r.ingredientId];
                return (
                    <div key={i} className={`px-2 py-0.5 rounded-lg bg-surface-light border border-border-subtle/60 inline-flex items-center gap-1.5 ${compact ? 'opacity-90' : ''}`}>
                        <span className={`${compact ? 'text-[8px]' : 'text-[9px]'} font-bold text-text-main opacity-80`}>{ing?.name || 'Unknown'}</span>
                        <span className={`${compact ? 'text-[8px]' : 'text-[9px]'} font-black text-primary`}>{r.quantity}{ing?.unit}</span>
                    </div>
                );
            })}
        </div>
    );
}
