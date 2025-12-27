import React, { useState } from 'react';
import { Timestamp } from 'firebase/firestore';
import ConfirmationModal from '../ui/ConfirmationModal';
import { DispatchOrderDetailsModal } from './DispatchOrderDetailsModal';

interface DispatchOrder {
    id: string;
    orderNumber?: string;
    items: any[];
    status: 'ready' | 'out_for_delivery';
    createdAt: any;
    tableNumber?: string;
    deliveryMethod: 'dine_in' | 'takeaway' | 'delivery' | 'dine-in' | 'pickup' | 'kiosk';
    shippingAddress?: string;
    contactInfo?: {
        fullName: string;
        phone: string;
        address?: string;
    };
    total: number;
    paymentStatus?: 'paid' | 'unpaid';
}

interface DispatchOrderCardProps {
    order: DispatchOrder;
    onUpdateStatus: (orderId: string, newStatus: string) => Promise<void>;
    onUpdatePaymentStatus: (orderId: string, newPaymentStatus: 'paid' | 'unpaid') => Promise<void>;
}

export const DispatchOrderCard: React.FC<DispatchOrderCardProps> = ({
    order,
    onUpdateStatus,
    onUpdatePaymentStatus,
}) => {
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        type: 'status' | 'payment';
        newStatus?: string;
        newPaymentStatus?: 'paid' | 'unpaid';
        title: string;
        message: string;
    }>({
        isOpen: false,
        type: 'status',
        title: '',
        message: ''
    });

    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

    const [isUpdating, setIsUpdating] = useState(false);

    const getTimeElapsed = (timestamp: any) => {
        if (!timestamp) return '0m';
        const now = new Date();
        const created = timestamp instanceof Timestamp ? timestamp.toDate() : new Date(timestamp);
        const diff = Math.floor((now.getTime() - created.getTime()) / 60000);
        return `${diff}m`;
    };

    const handleActionClick = (newStatus: string, title: string, message: string) => {
        setConfirmModal({
            isOpen: true,
            type: 'status',
            newStatus,
            title,
            message
        });
    };

    const handlePaymentClick = (newPaymentStatus: 'paid' | 'unpaid') => {
        setConfirmModal({
            isOpen: true,
            type: 'payment',
            newPaymentStatus,
            title: newPaymentStatus === 'paid' ? 'Mark as Paid?' : 'Mark as Unpaid?',
            message: newPaymentStatus === 'paid'
                ? 'Confirm that you have received the payment for this order.'
                : 'Are you sure you want to mark this as unpaid?'
        });
    };

    const handleConfirm = async () => {
        setIsUpdating(true);
        try {
            if (confirmModal.type === 'status' && confirmModal.newStatus) {
                await onUpdateStatus(order.id, confirmModal.newStatus);
            } else if (confirmModal.type === 'payment' && confirmModal.newPaymentStatus) {
                await onUpdatePaymentStatus(order.id, confirmModal.newPaymentStatus);
            }
        } finally {
            setIsUpdating(false);
            setConfirmModal((prev: any) => ({ ...prev, isOpen: false }));
        }
    };

    const waitTime = parseInt(getTimeElapsed(order.createdAt));
    const isDelayed = waitTime > 30; // Dispatch might have longer wait times than kitchen

    return (
        <div
            onClick={() => setIsDetailModalOpen(true)}
            className={`bg-surface border rounded-3xl overflow-hidden flex flex-col transition-all duration-500 hover:shadow-2xl hover:shadow-primary/5 cursor-pointer ${order.status === 'out_for_delivery' ? 'border-blue-500/40' : 'border-white/5'
                } ${isDelayed ? 'ring-1 ring-danger/30' : ''}`}
        >
            {/* Order Header */}
            <div className={`p-5 flex justify-between items-start ${order.status === 'out_for_delivery' ? 'bg-blue-500/5' : 'bg-black/20'
                }`}>
                <div className="flex flex-col">
                    <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">ID</span>
                        <span className="text-sm font-black text-white uppercase tracking-tighter">#{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        {order.deliveryMethod === 'kiosk' ? (
                            <div className="bg-orange-500/20 text-orange-400 text-[9px] font-black uppercase px-2 py-0.5 rounded-full border border-orange-500/20">
                                Kiosk {order.tableNumber && `#${order.tableNumber}`}
                            </div>
                        ) : order.deliveryMethod === 'dine-in' || order.deliveryMethod === 'dine_in' ? (
                            <div className="bg-primary text-black text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                                Table {order.tableNumber}
                            </div>
                        ) : order.deliveryMethod === 'takeaway' || order.deliveryMethod === 'pickup' ? (
                            <div className="bg-purple-500/20 text-purple-400 text-[9px] font-black uppercase px-2 py-0.5 rounded-full border border-purple-500/20">
                                {order.deliveryMethod === 'pickup' ? 'Pickup' : 'Takeaway'}
                            </div>
                        ) : (
                            <div className="bg-blue-500/20 text-blue-400 text-[9px] font-black uppercase px-2 py-0.5 rounded-full border border-blue-500/20">
                                Delivery
                            </div>
                        )}
                    </div>
                </div>

                <div className={`flex flex-col items-end gap-1 ${isDelayed ? 'text-danger' : 'text-primary'}`}>
                    <div className="flex items-center gap-1 font-black text-xl leading-none">
                        <span className="material-symbols-outlined text-base">schedule</span>
                        {getTimeElapsed(order.createdAt)}
                    </div>
                    <span className="text-[8px] font-black uppercase tracking-widest opacity-60">Since Order</span>
                </div>
            </div>

            {/* Customer Info */}
            <div className="px-6 py-4 bg-white/5 border-y border-white/5">
                <div className="flex items-center gap-3 mb-2">
                    <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                        <span className="material-symbols-outlined text-lg">person</span>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-xs font-black text-white uppercase tracking-wide">
                            {order.contactInfo?.fullName || 'Guest Customer'}
                        </span>
                        <span className="text-[10px] text-gray-500 font-bold">
                            {order.contactInfo?.phone || 'N/A'}
                        </span>
                    </div>
                </div>
                {(order.deliveryMethod === 'delivery') && (order.shippingAddress || order.contactInfo?.address) && (
                    <div className="flex items-start gap-3 mt-3 p-3 bg-black/40 rounded-xl border border-white/5">
                        <span className="material-symbols-outlined text-primary text-sm mt-0.5">location_on</span>
                        <span className="text-[10px] text-gray-400 font-medium leading-relaxed italic">
                            {order.shippingAddress || order.contactInfo?.address}
                        </span>
                    </div>
                )}
            </div>

            {/* Summary */}
            <div className="p-6 flex-1">
                <div className="flex justify-between items-center mb-4">
                    <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Order Summary</span>
                    <span className="text-sm font-black text-primary">Rs. {order.total.toFixed(0)}</span>
                </div>
                <div className="space-y-3 max-h-[150px] overflow-y-auto no-scrollbar">
                    {order.items.map((item: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-3">
                            <div className="size-6 min-w-[24px] rounded bg-darker border border-white/5 flex items-center justify-center font-black text-[10px] text-primary">
                                {item.quantity}x
                            </div>
                            <span className="text-xs font-bold text-gray-300 uppercase tracking-wide truncate">
                                {item.title}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Payment Status Bar */}
            <div className={`px-6 py-3 flex items-center justify-between border-t border-white/5 ${order.paymentStatus === 'paid' ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
                <div className="flex items-center gap-2">
                    <span className={`size-2 rounded-full ${order.paymentStatus === 'paid' ? 'bg-green-500 animate-pulse' : 'bg-red-500 animate-pulse'}`}></span>
                    <span className={`text-[10px] font-black uppercase tracking-widest ${order.paymentStatus === 'paid' ? 'text-green-500' : 'text-red-500'}`}>
                        {order.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                    </span>
                </div>
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        handlePaymentClick(order.paymentStatus === 'paid' ? 'unpaid' : 'paid');
                    }}
                    className="text-[9px] font-black uppercase tracking-tighter text-gray-400 hover:text-white transition-colors cursor-pointer"
                >
                    {order.paymentStatus === 'paid' ? 'Mark as Unpaid' : 'Mark as Paid'}
                </button>
            </div>

            {/* Actions */}
            <div className="p-5 bg-black/40 border-t border-white/5">
                {order.deliveryMethod === 'delivery' ? (
                    order.status === 'ready' ? (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onUpdateStatus(order.id, 'out_for_delivery');
                            }}
                            className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black uppercase text-[10px] tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 cursor-pointer"
                        >
                            <span className="material-symbols-outlined text-base">local_shipping</span>
                            Dispatch for Delivery
                        </button>
                    ) : (
                        <div className="grid grid-cols-2 gap-3" onClick={(e) => e.stopPropagation()}>
                            <button
                                onClick={() => onUpdateStatus(order.id, 'ready')}
                                className="py-4 bg-white/5 hover:bg-white/10 text-gray-400 font-black uppercase text-[9px] tracking-widest rounded-xl transition-all cursor-pointer"
                            >
                                Recall
                            </button>
                            <button
                                onClick={() => handleActionClick('completed', 'Complete Order?', 'Confirm that the customer has received their food.')}
                                className="py-4 bg-primary hover:bg-primary-light text-black font-black uppercase text-[9px] tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-base">check_circle</span>
                                Handed Over
                            </button>
                        </div>
                    )
                ) : (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            handleActionClick('completed', 'Finalize Order?', 'Ready to mark this order as completed?');
                        }}
                        className="w-full py-4 bg-primary hover:bg-primary-light text-black font-black uppercase text-[10px] tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-base">check_circle</span>
                        Mark as Completed
                    </button>
                )}
            </div>

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal((prev: any) => ({ ...prev, isOpen: false }))}
                onConfirm={handleConfirm}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText="Yes, Proceed"
                isLoading={isUpdating}
                variant={confirmModal.newStatus === 'completed' ? 'primary' : 'warning'}
            />

            {isDetailModalOpen && (
                <DispatchOrderDetailsModal
                    order={order}
                    onClose={() => setIsDetailModalOpen(false)}
                />
            )}
        </div>
    );
};
