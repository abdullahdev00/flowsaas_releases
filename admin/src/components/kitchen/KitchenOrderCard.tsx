import React from 'react';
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
}

interface KitchenOrderCardProps {
    order: KitchenOrder;
    onUpdateStatus: (orderId: string, newStatus: string) => Promise<void>;
    onToggleItemReady: (orderId: string, itemIdx: number) => Promise<void>;
    onFinishAction: (orderId: string) => Promise<void>;
    isPrinted?: boolean;
}

export const KitchenOrderCard: React.FC<KitchenOrderCardProps> = ({
    order,
    onUpdateStatus,
    onToggleItemReady,
    onFinishAction,
    isPrinted = false
}) => {
    const getTimeElapsed = (timestamp: any) => {
        if (!timestamp) return '0m';
        const now = new Date();
        const created = timestamp instanceof Timestamp ? timestamp.toDate() : new Date(timestamp);
        const diff = Math.floor((now.getTime() - created.getTime()) / 60000);
        return `${diff}m`;
    };

    const waitTime = parseInt(getTimeElapsed(order.createdAt));
    const isDelayed = waitTime > 15;
    const readyCount = order.items.filter(i => i.isReady).length;
    const progress = Math.round((readyCount / order.items.length) * 100);

    return (
        <div
            className={`bg-surface border rounded-3xl overflow-hidden flex flex-col transition-all duration-500 hover:shadow-2xl hover:shadow-primary/5 ${order.status === 'cooking' ? 'border-primary/40' : 'border-white/5'
                } ${isDelayed ? 'ring-1 ring-danger/30' : ''}`}
        >
            {/* Order Header */}
            <div className={`p-5 flex justify-between items-start ${order.status === 'cooking' ? 'bg-primary/5' : 'bg-black/20'
                }`}>
                <div className="flex flex-col">
                    <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Ticket</span>
                        <span className="text-sm font-black text-white uppercase tracking-tighter">#{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : order.id.slice(-6).toUpperCase()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        {order.deliveryMethod === 'dine_in' ? (
                            <div className="bg-primary text-black text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                                Table {order.tableNumber}
                            </div>
                        ) : (
                            <div className="bg-white/10 text-gray-400 text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                                {order.deliveryMethod}
                            </div>
                        )}
                        {isPrinted && (
                            <div className="bg-green-500/10 text-green-500 text-[8px] font-black uppercase px-2 py-0.5 rounded-full flex items-center gap-1 border border-green-500/20">
                                <span className="material-symbols-outlined text-[10px]">print</span>
                                KOT Printed
                            </div>
                        )}
                    </div>
                </div>

                <div className={`flex flex-col items-end gap-1 ${isDelayed ? 'text-danger' : 'text-primary'}`}>
                    <div className="flex items-center gap-1 font-black text-xl leading-none">
                        <span className="material-symbols-outlined text-base">schedule</span>
                        {getTimeElapsed(order.createdAt)}
                    </div>
                    <span className="text-[8px] font-black uppercase tracking-widest opacity-60">Elapsed Time</span>
                </div>
            </div>

            {/* Progress Bar (Only show if started) */}
            {order.status === 'cooking' && (
                <div className="h-1 w-full bg-white/5 overflow-hidden">
                    <div
                        className="h-full bg-primary transition-all duration-500"
                        style={{ width: `${progress}%` }}
                    ></div>
                </div>
            )}

            {/* Items List */}
            <div className="p-6 flex-1 space-y-4 max-h-[300px] overflow-y-auto no-scrollbar">
                {order.items.map((item: any, idx: number) => (
                    <div
                        key={idx}
                        className={`flex items-center gap-4 group/item transition-all ${item.isReady ? 'opacity-40 grayscale' : 'opacity-100'}`}
                    >
                        <button
                            onClick={() => onToggleItemReady(order.id, item._originalIndex ?? idx)}
                            className={`size-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${item.isReady
                                ? 'bg-danger/10 text-danger border border-danger/20 hover:bg-danger hover:text-white'
                                : 'bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-black'
                                }`}
                            title={item.isReady ? "Recall Item" : "Mark as Ready"}
                        >
                            <span className="material-symbols-outlined text-xl font-black">
                                {item.isReady ? 'close' : 'check'}
                            </span>
                        </button>

                        <div className="flex items-start gap-4 flex-1">
                            <div className={`size-8 min-w-[32px] rounded-lg border flex items-center justify-center font-black text-sm italic transition-all ${item.isReady ? 'bg-primary border-primary text-black' : 'bg-darker border-white/5 text-primary'}`}>
                                {item.quantity}x
                            </div>
                            <div className="flex flex-col">
                                <span className={`text-sm font-black text-white uppercase leading-tight tracking-wide ${item.isReady ? 'line-through decoration-primary/50' : ''}`}>{item.title}</span>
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
                ))}
            </div>

            {/* Footer Actions */}
            <div className="p-5 bg-black/40 border-t border-white/5 grid grid-cols-2 gap-3">
                {order.status === 'pending' ? (
                    <button
                        onClick={() => onUpdateStatus(order.id, 'cooking')}
                        className="col-span-2 py-3 bg-white/5 hover:bg-white/10 text-white font-black uppercase text-[10px] tracking-widest rounded-xl border border-white/10 transition-all flex items-center justify-center gap-2 group cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-base group-hover:rotate-12 transition-transform">stove</span>
                        Start Preparation
                    </button>
                ) : (
                    <>
                        <div className="col-span-2 flex items-center justify-center py-2 bg-primary/10 rounded-xl mb-1">
                            <span className="text-[8px] font-black text-primary uppercase tracking-[0.3em] flex items-center gap-2">
                                <span className="size-1 bg-primary rounded-full animate-ping"></span>
                                In Production
                            </span>
                        </div>
                        <button
                            onClick={() => onUpdateStatus(order.id, 'pending')}
                            className="py-3 bg-white/5 hover:bg-white/10 text-gray-500 hover:text-white font-black uppercase text-[9px] tracking-widest rounded-xl transition-all cursor-pointer"
                        >
                            Recall
                        </button>
                        <button
                            onClick={() => onFinishAction(order.id)}
                            className="py-3 bg-primary hover:bg-primary-light text-black font-black uppercase text-[9px] tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer"
                        >
                            <span className="material-symbols-outlined text-base">check_circle</span>
                            Finish
                        </button>
                    </>
                )}
            </div>
        </div>
    );
};
