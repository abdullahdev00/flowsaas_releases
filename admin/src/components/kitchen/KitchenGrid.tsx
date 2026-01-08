import React from 'react';
import { KitchenOrderCard } from './KitchenOrderCard';

interface KitchenOrder {
    id: string;
    items: any[];
    status: 'pending' | 'cooking' | 'ready';
    createdAt: any;
    tableNumber?: string;
    deliveryMethod: string;
    contactInfo?: {
        fullName: string;
    };
}

interface KitchenGridProps {
    orders: KitchenOrder[];
    onUpdateStatus: (orderId: string, newStatus: string) => Promise<void>;
    onToggleItemReady: (orderId: string, itemIdx: number) => Promise<void>;
    onFinishAction: (orderId: string) => Promise<void>;
    printedOrders?: Record<string, boolean>;
}

export const KitchenGrid: React.FC<KitchenGridProps> = ({
    orders,
    onUpdateStatus,
    onToggleItemReady,
    onFinishAction,
    printedOrders = {}
}) => {
    return (
        <div className="lg:col-span-3">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {orders.map((order) => (
                    <KitchenOrderCard
                        key={order.id}
                        order={order}
                        onUpdateStatus={onUpdateStatus}
                        onToggleItemReady={onToggleItemReady}
                        onFinishAction={onFinishAction}
                        isPrinted={!!printedOrders[order.id]}
                    />
                ))}

                {orders.length === 0 && (
                    <div className="col-span-full py-20 flex flex-col items-center justify-center bg-surface border border-dashed border-white/5 rounded-[3rem] opacity-20 grayscale">
                        <span className="material-symbols-outlined text-8xl mb-4 italic">kitchen</span>
                        <p className="text-xl font-black uppercase tracking-[0.4em]">Zero Active Protocols</p>
                    </div>
                )}
            </div>
        </div>
    );
};
