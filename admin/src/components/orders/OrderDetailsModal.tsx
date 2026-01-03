import { useState } from 'react';
import { db } from '../../firebase';
import { doc, updateDoc, arrayUnion, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import OrderReceipts from './OrderReceipts';
import { useThermalPrint } from '../../hooks/useThermalPrint';
import { useConfig } from '../../context/ConfigContext';

interface OrderDetailsModalProps {
    order: any;
    onClose: () => void;
}

export default function OrderDetailsModal({ order: initialOrder, onClose }: OrderDetailsModalProps) {
    const { user } = useAuth();
    const { settings } = useConfig();
    const [order, setOrder] = useState(initialOrder);
    if (!order) return null;
    const { printOrder, activePrintType, isPrinting } = useThermalPrint();
    const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);

    const {
        id,
        contactInfo,
        items,
        deliveryMethod,
        shippingAddress,
        kitchenInstructions,
        deliveryInstructions,
        instructions, // Legacy field
        status,
        subtotal,
        discount,
        appliedCoupon,
        deliveryFee,
        tax,
        total,
        createdAt,
        timeline,
        paymentStatus,
        packagingCharges
    } = order;

    const orderDate = createdAt?.seconds ? new Date(createdAt.seconds * 1000) : new Date();

    const handlePrint = (type: 'customer' | 'kot' | 'all') => {
        printOrder(order, type);
    };

    const handleTogglePayment = async () => {
        if (isUpdatingPayment) return;

        const newStatus = paymentStatus === 'paid' ? 'unpaid' : 'paid';
        const prevStatus = paymentStatus;

        // 1. Optimistic Update (Immediate Feedback)
        setOrder((prev: any) => ({ ...prev, paymentStatus: newStatus }));
        setIsUpdatingPayment(true);

        try {
            const orderRef = doc(db, 'orders', id);
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: user?.displayName || user?.email?.split('@')[0] || 'Staff',
                at: new Date()
            };

            const timelineEntry = {
                action: 'payment_status_change',
                value: newStatus,
                at: new Date(),
                user: { uid: staffInfo.uid, name: staffInfo.name }
            };

            await updateDoc(orderRef, {
                paymentStatus: newStatus,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion(timelineEntry)
            });

            // 2. Sync history locally as well
            setOrder((prev: any) => ({
                ...prev,
                timeline: [...(prev.timeline || []), timelineEntry]
            }));
        } catch (error) {
            // 3. Revert on failure
            setOrder((prev: any) => ({ ...prev, paymentStatus: prevStatus }));
            console.error("Error updating payment status:", error);
            alert("Failed to sync payment. Check your connection.");
        } finally {
            setIsUpdatingPayment(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm no-print" onClick={onClose}></div>

            {/* Print Friendly Component */}
            <OrderReceipts order={order} settings={settings} printType={activePrintType} />

            <div className="relative bg-[#1a1a1a] border border-white/10 w-full max-w-2xl rounded-2xl md:rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 no-print flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="p-5 md:p-6 border-b border-white/5 flex justify-between items-center bg-surface shrink-0">
                    <div>
                        <h2 className="text-lg md:text-xl font-black text-white flex items-center gap-2 uppercase tracking-tighter">
                            Order #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : id.slice(-6).toUpperCase()}
                            <span className={`text-[9px] px-2 py-0.5 rounded-lg border border-white/10 text-gray-400 uppercase font-black tracking-widest bg-black/20`}>
                                {status}
                            </span>
                        </h2>
                        <p className="text-gray-500 text-[10px] md:text-xs mt-1 font-medium">{new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(orderDate)}</p>
                    </div>
                    <button onClick={onClose} className="size-10 flex items-center justify-center hover:bg-white/5 rounded-full text-gray-500 transition-colors cursor-pointer">
                        <span className="material-symbols-outlined text-xl">close</span>
                    </button>
                </div>

                <div className="p-5 md:p-8 overflow-y-auto no-scrollbar">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
                        {/* Left Column: Customer & Shipping */}
                        <div className="space-y-6">
                            <section>
                                <h3 className="text-[10px] font-black text-primary uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <span className="size-1 bg-primary rounded-full"></span>
                                    Customer Details
                                </h3>
                                <div className="bg-white/[0.03] rounded-2xl p-4 border border-white/5 space-y-3">
                                    <div className="flex items-center gap-3">
                                        <span className="material-symbols-outlined text-gray-600 text-sm">person</span>
                                        <span className="text-xs md:text-sm text-white font-black uppercase tracking-tight">{contactInfo?.fullName || 'Guest Customer'}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="material-symbols-outlined text-gray-600 text-sm">call</span>
                                        <span className="text-xs md:text-sm text-gray-400 font-bold tracking-widest">{contactInfo?.phoneNumber || 'N/A'}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="material-symbols-outlined text-gray-600 text-sm">chat</span>
                                        <span className="text-xs md:text-sm text-gray-400 font-bold tracking-widest">{contactInfo?.whatsappNumber || 'N/A'}</span>
                                    </div>
                                </div>
                            </section>

                            <section>
                                <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <span className="size-1 bg-gray-600 rounded-full"></span>
                                    Fulfillment info
                                </h3>
                                <div className="bg-white/[0.03] rounded-2xl p-4 border border-white/5 space-y-3">
                                    <div className="flex items-center gap-3">
                                        <span className="material-symbols-outlined text-gray-600 text-sm">
                                            {deliveryMethod === 'delivery' ? 'two_wheeler' :
                                                deliveryMethod === 'dine_in' ? 'restaurant' :
                                                    'shopping_bag'}
                                        </span>
                                        <span className="text-xs md:text-sm text-white font-black uppercase tracking-widest">
                                            {deliveryMethod === 'dine_in' ? 'Dine In' : deliveryMethod}
                                        </span>
                                    </div>
                                    {deliveryMethod === 'delivery' && (
                                        <div className="flex items-start gap-3">
                                            <span className="material-symbols-outlined text-gray-600 text-sm mt-0.5">location_on</span>
                                            <span className="text-xs md:text-sm text-gray-400 font-medium leading-relaxed uppercase tracking-tight">{shippingAddress}</span>
                                        </div>
                                    )}
                                    {deliveryMethod === 'dine_in' && order.tableNumber && (
                                        <div className="flex items-start gap-3">
                                            <span className="material-symbols-outlined text-primary text-sm mt-0.5">table_restaurant</span>
                                            <span className="text-xs md:text-sm text-primary font-black tracking-widest uppercase italic">Table: {order.tableNumber}</span>
                                        </div>
                                    )}
                                    {deliveryInstructions && (
                                        <div className="mt-3 pt-3 border-t border-white/5">
                                            <p className="text-[8px] text-gray-600 uppercase font-black tracking-widest mb-1">Logistics Note:</p>
                                            <p className="text-xs text-blue-300/40 italic">"{deliveryInstructions}"</p>
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* Coupon Details Section */}
                            {appliedCoupon && (
                                <section>
                                    <h3 className="text-[10px] font-black text-green-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                                        <span className="size-1 bg-green-500 rounded-full"></span>
                                        Promo Protocol
                                    </h3>
                                    <div className="bg-green-500/5 rounded-2xl p-4 border border-green-500/10 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <span className="material-symbols-outlined text-green-500 text-sm">confirmation_number</span>
                                                <span className="text-xs md:text-sm text-white font-black uppercase tracking-widest">{appliedCoupon.code}</span>
                                            </div>
                                            {discount > 0 && <span className="text-xs md:text-sm text-green-500 font-black">-Rs. {discount.toFixed(0)}</span>}
                                        </div>
                                        {appliedCoupon.freeItems && appliedCoupon.freeItems.length > 0 && (
                                            <div className="pt-2 border-t border-white/5 space-y-2">
                                                <p className="text-[8px] text-gray-600 uppercase font-black tracking-widest">Complimentary Assets:</p>
                                                {appliedCoupon.freeItems.map((gift: any, gIdx: number) => (
                                                    <div key={gIdx} className="flex items-center gap-3 bg-white/5 p-2 rounded-xl border border-white/5">
                                                        <div className="size-8 rounded-lg border border-white/10 overflow-hidden bg-black/40">
                                                            <img src={gift.imageUrl} alt={gift.title} className="w-full h-full object-cover grayscale" />
                                                        </div>
                                                        <span className="text-[10px] text-white font-black uppercase tracking-tight">{gift.title}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </section>
                            )}

                            {/* Kitchen Instructions Section */}
                            {(kitchenInstructions || instructions) && (
                                <section>
                                    <h3 className="text-[10px] font-black text-orange-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                                        <span className="size-1 bg-orange-500 rounded-full"></span>
                                        Kitchen Directives
                                    </h3>
                                    <div className="bg-orange-500/5 rounded-2xl p-4 border border-orange-500/10">
                                        <div className="flex items-start gap-3">
                                            <span className="material-symbols-outlined text-orange-400 text-sm mt-0.5">restaurant</span>
                                            <p className="text-xs text-amber-200/40 italic leading-relaxed uppercase tracking-tight font-medium">"{kitchenInstructions || instructions}"</p>
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* Operations Audit */}
                            {timeline && timeline.length > 0 && (
                                <section>
                                    <h3 className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                                        <span className="size-1 bg-blue-500 rounded-full"></span>
                                        Operations Audit
                                    </h3>
                                    <div className="bg-white/[0.02] rounded-2xl border border-white/5 overflow-hidden">
                                        {timeline.map((entry: any, tIdx: number) => {
                                            const entryDate = entry.at?.seconds ? new Date(entry.at.seconds * 1000) : new Date(entry.at);
                                            const isFinal = tIdx === timeline.length - 1;
                                            return (
                                                <div key={tIdx} className={`p-4 flex items-start gap-4 ${!isFinal ? 'border-b border-white/[0.03]' : ''}`}>
                                                    <div className="flex flex-col items-center mt-1">
                                                        <div className={`size-6 rounded-lg border border-white/10 flex items-center justify-center bg-black/40 text-blue-400 shadow-sm shadow-blue-500/10`}>
                                                            <span className="material-symbols-outlined text-sm">
                                                                {entry.status === 'cooking' ? 'cooking' :
                                                                    entry.status === 'ready' ? 'check_circle' :
                                                                        entry.status === 'out_for_delivery' ? 'local_shipping' :
                                                                            entry.status === 'completed' ? 'done_all' :
                                                                                entry.status === 'cancelled' ? 'cancel' :
                                                                                    entry.status === 'pending' ? 'schedule' : 'history'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <p className="text-[10px] text-white font-black uppercase tracking-tight">
                                                                {entry.status || entry.action?.replace('_', ' ')}
                                                            </p>
                                                            <span className="text-[9px] text-gray-600 font-bold uppercase tracking-widest">
                                                                {new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).format(entryDate)}
                                                            </span>
                                                        </div>
                                                        <p className="text-[10px] text-gray-500 font-medium">
                                                            Staff: <span className="text-gray-400 font-black uppercase tracking-tighter">{entry.user?.name || 'System'}</span>
                                                            {entry.note && <span className="text-blue-400/60 italic ml-2 text-[9px]">({entry.note})</span>}
                                                        </p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>
                            )}
                        </div>

                        {/* Right Column: Order Items & Summary */}
                        <div className="space-y-6">
                            <section>
                                <h3 className="text-[10px] font-black text-primary uppercase tracking-widest mb-3 flex items-center gap-2">
                                    <span className="size-1 bg-primary rounded-full"></span>
                                    Assembly Manifest
                                </h3>
                                <div className="space-y-3">
                                    {items.map((item: any, idx: number) => (
                                        <div key={idx} className="bg-white/5 p-4 rounded-xl border border-white/5 space-y-3">
                                            <div className="flex justify-between items-center">
                                                <div className="flex items-center gap-3">
                                                    <div className={`size-8 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${item.isGift ? 'bg-primary text-black' : 'bg-black text-primary border border-primary/20'}`}>
                                                        {item.isGift ? (
                                                            <span className="material-symbols-outlined text-base">card_giftcard</span>
                                                        ) : item.quantity}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-xs md:text-sm text-white font-black uppercase tracking-tight truncate">{item.title}</span>
                                                            {item.isGift && (
                                                                <span className="text-[7px] font-black bg-primary text-black px-1.5 py-0.5 rounded uppercase tracking-widest">Free</span>
                                                            )}
                                                        </div>
                                                        {item.selectedVariant && (
                                                            <span className="block text-[8px] font-black text-primary/70 uppercase tracking-widest mt-0.5">
                                                                Type: {item.selectedVariant.label}
                                                            </span>
                                                        )}
                                                        {item.category === 'deals' && (
                                                            <span className="block text-[7px] font-black text-primary uppercase tracking-widest mt-0.5 opacity-60">Package Bundle</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <span className={`text-xs font-black tracking-widest ${item.isGift ? 'text-green-500' : 'text-gray-500'}`}>
                                                    {item.isGift ? '0' : (item.price * item.quantity).toFixed(0)}
                                                </span>
                                            </div>

                                            {/* Deal Contents Breakdown */}
                                            {item.category === 'deals' && item.items && (
                                                <div className="pl-11 space-y-2 pt-2 border-t border-white/5">
                                                    {item.items.map((subItem: any, sIdx: number) => (
                                                        <div key={sIdx} className="flex items-center justify-between text-[9px] font-black uppercase tracking-widest text-gray-600">
                                                            <span className="flex items-center gap-2">
                                                                <span className="size-1 rounded-full bg-white/10"></span>
                                                                {subItem.productTitle}
                                                                {subItem.isFree && <span className="text-[7px] text-green-500 px-1 rounded uppercase">Free</span>}
                                                            </span>
                                                            <span>x{subItem.quantity}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </section>

                            <section className="bg-primary/5 rounded-2xl p-5 border border-primary/10">
                                <div className="space-y-3 mb-5">
                                    <div className="flex justify-between text-[10px] text-gray-500 uppercase font-black tracking-widest">
                                        <span>Subtotal Yield</span>
                                        <span>{subtotal?.toFixed(0)}</span>
                                    </div>
                                    {appliedCoupon && (
                                        <div className="flex justify-between text-[10px] text-green-500 uppercase font-black tracking-widest">
                                            <span>Promo Yield Adjustment</span>
                                            <span>{(discount && discount > 0) ? `-${discount.toFixed(0)}` : '0'}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between text-[10px] text-gray-500 uppercase font-black tracking-widest">
                                        <span>Logistics Fee</span>
                                        <span>{deliveryFee?.toFixed(0)}</span>
                                    </div>
                                    <div className="flex justify-between text-[10px] text-gray-500 uppercase font-black tracking-widest">
                                        <span>Taxation</span>
                                        <span>{tax?.toFixed(0)}</span>
                                    </div>
                                    {packagingCharges > 0 && (
                                        <div className="flex justify-between text-[10px] text-gray-500 uppercase font-black tracking-widest">
                                            <span>Packaging Allocation</span>
                                            <span>{packagingCharges?.toFixed(0)}</span>
                                        </div>
                                    )}
                                </div>
                                <div className="flex justify-between items-center pt-4 border-t border-primary/20">
                                    <span className="text-primary font-black uppercase tracking-widest text-xs">Total Valuation</span>
                                    <span className="text-2xl font-black text-white">Rs. {total?.toFixed(0)}</span>
                                </div>
                            </section>
                        </div>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="p-4 md:p-6 bg-surface border-t border-white/5 flex flex-wrap items-center justify-between gap-4 shrink-0">
                    {/* Payment Toggle in Footer */}
                    <div className="flex items-center gap-4 bg-white/5 px-4 py-2.5 rounded-xl border border-white/5 relative overflow-hidden">
                        {isUpdatingPayment && (
                            <div className="absolute inset-0 bg-primary/10 backdrop-blur-[1px] flex items-center justify-center">
                                <div className="size-3 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                            </div>
                        )}
                        <div className="flex flex-col">
                            <span className="text-[7px] text-gray-500 font-black uppercase tracking-widest leading-none mb-1">Payment</span>
                            <span className={`text-[9px] font-black uppercase tracking-widest leading-none ${paymentStatus === 'paid' ? 'text-green-500' : 'text-orange-500'}`}>
                                {paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                            </span>
                        </div>
                        <label className={`relative inline-flex items-center cursor-pointer group ${isUpdatingPayment ? 'opacity-50 pointer-events-none' : ''}`}>
                            <input
                                type="checkbox"
                                checked={paymentStatus === 'paid'}
                                onChange={handleTogglePayment}
                                className="sr-only peer"
                                disabled={isUpdatingPayment}
                            />
                            <div className="w-9 h-5 bg-white/5 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-gray-600 after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-green-500 peer-checked:after:bg-white border border-white/10"></div>
                        </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 ml-auto">
                        <button
                            disabled={isPrinting}
                            onClick={() => handlePrint('customer')}
                            className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-3 bg-white/5 border border-white/10 text-white rounded-xl font-black uppercase tracking-widest hover:bg-white/10 transition-all text-[10px] cursor-pointer ${isPrinting ? 'opacity-50' : ''}`}
                        >
                            <span className="material-symbols-outlined text-base">receipt</span>
                            Bistro SLIP
                        </button>
                        <button
                            disabled={isPrinting}
                            onClick={() => handlePrint('kot')}
                            className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-3 bg-orange-500 text-white rounded-xl font-black uppercase tracking-widest hover:bg-orange-600 transition-all text-[10px] cursor-pointer shadow-xl ${isPrinting ? 'opacity-50' : ''}`}
                        >
                            <span className="material-symbols-outlined text-base">restaurant</span>
                            K.O.T
                        </button>
                        <button onClick={onClose} className="hidden md:block px-6 py-3 bg-white/5 border border-white/10 rounded-xl text-gray-500 font-black uppercase tracking-widest text-[10px] hover:bg-white/10 transition-all cursor-pointer">
                            Dismiss
                        </button>
                    </div>
                </div>
            </div>
        </div >
    );
}
