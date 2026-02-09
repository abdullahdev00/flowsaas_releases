import React, { useState } from 'react';
import { Printer, Clock, X, Check, Flame, CheckCircle2 } from 'lucide-react';
import { Timestamp } from 'firebase/firestore';

interface KitchenOrder {
    id: string;
    orderNumber?: string;
    items: any[];
    status: 'pending' | 'cooking' | 'ready';
    createdAt: any;
    tableNumber?: string;
    deliveryMethod: string;
    contactInfo?: {
        fullName: string;
    };
    _originalItemsCount?: number;
    _globalReadyCount?: number;
}

interface KitchenOrderCardProps {
    order: KitchenOrder;
    onUpdateStatus: (orderId: string, newStatus: string) => Promise<void>;
    onToggleItemReady: (orderId: string, itemIdx: number) => Promise<void>;
    onFinishAction: (orderId: string) => Promise<void>;
    isPrinted?: boolean;
    targetTime: number;
    isFocused?: boolean;
}

export const KitchenOrderCard: React.FC<KitchenOrderCardProps> = ({
    order,
    onUpdateStatus,
    onToggleItemReady,
    onFinishAction,
    isPrinted = false,
    targetTime,
    isFocused = false
}) => {
    const [loadingItems, setLoadingItems] = useState<Record<number, boolean>>({});
    const [isBulkLoading, setIsBulkLoading] = useState(false);
    const [isStatusLoading, setIsStatusLoading] = useState(false);

    const getTimeElapsed = (timestamp: any) => {
        if (!timestamp) return '0m';
        const now = new Date();
        const created = timestamp instanceof Timestamp ? timestamp.toDate() : new Date(timestamp);
        const diff = Math.floor((now.getTime() - created.getTime()) / 60000);
        return `${diff}m`;
    };

    const waitTime = parseInt(getTimeElapsed(order.createdAt));
    const isDelayed = waitTime >= targetTime;
    const isWarning = waitTime >= (targetTime * 0.7); // Warning at 70% of target time
    const readyCount = order.items.filter(i => i.isReady).length;
    const progress = Math.round((readyCount / order.items.length) * 100);

    // Cross-section check
    const isSectionFinished = readyCount === order.items.length;
    const isWaitingForOthers = isSectionFinished &&
        order._originalItemsCount !== undefined &&
        order._globalReadyCount !== undefined &&
        order._globalReadyCount < order._originalItemsCount;

    return (
        <div
            className={`bg-surface border rounded-3xl overflow-hidden flex flex-col transition-all duration-500 hover:shadow-2xl hover:shadow-primary/5 ${order.status === 'cooking' ? 'border-primary/40' : 'border-border-subtle'
                } ${isDelayed ? 'ring-1 ring-danger/30' : ''} ${isFocused ? 'ring-4 ring-primary shadow-2xl scale-[1.02] z-10' : ''}`}
        >
            {/* Order Header */}
            <div className={`p-5 flex justify-between items-start ${order.status === 'cooking' ? 'bg-primary/5' : 'bg-surface-light/30'
                }`}>
                <div className="flex flex-col">
                    <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Ticket</span>
                        <span className="text-sm font-black text-text-main uppercase tracking-tighter">#{order.orderNumber?.toString().padStart(3, '0') ?? order.id.slice(-6).toUpperCase()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        {order.deliveryMethod === 'dine_in' ? (
                            <div className="bg-primary text-black text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                                Table {order.tableNumber}
                            </div>
                        ) : (
                            <div className="bg-surface-lighter border border-border-subtle text-text-muted text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                                {order.deliveryMethod}
                            </div>
                        )}
                        {isPrinted && (
                            <div className="bg-green-500/10 text-green-500 text-[8px] font-black uppercase px-2 py-0.5 rounded-full flex items-center gap-1 border border-green-500/20">
                                <Printer className="size-3" />
                                KOT Printed
                            </div>
                        )}
                    </div>
                </div>

                <div className={`flex flex-col items-end gap-1 ${isDelayed ? 'text-danger' :
                    isWarning ? 'text-amber-500' :
                        'text-primary'
                    }`}>
                    <div className="flex items-center gap-1 font-black text-xl leading-none">
                        <Clock className="size-4" />
                        {getTimeElapsed(order.createdAt)}
                    </div>
                    <span className="text-[8px] font-black uppercase tracking-widest opacity-60">
                        {isDelayed ? 'Delayed' : isWarning ? 'Status: Amber' : 'Elapsed Time'}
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
            <div className="p-6 flex-1 space-y-4 max-h-[300px] overflow-y-auto no-scrollbar">
                {order.items.map((item: any, idx: number) => {
                    const originalIdx = item._originalIndex ?? idx;
                    const isLoading = loadingItems[originalIdx];
                    return (
                        <div
                            key={idx}
                            className={`flex items-center gap-4 group/item transition-all ${item.isReady ? 'opacity-40 grayscale' : 'opacity-100'}`}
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
                                className={`size-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${item.isServed
                                    ? 'bg-green-500/10 text-green-500 border border-green-500/20 cursor-default shadow-none'
                                    : item.isReady
                                        ? 'bg-danger/10 text-danger border border-danger/20 hover:bg-danger hover:text-white'
                                        : 'bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-black'
                                    } ${isLoading ? 'animate-pulse' : ''}`}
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

                            <div className="flex items-start gap-4 flex-1">
                                <div className={`px-2 min-w-[32px] h-8 rounded-lg border flex items-center justify-center font-black text-xs italic transition-all ${item.isReady ? 'bg-primary border-primary text-black' : 'bg-surface-light border-border-subtle text-primary'}`}>
                                    {item.readyQuantity && item.readyQuantity < item.quantity
                                        ? `${item.readyQuantity} / ${item.quantity}`
                                        : `${item.quantity}x`
                                    }
                                </div>
                                <div className="flex flex-col">
                                    <div className="flex items-center gap-2">
                                        <span className={`text-sm font-black text-text-main uppercase leading-tight tracking-wide ${item.isReady ? 'line-through decoration-primary/50' : ''}`}>
                                            {item.title}
                                        </span>
                                        {item.isServed && (
                                            <span className="bg-green-500 text-white text-[8px] font-black uppercase px-2 py-0.5 rounded-full animate-pulse tracking-tighter shadow-sm shadow-green-500/20">
                                                Served
                                            </span>
                                        )}
                                    </div>
                                    {item.selectedVariant && (
                                        <span className="text-[9px] text-primary/70 font-black uppercase tracking-widest mt-0.5">
                                            Size: {item.selectedVariant.label}
                                        </span>
                                    )}
                                    {item.instructions && (
                                        <span className="text-[10px] text-danger font-black uppercase mt-1 italic tracking-tighter">
                                            Note: {item.instructions}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Footer Actions */}
            <div className="p-5 bg-surface-light/30 border-t border-border-subtle grid grid-cols-2 gap-3">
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
};
