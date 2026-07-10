import React, { useState, memo } from 'react';
import { Clock, User, MapPin, Truck, CheckCircle2, ChevronDown, UserCheck, Navigation } from 'lucide-react';

import ConfirmationModal from '../ui/ConfirmationModal';
import { DispatchOrderDetailsModal } from './DispatchOrderDetailsModal';
import { useAuth } from '../../context/AuthContext';
import { PartnerBadge } from '../orders/PartnerBadge';
import { useConfig } from '../../context/ConfigContext';
import LocationPickerModal from './LocationPickerModal';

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
    uid?: string;
    paymentMethod?: 'cash' | 'card' | 'ledger';
    coordinates?: { lat: number; lng: number } | null;
}

interface DispatchOrderCardProps {
    order: DispatchOrder;
    onUpdateStatus: (orderId: string, newStatus: string, assignedRider?: any) => Promise<void>;
    onToggleItemServed?: (orderId: string, itemIdx: number) => Promise<void>;
    riders?: any[];
    ridersActiveCounts?: Record<string, number>;
    dispatchSettings?: any;
    currentRiderActiveCount?: number;
    isFocused?: boolean;
    onUpdateCustomerLocation?: (orderId: string, customerUid: string | undefined, customerPhone: string | undefined, coordinates: { lat: number; lng: number }) => Promise<void>;
}

