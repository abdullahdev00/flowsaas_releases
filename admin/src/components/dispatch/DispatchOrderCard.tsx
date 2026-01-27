import React, { useState } from 'react';
import { Clock, User, MapPin, Truck, CheckCircle2, ChevronDown, UserCheck } from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import ConfirmationModal from '../ui/ConfirmationModal';
import { DispatchOrderDetailsModal } from './DispatchOrderDetailsModal';
import { useAuth } from '../../context/AuthContext';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';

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
    riderId?: string;
    riderName?: string;
    riderPaymentStatus?: 'pending' | 'collected' | 'settled';
    timeline?: any[];
}

interface DispatchOrderCardProps {
    order: DispatchOrder;
    onUpdateStatus: (orderId: string, newStatus: string, assignedRider?: any) => Promise<void>;
    onUpdatePaymentStatus: (orderId: string, newPaymentStatus: 'paid' | 'unpaid') => Promise<void>;
    onToggleItemServed?: (orderId: string, itemIdx: number) => Promise<void>;
    riders?: any[];
    ridersActiveCounts?: Record<string, number>;
    dispatchSettings?: any;
    currentRiderActiveCount?: number;
    isFocused?: boolean;
}

export const DispatchOrderCard: React.FC<DispatchOrderCardProps> = ({
    order,
    onUpdateStatus,
    onUpdatePaymentStatus,
    onToggleItemServed,
    riders = [],
    ridersActiveCounts = {},
    dispatchSettings,
    currentRiderActiveCount = 0,
    isFocused = false
}) => {
    const { user, role } = useAuth();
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
    const [selectedRider, setSelectedRider] = useState<any>(null);
    const selectRef = React.useRef<HTMLSelectElement>(null);

    // Keyboard shortcuts for the FOCUSED card
    useKeyboardShortcuts({
        'enter': () => {
            if (!isFocused || isDetailModalOpen) return;
            if (order.status === 'ready' && selectedRider) {
                handleConfirm(); // If rider selected, assign
            } else {
                setIsDetailModalOpen(true); // Otherwise open details
            }
        },
        'alt+r': () => {
            if (!isFocused) return;
            selectRef.current?.focus();
        },
        'escape': () => {
            if (isDetailModalOpen) setIsDetailModalOpen(false);
        }
    });

    // Listen for keyboard-triggered detail view
    React.useEffect(() => {
        const handler = (e: any) => {
            if (e.detail === order.id) {
                setIsDetailModalOpen(true);
            }
        };
        window.addEventListener('dispatch-open-details', handler);
        return () => window.removeEventListener('dispatch-open-details', handler);
    }, [order.id]);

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
                await onUpdateStatus(order.id, confirmModal.newStatus, selectedRider);
            } else if (confirmModal.type === 'payment' && confirmModal.newPaymentStatus) {
                await onUpdatePaymentStatus(order.id, confirmModal.newPaymentStatus);
            }
        } finally {
            setIsUpdating(false);
            setConfirmModal((prev: any) => ({ ...prev, isOpen: false }));
        }
    };

    const waitTime = parseInt(getTimeElapsed(order.createdAt));
    const isDelayed = waitTime > 30;

    const limit = dispatchSettings?.maxActiveOrders || 3;
    const isLimitReached = (role === 'rider' || role === 'staff' || role === 'waiter') && currentRiderActiveCount >= limit;

    const isMyOrder = order.riderId === user?.uid;

    return (
        <div
            onClick={() => setIsDetailModalOpen(true)}
            className={`bg-surface border rounded-3xl overflow-hidden flex flex-col transition-all duration-500 hover:shadow-2xl hover:shadow-primary/5 cursor-pointer ${order.status === 'out_for_delivery' ? 'border-blue-500/40' : 'border-border-subtle'
                } ${isDelayed ? 'ring-1 ring-danger/30' : ''} ${isMyOrder ? 'ring-2 ring-primary/50 shadow-xl shadow-primary/10' : ''} ${isFocused ? 'ring-2 ring-primary scale-[1.02] shadow-2xl shadow-primary/20 z-10' : ''}`}
        >
            {/* Order Header */}
            <div className={`p-5 flex justify-between items-start ${order.status === 'out_for_delivery' ? 'bg-blue-500/5' : isMyOrder ? 'bg-primary/5' : 'bg-surface-lighter/50'
                }`}>
                <div className="flex flex-col">
                    <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">ID</span>
                        <span className="text-sm font-black text-text-main uppercase tracking-tighter">#{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
                        {isMyOrder && (
                            <span className="bg-primary text-black text-[8px] font-black px-2 py-0.5 rounded ml-1 animate-pulse tracking-tighter">YOUR ORDER</span>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        {order.deliveryMethod === 'kiosk' ? (
                            <div className="bg-orange-500/20 text-orange-400 text-[9px] font-black uppercase px-2 py-0.5 rounded-full border border-orange-500/20">
                                Kiosk {order.tableNumber && `#${order.tableNumber}`}
                            </div>
                        ) : order.deliveryMethod === 'dine_in' || order.deliveryMethod === 'dine-in' ? (
                            <div className="bg-primary text-black text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                                Table {order.tableNumber}
                            </div>
                        ) : order.deliveryMethod === 'takeaway' || order.deliveryMethod === 'pickup' ? (
                            <div className="bg-purple-500/20 text-purple-400 text-[9px] font-black uppercase px-2 py-0.5 rounded-full border border-purple-500/20">
                                {order.deliveryMethod === 'pickup' || order.deliveryMethod === 'takeaway' ? 'Pickup' : 'Takeaway'}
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
                        <Clock className="size-4" />
                        {getTimeElapsed(order.createdAt)}
                    </div>
                    <span className="text-[8px] font-black uppercase tracking-widest opacity-60">Since Order</span>
                </div>
            </div>

            {/* Rider Info Area */}
            {order.riderName && (
                <div className="px-6 py-2 bg-blue-500/5 border-b border-blue-500/10 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Truck className="size-3 text-blue-500" />
                        <span className="text-[9px] font-black text-blue-500 uppercase tracking-widest">Rider: {order.riderName}</span>
                    </div>
                    {order.riderPaymentStatus === 'collected' ? (
                        <span className="text-[8px] font-black bg-orange-500 text-white px-2 py-0.5 rounded-full uppercase">Pending Deposit</span>
                    ) : order.riderPaymentStatus === 'settled' ? (
                        <span className="text-[8px] font-black bg-green-500 text-white px-2 py-0.5 rounded-full uppercase">Deposited</span>
                    ) : null}
                </div>
            )}

            {/* Customer Info */}
            <div className="px-6 py-4 bg-surface-lighter/30 border-y border-border-subtle">
                <div className="flex items-center gap-3 mb-2">
                    <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                        <User className="size-5" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-xs font-black text-text-main uppercase tracking-wide">
                            {order.contactInfo?.fullName || 'Guest Customer'}
                        </span>
                        <span className="text-[10px] text-text-muted font-bold">
                            {order.contactInfo?.phone || 'N/A'}
                        </span>
                    </div>
                </div>
                {(order.deliveryMethod === 'delivery') && (order.shippingAddress || order.contactInfo?.address) && (
                    <div className="flex items-start gap-3 mt-3 p-3 bg-surface border border-border-subtle rounded-xl">
                        <MapPin className="size-4 text-primary mt-0.5" />
                        <span className="text-[10px] text-text-muted font-medium leading-relaxed italic line-clamp-2">
                            {order.shippingAddress || order.contactInfo?.address}
                        </span>
                    </div>
                )}
            </div>

            {/* Summary */}
            <div className="p-6 flex-1">
                <div className="flex justify-between items-center mb-4">
                    <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Order Summary</span>
                    <span className="text-sm font-black text-primary">Rs. {order.total.toFixed(0)}</span>
                </div>
                <div className="space-y-3 max-h-[100px] overflow-y-auto no-scrollbar">
                    {order.items.map((item: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-3">
                            <div className="size-6 min-w-[24px] rounded bg-surface-lighter border border-border-subtle flex items-center justify-center font-black text-[10px] text-primary">
                                {item.quantity}x
                            </div>
                            <span className="text-xs font-bold text-text-main uppercase tracking-wide truncate">
                                {item.title}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Payment Status Bar */}
            {(() => {
                const userRole = (role || '').toLowerCase();
                const isAuthorizedForPayment = ['superadmin', 'admin', 'manager', 'general_manager', 'floor_captain', 'accountant', 'cashier'].includes(userRole);

                // IMPORTANT: If paid at order punch (Order Taker), we lock it for Dispatchers
                // We now check for the specific note 'Paid at Counter' that we add in OrderTaker.tsx
                const isPaidAtCounter = order.paymentStatus === 'paid' && order.timeline?.some((t: any) => t.action === 'payment_status_change' && t.value === 'paid' && t.note === 'Paid at Counter');

                if (isAuthorizedForPayment && !isPaidAtCounter) {
                    return (
                        <div className={`px-6 py-3 flex items-center justify-between border-t border-border-subtle ${order.paymentStatus === 'paid' ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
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
                                className="text-[9px] font-black uppercase tracking-tighter text-text-muted hover:text-text-main transition-colors cursor-pointer"
                            >
                                {order.paymentStatus === 'paid' ? 'Mark as Unpaid' : 'Mark as Paid'}
                            </button>
                        </div>
                    );
                }

                return (
                    <div className={`px-6 py-3 flex items-center gap-2 border-t border-border-subtle ${order.paymentStatus === 'paid' ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
                        <span className={`size-2 rounded-full ${order.paymentStatus === 'paid' ? 'bg-green-500 animate-pulse' : 'bg-red-500 animate-pulse'}`}></span>
                        <span className={`text-[10px] font-black uppercase tracking-widest ${order.paymentStatus === 'paid' ? 'text-green-500' : 'text-red-500'}`}>
                            {order.paymentStatus === 'paid' ? (isPaidAtCounter ? 'Paid at Counter' : 'Paid') : 'Unpaid'}
                        </span>
                    </div>
                );
            })()}

            {/* Actions */}
            <div className="p-5 bg-surface-lighter/50 border-t border-border-subtle">
                {order.status === 'ready' ? (
                    /* Dispatch/Assignment Logic for ALL types */
                    <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                        {dispatchSettings?.assignmentMode === 'admin' && role !== 'rider' ? (
                            <div className="space-y-2">
                                <div className="relative">
                                    <select
                                        ref={selectRef}
                                        value={selectedRider?.id || ''}
                                        onClick={(e) => e.stopPropagation()}
                                        onChange={(e) => {
                                            const rider = riders.find(r => r.id === e.target.value);
                                            setSelectedRider(rider);
                                        }}
                                        className="w-full bg-surface border border-border-subtle rounded-xl px-4 py-3 text-[10px] font-black uppercase appearance-none outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all text-text-main"
                                    >
                                        <option value="">Select Staff/Waiter</option>
                                        {riders.filter(r => {
                                            // 1. MUST have 'dispatch' permission
                                            const hasDispatchPermission = r.permissions?.includes('dispatch');
                                            if (!hasDispatchPermission) return false;

                                            // 2. CHECK Delivery Method Access
                                            if (!r.deliveryMethodAccess || r.deliveryMethodAccess.length === 0) return true;

                                            // Normalize delivery method to match access keys
                                            const method = order.deliveryMethod?.toLowerCase();
                                            let normalizedMethod = method;
                                            if (method === 'dine-in' || method === 'dine_in') normalizedMethod = 'dine_in';
                                            if (method === 'pickup' || method === 'takeaway') normalizedMethod = 'pickup';
                                            if (method === 'kiosk') normalizedMethod = 'pickup';

                                            return r.deliveryMethodAccess.includes(normalizedMethod);
                                        }).map(r => {
                                            const activeCount = ridersActiveCounts[r.id] || ridersActiveCounts[r.uid] || 0;
                                            const isMe = r.id === user?.email || r.uid === user?.uid;
                                            return (
                                                <option key={r.id || r.uid} value={r.id}>
                                                    {r.displayName || r.name || r.email} {isMe ? '(Me)' : ''} — {activeCount} Active
                                                </option>
                                            );
                                        })}
                                    </select>
                                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none" />
                                </div>
                                <button
                                    disabled={!selectedRider || isUpdating}
                                    onClick={async (e) => {
                                        e.stopPropagation();
                                        setIsUpdating(true);
                                        try {
                                            await onUpdateStatus(order.id, 'out_for_delivery', selectedRider);
                                        } finally {
                                            setIsUpdating(false);
                                        }
                                    }}
                                    className="w-full py-4 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white font-black uppercase text-[10px] tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 cursor-pointer"
                                >
                                    {isUpdating ? (
                                        <div className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                    ) : (
                                        <UserCheck className="size-4" />
                                    )}
                                    {isUpdating ? 'Assigning...' : 'Assign to Staff'}
                                </button>
                            </div>
                        ) : (
                            <button
                                disabled={isLimitReached}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleActionClick('out_for_delivery', 'Claim Order?', 'Ready to start serving this order?');
                                }}
                                className={`w-full py-4 font-black uppercase text-[10px] tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer ${isLimitReached ? 'bg-gray-700 text-gray-500' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/20'}`}
                            >
                                <Truck className="size-4" />
                                {isLimitReached ? 'Limit Reached' : isMyOrder ? 'Start Fulfillment' : 'Claim to Serve'}
                            </button>
                        )}
                    </div>
                ) : (
                    /* Active Service Logic */
                    <div className="grid grid-cols-2 gap-3" onClick={(e) => e.stopPropagation()}>
                        {['superadmin', 'admin', 'manager', 'general_manager', 'floor_captain', 'accountant', 'cashier'].includes((role || '').toLowerCase()) && (
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onUpdateStatus(order.id, 'ready');
                                }}
                                className="py-4 bg-surface-lighter hover:bg-surface-light text-text-muted hover:text-text-main font-black uppercase text-[9px] tracking-widest rounded-xl transition-all cursor-pointer border border-border-subtle"
                            >
                                Re-queue
                            </button>
                        )}
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleActionClick('completed', 'Confirm Fulfillment?', 'Confirm that the order has been completed/served.');
                            }}
                            className={`py-4 bg-primary hover:bg-primary-light text-black font-black uppercase text-[9px] tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer ${(['superadmin', 'admin', 'manager', 'general_manager', 'floor_captain', 'accountant', 'cashier'].includes((role || '').toLowerCase())) ? '' : 'col-span-2'}`}
                        >
                            <CheckCircle2 className="size-4" />
                            {order.deliveryMethod === 'dine_in' || order.deliveryMethod === 'dine-in' ? 'Mark Served' : 'Mark Completed'}
                        </button>
                    </div>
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
                variant={(confirmModal.newStatus === 'completed' || confirmModal.newStatus === 'out_for_delivery') ? 'primary' : 'warning'}
            />

            {isDetailModalOpen && (
                <DispatchOrderDetailsModal
                    order={order}
                    onClose={() => setIsDetailModalOpen(false)}
                    onToggleItemServed={onToggleItemServed}
                />
            )}
        </div>
    );
};
