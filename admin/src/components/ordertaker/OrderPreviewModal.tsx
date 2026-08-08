import { type FC, useState } from 'react';
import { X, ShoppingBag, CreditCard, DollarSign } from 'lucide-react';
import { db } from '../../firebase';
import { doc, updateDoc, serverTimestamp, arrayUnion, increment } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';

interface OrderPreviewModalProps {
    order: any;
    onClose: () => void;
}

const OrderPreviewModal: FC<OrderPreviewModalProps> = ({ order, onClose }) => {
    const { user, name } = useAuth();
    const [isUpdating, setIsUpdating] = useState(false);

    const handleMarkAsPaid = async () => {
        if (!order || order.paymentStatus === 'paid' || isUpdating) return;

        setIsUpdating(true);
        try {
            const orderRef = doc(db, 'orders', order.id);
            const staffInfo = {
                uid: user?.uid || 'unknown',
                name: name || user?.displayName || user?.email?.split('@')[0] || 'Staff'
            };

            // 1. Update Order
            await updateDoc(orderRef, {
                paymentStatus: 'paid',
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    action: 'payment_status_change',
                    value: 'paid',
                    at: new Date().toISOString(),
                    user: staffInfo,
                    note: 'Marked as paid from Active Orders Preview'
                })
            });

            // 2. Add to Current User's Wallet
            if (user?.email) {
                const adminRef = doc(db, 'admins', user.email.toLowerCase());
                await updateDoc(adminRef, {
                    walletBalance: increment(order.total || 0)
                });
            }

            onClose();
        } catch (err) {
            console.error("Error marking as paid:", err);
            setIsUpdating(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-dark/90 backdrop-blur-md animate-in fade-in duration-300"
            onClick={onClose}
        >
            <div
                className="bg-surface border border-border-subtle w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface-light/50">
                    <div className="flex items-center gap-3">
                        <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                            <ShoppingBag className="size-6" />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tighter leading-none">
                                Order #{order.orderNumber || order.id.slice(-4)}
                            </h2>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-1 opacity-60">
                                {order.contactInfo?.fullName || 'Walk-in Customer'}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-lighter flex items-center justify-center text-text-muted transition-colors cursor-pointer border border-border-subtle">
                        <X className="size-5" />
                    </button>
                </div>

                {/* Items List */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4 no-scrollbar">
                    <h3 className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mb-2">Order Summary</h3>
                    {order.items?.map((item: any, idx: number) => (
                        <div key={idx} className="flex items-center justify-between p-4 bg-surface-light/30 rounded-2xl border border-border-subtle/50 group hover:border-primary/30 transition-all">
                            <div className="flex items-center gap-4">
                                <div className="size-10 rounded-xl bg-dark/40 flex items-center justify-center text-text-main font-black text-xs border border-border-subtle">
                                    {item.quantity}x
                                </div>
                                <div>
                                    <p className="text-xs font-black uppercase text-text-main tracking-tight group-hover:text-primary transition-colors">{item.title}</p>
                                    <div className="flex items-center gap-2">
                                        <p className="text-[10px] text-text-muted font-bold tracking-widest">Rate: {item.price}</p>
                                        {item.selectedVariant && (
                                            <span className="text-[9px] text-text-muted font-black uppercase bg-surface-lighter px-1.5 py-0.5 rounded-md border border-border-subtle">- {item.selectedVariant.label}</span>
                                        )}
                                        {item.selectedFlavor && (
                                            <span className="text-[9px] text-text-muted font-black uppercase bg-surface-lighter px-1.5 py-0.5 rounded-md border border-border-subtle">/ {item.selectedFlavor.label}</span>
                                        )}
                                    </div>

                                    {/* Static Deal Items */}
                                    {item.category === 'deals' && item.items && item.items.length > 0 && (
                                        <div className="mt-2 space-y-1 pl-3 border-l-2 border-border-subtle/30">
                                            {item.items
                                                .filter((sub: any, idx: number) => {
                                                    if (sub.selectionType === 'category' || sub.isFlavorDynamic) return false;
                                                    return !item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                                                })
                                                .map((sub: any, sIdx: number) => (
                                                    <p key={sIdx} className="text-[9px] font-bold text-text-muted uppercase tracking-wider italic">
                                                        + {sub.productTitle} (x{sub.quantity})
                                                    </p>
                                                ))
                                            }
                                        </div>
                                    )}

                                    {/* Dynamic Deal Selections */}
                                    {item.selectedSelections && item.selectedSelections.length > 0 && (
                                        <div className="mt-2 space-y-1 pl-3 border-l-2 border-primary/20">
                                            {item.selectedSelections.map((sel: any, sIdx: number) => (
                                                <div key={sIdx} className="flex flex-wrap items-center gap-x-2">
                                                    <p className="text-[9px] font-black uppercase text-text-main/80 tracking-tight leading-none">
                                                        + {sel.productTitle} (x{sel.quantity})
                                                    </p>
                                                    {sel.selectedVariant && (
                                                        <span className="text-[8px] text-text-muted font-bold italic">- {sel.selectedVariant.label}</span>
                                                    )}
                                                    {sel.selectedFlavor && (
                                                        <span className="text-[8px] text-text-muted font-bold italic">/ {sel.selectedFlavor.label}</span>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* Bundled Sub-Items / Addons */}
                                    {item.subItems && item.subItems.length > 0 && (
                                        <div className="mt-2 space-y-1 pl-3 border-l-2 border-border-subtle/30">
                                            {item.subItems.map((si: any, sIdx: number) => (
                                                <p key={sIdx} className="text-[9px] font-bold text-text-muted uppercase tracking-wider italic">
                                                    + {si.title} {si.price > 0 && `(+${si.price})`}
                                                </p>
                                            ))}
                                        </div>
                                    )}

                                    {item.notes && (
                                        <p className="mt-1.5 text-[9px] font-black text-primary uppercase tracking-tighter leading-none italic">
                                            Note: {item.notes}
                                        </p>
                                    )}
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-sm font-black text-text-main leading-none">{(item.totalPrice || item.price * item.quantity).toFixed(0)}</p>
                            </div>
                        </div>
                    ))}

                    {/* Totals */}
                    <div className="mt-6 pt-6 border-t border-dashed border-border-subtle space-y-2">
                        <div className="flex justify-between items-center text-text-muted">
                            <span className="text-[10px] font-black uppercase tracking-widest">Total Price</span>
                            <span className="text-lg font-black text-primary tracking-tighter">{order.total?.toFixed(0)}</span>
                        </div>
                    </div>
                </div>

                {/* Footer / Actions */}
                <div className="p-6 bg-surface-light/50 border-t border-border-subtle">
                    <div className="flex items-center justify-between gap-4">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Payment Status</span>
                            <div className={`flex items-center gap-1.5 mt-1 ${order.paymentStatus === 'paid' ? 'text-emerald-500' : 'text-red-500'}`}>
                                <CreditCard size={14} />
                                <span className="text-xs font-black uppercase tracking-tight">{order.paymentStatus === 'paid' ? 'Completed & Paid' : 'Payment Pending'}</span>
                            </div>
                        </div>

                        {order.paymentStatus !== 'paid' && (
                            <button
                                onClick={handleMarkAsPaid}
                                disabled={isUpdating}
                                className="px-6 py-3.5 bg-emerald-500 text-white rounded-2xl font-black uppercase text-[10px] tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-emerald-500/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                <DollarSign size={14} />
                                {isUpdating ? 'Updating...' : 'Mark as Paid'}
                            </button>
                        )}
                        {order.paymentStatus === 'paid' && (
                            <div className="px-5 py-2.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 rounded-xl flex items-center gap-2">
                                <span className="text-[10px] font-black uppercase tracking-widest">Settled</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default OrderPreviewModal;