export const DispatchOrderCard = memo(({
    order,
    onUpdateStatus,
    onToggleItemServed,
    riders = [],
    ridersActiveCounts = {},
    dispatchSettings,
    currentRiderActiveCount = 0,
    isFocused = false,
    onUpdateCustomerLocation
}: DispatchOrderCardProps) => {
    const { user, role } = useAuth();
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        type: 'status';
        newStatus?: string;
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
    const { features } = useConfig();
    const [isMapOpen, setIsMapOpen] = useState(false);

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
        const created = (timestamp && typeof timestamp === 'object' && timestamp.seconds) 
            ? new Date(timestamp.seconds * 1000) 
            : new Date(timestamp);
        const diff = Math.floor((now.getTime() - created.getTime()) / 60000);

        if (diff < 60) return `${diff}m`;
        const hours = Math.floor(diff / 60);
        if (hours < 24) return `${hours}h`;
        return `${Math.floor(hours / 24)}d`;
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

    const handleConfirm = async () => {
        setIsUpdating(true);
        try {
            if (confirmModal.type === 'status' && confirmModal.newStatus) {
                await onUpdateStatus(order.id, confirmModal.newStatus, selectedRider);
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

    // Sync selected rider from order data (Waiter-Pilot assignment)
    React.useEffect(() => {
        if (order.riderId && riders.length > 0) {
            const rider = riders.find(r =>
                (r.id?.toLowerCase() === order.riderId?.toLowerCase()) ||
                (r.uid?.toLowerCase() === order.riderId?.toLowerCase()) ||
                (r.email?.toLowerCase() === order.riderId?.toLowerCase())
            );
            if (rider) setSelectedRider(rider);
        }
    }, [order.riderId, riders]);

    return (
        <div
            onClick={(e) => {
                const target = e.target as HTMLElement;
                if (target.closest('button') || target.closest('a') || target.closest('select') || target.closest('input')) {
                    return;
                }
                setIsDetailModalOpen(true);
            }}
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
                        {!isMyOrder && order.riderId && order.status === 'ready' && (
                            <span className="bg-blue-500/10 text-blue-500 border border-blue-500/20 text-[8px] font-black px-2 py-0.5 rounded ml-1 tracking-tighter uppercase whitespace-nowrap">Claimed by {order.riderName?.split(' ')[0]}</span>
                        )}
                        {(order as any).deliveryPartnerName && (
                            <div className="ml-1">
                                <PartnerBadge partnerName={(order as any).deliveryPartnerName} />
                            </div>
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
                                Pickup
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
                        <span className="text-xs font-black text-text-main uppercase tracking-wide flex items-center gap-2">
                            {order.contactInfo?.fullName || 'Guest Customer'}
                            {(order as any).deliveryPartnerName && (
                                <PartnerBadge partnerName={(order as any).deliveryPartnerName} />
                            )}
                        </span>

                        {(() => {
                            const phone = order.contactInfo?.phone || (order.contactInfo as any)?.phoneNumber;
                            if (!phone || phone === '0000000000' || phone === 'N/A') return null;
                            return (
                                <span className="text-[10px] text-text-muted font-bold">
                                    {phone}
                                </span>
                            );
                        })()}
                    </div>
                </div>
                {(order.deliveryMethod === 'delivery') && (order.shippingAddress || order.contactInfo?.address) && (
                    <div 
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-start gap-3 mt-3 p-3 bg-surface border border-border-subtle rounded-xl"
                    >
                        <MapPin className="size-4 text-primary mt-0.5" />
                        <span className="text-[10px] text-text-muted font-medium leading-relaxed italic line-clamp-2 flex-1">
                            {order.shippingAddress || order.contactInfo?.address}
                        </span>
                        {order.coordinates ? (
                            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                                <button
                                    onClick={() => {
                                        window.open(`https://www.google.com/maps/dir/?api=1&destination=${order.coordinates!.lat},${order.coordinates!.lng}`, '_blank');
                                    }}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-500 border border-blue-500/20 rounded-lg transition-all text-[9px] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer"
                                    title="Open in Google Maps"
                                >
                                    <Navigation className="size-3" />
                                    Directions
                                </button>
                                {features.riderLocationPinning && (
                                    <button
                                        onClick={() => setIsMapOpen(true)}
                                        className="p-1.5 bg-surface-lighter hover:bg-surface-light border border-border-subtle text-text-muted hover:text-text-main rounded-lg transition-all cursor-pointer flex items-center justify-center"
                                        title="Re-pin GPS Location"
                                    >
                                        <MapPin className="size-3 text-primary" />
                                    </button>
                                )}
                            </div>
                        ) : (
                            features.riderLocationPinning && (
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setIsMapOpen(true);
                                    }}
                                    className="flex items-center gap-1 px-3 py-1.5 bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-500 border border-yellow-500/20 rounded-lg transition-all text-[9px] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer shrink-0"
                                    title="Pin GPS Location"
                                >
                                    <MapPin className="size-3" />
                                    Pin GPS
                                </button>
                            )
                        )}
                    </div>
                )}
                {(order.deliveryMethod === 'delivery') && order.coordinates && !(order.shippingAddress || order.contactInfo?.address) && (
                    <div 
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-3 mt-3 p-3 bg-blue-500/5 border border-blue-500/20 rounded-xl"
                    >
                        <Navigation className="size-4 text-blue-500" />
                        <span className="text-[10px] text-blue-500 font-bold uppercase tracking-wider flex-1">GPS Location Available</span>
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                                onClick={() => {
                                    window.open(`https://www.google.com/maps/dir/?api=1&destination=${order.coordinates!.lat},${order.coordinates!.lng}`, '_blank');
                                }}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-all text-[9px] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer"
                            >
                                <Navigation className="size-3" />
                                Get Directions
                            </button>
                            {features.riderLocationPinning && (
                                <button
                                    onClick={() => setIsMapOpen(true)}
                                    className="p-1.5 bg-surface-lighter hover:bg-surface-light border border-border-subtle text-text-muted hover:text-text-main rounded-lg transition-all cursor-pointer flex items-center justify-center"
                                    title="Re-pin GPS Location"
                                >
                                    <MapPin className="size-3 text-primary" />
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Summary */}
            <div className="p-6 flex-1">
                <div className="flex justify-between items-center mb-4">
                    <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Order Summary</span>
                    <span className="text-sm font-black text-primary">{order.total.toFixed(0)}</span>
                </div>
                <div className="space-y-3 max-h-[100px] overflow-y-auto no-scrollbar">
                    {order.items.map((item: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-3">
                            <div className="size-6 min-w-[24px] rounded bg-surface-lighter border border-border-subtle flex items-center justify-center font-black text-[10px] text-primary">
                                {item.quantity}x
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs font-bold text-text-main uppercase tracking-wide truncate">
                                    {item.title}
                                </span>
                                {(item.selectedVariant || item.selectedFlavor) && (
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest mt-0.5">
                                        {item.selectedVariant?.label} {item.selectedFlavor ? `[${item.selectedFlavor.label}]` : ''}
                                    </span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {order.paymentMethod === 'ledger' && (
                <div className="px-6 py-3 flex items-center justify-between border-t border-border-subtle bg-purple-500/10">
                    <div className="flex items-center gap-2">
                        <span className="size-2 rounded-full bg-purple-500 animate-pulse"></span>
                        <span className="text-[10px] font-black uppercase tracking-widest text-purple-600">
                            Current Order on Khata
                        </span>
                    </div>
                </div>
            )}

            {/* Actions */}
            <div className="p-5 bg-surface-lighter/50 border-t border-border-subtle">
                {order.status === 'ready' ? (
                    /* Dispatch/Assignment Logic for ALL types */
                    <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                        {dispatchSettings?.assignmentMode === 'admin' && role !== 'rider' ? (
                            <div className="space-y-2">
                                {order.riderId && (
                                    <div className="flex items-center gap-2 p-2 bg-blue-500/5 rounded-xl mb-1 border border-blue-500/10">
                                        <UserCheck className="size-3 text-blue-500" />
                                        <span className="text-[9px] font-black uppercase text-blue-500 tracking-tighter">Assigned: {order.riderName}</span>
                                    </div>
                                )}
                                <div className="relative">
                                    <select
                                        ref={selectRef}
                                        value={selectedRider?.id || order.riderId || ''}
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
                                    disabled={(!selectedRider && !order.riderId) || isUpdating}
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
                                    {isUpdating ? 'Assigning...' : (selectedRider && (selectedRider.id === order.riderId || selectedRider.uid === order.riderId)) ? 'Confirm Dispatch' : 'Assign to Staff'}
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
                    onUpdateCustomerLocation={onUpdateCustomerLocation}
                />
            )}

            {isMapOpen && (
                <LocationPickerModal
                    isOpen={isMapOpen}
                    onClose={() => setIsMapOpen(false)}
                    initialCoords={order.coordinates}
                    onConfirm={async (coords) => {
                        if (onUpdateCustomerLocation) {
                            const phone = order.contactInfo?.phone || (order.contactInfo as any)?.phoneNumber;
                            await onUpdateCustomerLocation(order.id, order.uid, phone, coords);
                        }
                    }}
                />
            )}
        </div>
    );
}, (prev, next) => {
    // Basic structural equality check for the order object itself
    // If the reference changed, we re-render (Zustand/Firebase updates usually provide new objects)
    if (prev.order !== next.order) {
        // Double check if it's actually different or just a new reference of the same deep content
        // (Though usually new reference means update in this codebase)
        if (prev.order.id !== next.order.id) return false;
        if (prev.order.status !== next.order.status) return false;
        if (prev.order.riderId !== next.order.riderId) return false;
        if (prev.order.paymentStatus !== next.order.paymentStatus) return false;
        if (prev.order.riderPaymentStatus !== next.order.riderPaymentStatus) return false;
        
        // Check if coordinates changed
        if (JSON.stringify(prev.order.coordinates) !== JSON.stringify(next.order.coordinates)) return false;

        // CRITICAL FIX: Check if items changed (e.g. servedQuantity, isServed)
        if (JSON.stringify(prev.order.items) !== JSON.stringify(next.order.items)) return false;
        
        // Check if anything else in the object changed (timestamp, etc)
        // If we reach here, the objects might be different references but same data
        // For safety in Dispatch, we return false if the order reference is different and we aren't 100% sure it's the same
        return false;
    }
    
    // Check other props
    return prev.isFocused === next.isFocused &&
        prev.riders === next.riders &&
        prev.ridersActiveCounts === next.ridersActiveCounts &&
        prev.dispatchSettings === next.dispatchSettings &&
        prev.currentRiderActiveCount === next.currentRiderActiveCount;
});
