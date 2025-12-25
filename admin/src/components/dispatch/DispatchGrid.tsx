import React from 'react';
import { DispatchOrderCard } from './DispatchOrderCard';

interface DispatchGridProps {
    orders: any[];
    onUpdateStatus: (orderId: string, newStatus: string) => Promise<void>;
    onUpdatePaymentStatus: (orderId: string, newPaymentStatus: 'paid' | 'unpaid') => Promise<void>;
}

export const DispatchGrid: React.FC<DispatchGridProps> = ({ orders, onUpdateStatus, onUpdatePaymentStatus }) => {
    if (orders.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-32 opacity-20 grayscale">
                <span className="material-symbols-outlined text-8xl mb-4">local_shipping</span>
                <p className="text-sm font-black uppercase tracking-[0.4em]">Queue Cleared</p>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
            {orders.map(order => (
                <DispatchOrderCard
                    key={order.id}
                    order={order}
                    onUpdateStatus={onUpdateStatus}
                    onUpdatePaymentStatus={onUpdatePaymentStatus}
                />
            ))}
        </div>
    );
};
