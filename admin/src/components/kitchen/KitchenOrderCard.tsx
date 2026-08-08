import { useState, memo } from 'react';
import { Clock, X, Check, Flame, CheckCircle2 } from 'lucide-react';
import { PartnerBadge } from '../orders/PartnerBadge';



import type { KitchenOrder } from '../../pages/Kitchen';

interface KitchenOrderCardProps {
    order: KitchenOrder;
    onUpdateStatus: (orderId: string, newStatus: string) => Promise<void>;
    onToggleItemReady: (orderId: string, itemIdx: number) => Promise<void>;
    onFinishAction: (orderId: string) => Promise<void>;
    targetTime: number;
    isFocused?: boolean;
}

export const KitchenOrderCard = memo(({
    order,
    onUpdateStatus,
    onToggleItemReady,
    onFinishAction,
    targetTime,
    isFocused = false
}: KitchenOrderCardProps) => {
    const [loadingItems, setLoadingItems] = useState<Record<number, boolean>>({});
    const [isBulkLoading, setIsBulkLoading] = useState(false);
    const [isStatusLoading, setIsStatusLoading] = useState(false);

    const getTimeElapsed = (timestamp: any) => {
        if (!timestamp) return '0m';
        const now = new Date();
        const created = (timestamp && typeof timestamp === 'object' && timestamp.seconds) 
            ? new Date(timestamp.seconds * 1000) 
            : new Date(timestamp);
        const totalMinutes = Math.floor((now.getTime() - created.getTime()) / 60000);

        if (totalMinutes < 60) return `${totalMinutes}m`;
        const hours = Math.floor(totalMinutes / 60);
        if (hours < 24) return `${hours}h`;
        return `${Math.floor(hours / 24)}d`;
    };

    const getMinutesElapsed = (timestamp: any) => {
        if (!timestamp) return 0;
        const now = new Date();
        const created = (timestamp && typeof timestamp === 'object' && timestamp.seconds) 
            ? new Date(timestamp.seconds * 1000) 
            : new Date(timestamp);
        return Math.floor((now.getTime() - created.getTime()) / 60000);
    };

    const waitTime = getMinutesElapsed(order.createdAt);
    const isDelayed = waitTime >= targetTime;
    const isWarning = waitTime >= (targetTime * 0.7); // Warning at 70% of target time
    const readyCount = order.items.filter((i: any) => i.isReady).length;
    const progress = Math.round((readyCount / order.items.length) * 100);

    // Cross-section check
    const isSectionFinished = readyCount === order.items.length;
    const isWaitingForOthers = isSectionFinished &&
        order._originalItemsCount !== undefined &&
        order._globalReadyCount !== undefined &&
        order._globalReadyCount < order._originalItemsCount;

    const groupSubItems = (items: any[]) => {
        const groups: { item: any; quantity: number; key: string }[] = [];
        items.forEach((item) => {
            const id = item.id || item.productId;
            const title = item.title || item.productTitle;
            const price = item.price || 0;
            const variant = item.selectedVariant?.label || item.variantLabel || '';
            const flavor = item.selectedFlavor?.label || item.flavorLabel || '';
            
            const groupKey = `${id}-${title}-${price}-${variant}-${flavor}`;
            const existing = groups.find(g => g.key === groupKey);
            if (existing) {
                existing.quantity += (item.quantity || 1);
            } else {
                groups.push({ item, quantity: (item.quantity || 1), key: groupKey });
            }
        });
        return groups;
    };

    return (
        <div
            className={`bg-surface border rounded-3xl overflow-hidden flex flex-col transition-all duration-500 hover:shadow-2xl hover:shadow-primary/5 ${order.status === 'cooking' ? 'border-primary/40' : 'border-border-subtle'
                } ${isDelayed ? 'ring-1 ring-danger/30' : ''} ${isFocused ? 'ring-4 ring-primary shadow-2xl scale-[1.02] z-10' : ''}`}
        >
            {/* Order Header */}
            <div className={`p-4 flex justify-between items-center ${order.status === 'cooking' ? 'bg-primary/5' : 'bg-surface-light/30'
                }`}>
                <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                        <span className="text-xl font-black text-text-main uppercase tracking-tighter shadow-sm">
                            #{order.orderNumber?.toString().padStart(3, '0') ?? order.id.slice(-6).toUpperCase()}
                            <span className="ml-2 text-[10px] text-text-muted font-black tracking-[0.2em] border-l border-border-subtle pl-2">
                                {order.deliveryMethod === 'dine_in'
                                    ? (order.tableNumber ? `TABLE ${order.tableNumber}` : 'DINE-IN')
                                    : order.deliveryMethod.toUpperCase()}
                            </span>
                        </span>
                        {(order as any).deliveryPartnerName && (
                            <div className="ml-2">
                                <PartnerBadge partnerName={(order as any).deliveryPartnerName} />
                            </div>
                        )}
                    </div>

                </div>

                <div className={`flex flex-col items-end ${isDelayed ? 'text-danger' :
                    isWarning ? 'text-amber-500' :
                        'text-primary'
                    }`}>
                    <div className="flex items-center gap-1 font-black text-xl leading-none">
                        <Clock className="size-4" />
                        {getTimeElapsed(order.createdAt)}
                    </div>
                    <span className="text-[8px] font-black uppercase tracking-widest opacity-60">
                        {isDelayed ? 'Delayed' : isWarning ? 'Amber' : 'Time'}
                    </span>
                </div>
            </div>

            {/* Progress Bar (Only show if started) */}
            {order.status === 'cooking' && (
                <div className="h-1 w-full bg-surface-lighter overflow-hidden">
                    <div
                        className="h-full bg-primary transition-all duration-500"
                        style={{ width: `${progress}%` }}
                    ></div>
                </div>
            )}

            {/* Items List */}
            <div className="p-4 flex-1 space-y-1 max-h-[300px] overflow-y-auto no-scrollbar">
                {order.items.map((item: any, idx: number) => {
                    const originalIdx = item._originalIndex ?? idx;
                    const isLoading = loadingItems[originalIdx];
                    return (
                        <div
                            key={idx}
                            className={`flex items-start gap-4 group/item transition-all py-1 border-b border-border-subtle last:border-0 ${item.isReady ? 'opacity-40 grayscale' : 'opacity-100'}`}
                        >
                            <button
                                disabled={isLoading || item.isServed}
                                onClick={async () => {
                                    setLoadingItems(prev => ({ ...prev, [originalIdx]: true }));
                                    try {
                                        await onToggleItemReady(order.id, originalIdx);
                                    } finally {
                                        setLoadingItems(prev => ({ ...prev, [originalIdx]: false }));
                                    }
                                }}
                                className={`size-10 shrink-0 rounded-xl flex items-center justify-center transition-all cursor-pointer ${item.isServed
                                    ? 'bg-green-500/10 text-green-500 border border-green-500/20 cursor-default shadow-none'
                                    : item.isReady
                                        ? 'bg-danger/10 text-danger border border-danger/20 hover:bg-danger hover:text-white'
                                        : 'bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-black'
                                    } ${isLoading ? 'animate-pulse' : ''} mt-0.5`}
                                title={item.isServed ? "Item Already Served" : item.isReady ? "Recall Item" : "Mark as Ready"}
                            >
                                {isLoading ? (
                                    <div className="size-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                                ) : item.isServed ? (
                                    <CheckCircle2 className="size-5" />
                                ) : item.isReady ? (
                                    <X className="size-5" />
                                ) : (
                                    <Check className="size-5" />
                                )}
                            </button>

                            <div className="flex flex-col flex-1 min-w-0">
                                {/* Top Row: Quantity & Title */}
                                <div className="flex items-center gap-3 min-h-[32px]">
                                    <div className={`px-2 min-w-[32px] h-8 rounded-lg border flex items-center justify-center font-black text-xs italic transition-all shrink-0 ${item.isReady ? 'bg-primary border-primary text-black' : 'bg-surface-light border-border-subtle text-primary'}`}>
                                        {(!item.isReady && item.readyQuantity && item.readyQuantity < item.quantity)
                                            ? `${item.readyQuantity} / ${item.quantity}`
                                            : `${item.quantity}x`
                                        }
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap flex-1">
                                        <span className={`text-base font-black text-text-main uppercase leading-tight tracking-tight ${item.isReady ? 'line-through decoration-primary/50 opacity-60' : ''}`}>
                                            {item.title}
                                        </span>
                                        {item.isServed && (
                                            <span className="bg-green-500 text-white text-[8px] font-black uppercase px-2 py-0.5 rounded-full animate-pulse tracking-tighter shadow-sm shadow-green-500/20">
                                                Served
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Customizations Area (Aligned below title) */}
                                <div className="pl-0 mt-1">
                                    {/* Component Attributes Group */}
                                    {(item.selectedVariant || item.selectedFlavor) && (
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-1">
                                            {item.selectedVariant && (
                                                <div className="flex items-center gap-1">
                                                    <span className="text-[8px] text-text-muted font-black uppercase tracking-widest">Size:</span>
                                                    <span className="text-[10px] text-primary font-black uppercase">{item.selectedVariant.label}</span>
                                                </div>
                                            )}
                                            {item.selectedFlavor && (
                                                <div className="flex items-center gap-1 border-l border-border-subtle pl-3">
                                                    <span className="text-[8px] text-text-muted font-black uppercase tracking-widest">Flavor:</span>
                                                    <span className="text-[10px] text-indigo-400 font-black uppercase">{item.selectedFlavor.label}</span>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* [Premium Bundled Sub-items] */}
                                    {item.subItems && item.subItems.length > 0 && (
                                        <div className="space-y-0.5 pl-3 border-l-2 border-primary/30 py-0.5 mb-1 bg-primary/[0.02] rounded-r-lg">
                                            {groupSubItems(item.subItems).map((group: any, sIdx: number) => {
                                                const si = group.item;
                                                return (
                                                    <div key={`sub-${sIdx}`} className="flex flex-col gap-0.5 group/sub">
                                                        <div className="flex items-center gap-2">
                                                            <div className="size-1 rounded-full bg-primary/40 shrink-0 group-hover/sub:bg-primary transition-colors" />
                                                            <span className={`text-[11px] font-black text-text-main/90 uppercase tracking-tight leading-none ${item.isReady ? 'line-through decoration-primary/30 opacity-50' : ''}`}>
                                                                {group.quantity > 1 ? `${group.quantity}x ` : ''}{si.title}
                                                            </span>
                                                        </div>
                                                        
                                                        {/* Sub-item Attributes (Mirroring Main Item Style) */}
                                                        {(si.selectedVariant || si.selectedFlavor) && (
                                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-3 mt-0.5">
                                                                {si.selectedVariant && (
                                                                    <div className="flex items-center gap-1">
                                                                        <span className="text-[7px] text-text-muted font-black uppercase tracking-tight">Size:</span>
                                                                        <span className="text-[8px] text-primary/80 font-black uppercase">{si.selectedVariant.label}</span>
                                                                    </div>
                                                                )}
                                                                {si.selectedFlavor && (
                                                                    <div className={`flex items-center gap-1 ${si.selectedVariant ? 'border-l border-border-subtle pl-2' : ''}`}>
                                                                        <span className="text-[7px] text-text-muted font-black uppercase tracking-tight">Flavor:</span>
                                                                        <span className="text-[8px] text-indigo-400/80 font-black uppercase">{si.selectedFlavor.label}</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* [Fixed Deal Items or Grouped Items] */}
                                    {item.items && item.items.length > 0 && (
                                        <div className="space-y-0.5 pl-3 border-l-2 border-primary/30 py-0.5 mb-1 bg-primary/[0.02] rounded-r-lg">
                                            {groupSubItems(item.items.filter((si: any, idx: number) => {
                                                if (si.selectionType === 'category' || si.isFlavorDynamic) return false;
                                                return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                                            })).map((group: any, sIdx: number) => {
                                                const si = group.item;
                                                const vLabel = si.selectedVariant?.label || si.variantLabel || si.size;
                                                const fLabel = si.selectedFlavor?.label || si.flavorLabel;
                                                return (
                                                    <div key={`fixed-${sIdx}`} className="flex flex-col gap-0.5 group/sub">
                                                        <div className="flex items-center gap-2">
                                                            <div className="size-1 rounded-full bg-primary/40 shrink-0 group-hover/sub:bg-primary transition-colors" />
                                                            <span className={`text-[11px] font-black text-text-main/90 uppercase tracking-tight leading-none ${item.isReady ? 'line-through decoration-primary/30 opacity-50' : ''}`}>
                                                                {group.quantity > 1 ? `${group.quantity}x ` : ''}{si.productTitle || si.title}
                                                            </span>
                                                        </div>
                                                        
                                                        {(vLabel || fLabel) && (
                                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-3 mt-0.5">
                                                                {vLabel && (
                                                                    <div className="flex items-center gap-1">
                                                                        <span className="text-[7px] text-text-muted font-black uppercase tracking-tight">Size:</span>
                                                                        <span className="text-[8px] text-primary/80 font-black uppercase">{vLabel}</span>
                                                                    </div>
                                                                )}
                                                                {fLabel && (
                                                                    <div className={`flex items-center gap-1 ${vLabel ? 'border-l border-border-subtle pl-2' : ''}`}>
                                                                        <span className="text-[7px] text-text-muted font-black uppercase tracking-tight">Flavor:</span>
                                                                        <span className="text-[8px] text-indigo-400/80 font-black uppercase">{fLabel}</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* [Dynamic Deal Selections] */}
                                    {item.selectedSelections && item.selectedSelections.length > 0 && (
                                        <div className="space-y-0.5 pl-3 border-l-2 border-amber-500/30 py-0.5 mb-1 bg-amber-500/[0.02] rounded-r-lg">
                                            {groupSubItems(item.selectedSelections).map((group: any, sIdx: number) => {
                                                const sel = group.item;
                                                const variantLabel = sel.selectedVariant?.label || sel.variantLabel || sel.size;
                                                const flavorLabel = sel.selectedFlavor?.label || sel.flavorLabel;
                                                return (
                                                    <div key={`sel-${sIdx}`} className="flex flex-col gap-0.5 group/sub">
                                                        <div className="flex items-center gap-2">
                                                            <div className="size-1 rounded-full bg-amber-500/40 shrink-0 group-hover/sub:bg-amber-500 transition-colors" />
                                                            <span className={`text-[11px] font-black text-text-main/90 uppercase tracking-tight leading-none ${item.isReady ? 'line-through decoration-amber-500/30 opacity-50' : ''}`}>
                                                                {group.quantity > 1 ? `${group.quantity}x ` : ''}{sel.title || sel.productTitle}
                                                            </span>
                                                        </div>
                                                        
                                                        {(variantLabel || flavorLabel) && (
                                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-3 mt-0.5">
                                                                {variantLabel && (
                                                                    <div className="flex items-center gap-1">
                                                                        <span className="text-[7px] text-text-muted font-black uppercase tracking-tight">Size:</span>
                                                                        <span className="text-[8px] text-amber-500/80 font-black uppercase">{variantLabel}</span>
                                                                    </div>
                                                                )}
                                                                {flavorLabel && (
                                                                    <div className={`flex items-center gap-1 ${variantLabel ? 'border-l border-border-subtle pl-2' : ''}`}>
                                                                        <span className="text-[7px] text-text-muted font-black uppercase tracking-tight">Flavor:</span>
                                                                        <span className="text-[8px] text-amber-500/80 font-black uppercase">{flavorLabel}</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {item.instructions && (
                                        <div className="mt-1 p-2 bg-danger/5 border border-danger/20 rounded-lg max-w-fit">
                                            <span className="text-[10px] text-danger font-black uppercase italic tracking-tight flex items-center gap-1.5 font-mono">
                                                <div className="size-1 bg-danger rounded-full animate-pulse" />
                                                Chef: {item.instructions}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Footer Actions */}
            <div className="p-4 bg-surface-light/30 border-t border-border-subtle grid grid-cols-2 gap-3">
                {order.status === 'pending' ? (
                    <button
                        disabled={isStatusLoading}
                        onClick={async () => {
                            setIsStatusLoading(true);
                            try { await onUpdateStatus(order.id, 'cooking'); }
                            finally { setIsStatusLoading(false); }
                        }}
                        className="col-span-2 py-3 bg-surface-lighter hover:bg-surface-light hover:border-border-subtle text-text-main font-black uppercase text-[10px] tracking-widest rounded-xl border border-border-subtle transition-all flex items-center justify-center gap-2 group cursor-pointer shadow-sm"
                    >
                        {isStatusLoading ? (
                            <div className="size-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                            <Flame className="size-4 text-primary group-hover:rotate-12 transition-transform" />
                        )}
                        {isStatusLoading ? 'Syncing...' : 'Start Preparation'}
                    </button>
                ) : (
                    <>
                        <div className={`col-span-2 flex items-center justify-center py-2 rounded-xl mb-1 ${isWaitingForOthers ? 'bg-blue-500/10' : 'bg-primary/10'}`}>
                            <span className={`text-[8px] font-black uppercase tracking-[0.3em] flex items-center gap-2 ${isWaitingForOthers ? 'text-blue-400' : 'text-primary'}`}>
                                <span className={`size-1 rounded-full animate-ping ${isWaitingForOthers ? 'bg-blue-400' : 'bg-primary'}`}></span>
                                {isWaitingForOthers ? 'Ready - Pending Others' : 'In Production'}
                            </span>
                        </div>
                        {isWaitingForOthers && (
                            <div className="col-span-2 px-4 py-2 bg-blue-500/5 border border-blue-500/20 rounded-xl mb-2 text-center">
                                <p className="text-[9px] font-black text-blue-500/80 uppercase tracking-tight">
                                    Your section is clear. Waiting for other chefs to finish.
                                </p>
                            </div>
                        )}
                        <button
                            disabled={isStatusLoading}
                            onClick={async () => {
                                setIsStatusLoading(true);
                                try { await onUpdateStatus(order.id, 'pending'); }
                                finally { setIsStatusLoading(false); }
                            }}
                            className="py-3 bg-surface-lighter hover:bg-surface-light text-text-muted hover:text-text-main font-black uppercase text-[9px] tracking-widest rounded-xl transition-all cursor-pointer border border-border-subtle flex items-center justify-center"
                        >
                            {isStatusLoading ? (
                                <div className="size-3 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
                            ) : 'Recall'}
                        </button>
                        <button
                            disabled={isBulkLoading}
                            onClick={async () => {
                                setIsBulkLoading(true);
                                try { await onFinishAction(order.id); }
                                finally { setIsBulkLoading(false); }
                            }}
                            className="py-3 bg-primary hover:bg-primary-light text-black font-black uppercase text-[9px] tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer"
                        >
                            {isBulkLoading ? (
                                <div className="size-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                            ) : (
                                <CheckCircle2 className="size-4" />
                            )}
                            {isBulkLoading ? 'Processing' : 'Mark Ready'}
                        </button>
                    </>
                )}
            </div>
        </div>
    );
});
