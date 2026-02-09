import { type FC, useState } from 'react';
import {
    X,
    Utensils,
    Clock,
    User,
    ArrowRight,
    CheckCircle2,
    Bell,
    ChefHat,
    Loader2,
    BellOff,
    MessageSquare,
    MessageSquareOff
} from 'lucide-react';
import { db } from '../../firebase';
import { doc, updateDoc, arrayUnion, serverTimestamp } from 'firebase/firestore';

interface ServeQueueModalProps {
    orders: any[];
    onClose: () => void;
    currentUser: any;
    config?: any;
    onUpdateConfig?: (config: any) => void;
}

const ServeQueueModal: FC<ServeQueueModalProps> = ({ orders, onClose, currentUser, config, onUpdateConfig }) => {
    const [servingId, setServingId] = useState<string | null>(null);
    const [loadingItems, setLoadingItems] = useState<Record<string, boolean>>({});

    // Filter orders: status is assigned to current user and NOT finished/cancelled
    const assignedOrders = orders.filter(o =>
        o.status !== 'completed' &&
        o.status !== 'cancelled' &&
        (o.riderId === currentUser?.uid || o.riderId === currentUser?.email)
    );

    // Header badge and counter strictly count 'ready' and 'out_for_delivery' orders
    const readyOrdersLength = assignedOrders.filter(o => o.status === 'ready' || o.status === 'out_for_delivery').length;

    const handleToggleItemServed = async (order: any, itemIdx: number) => {
        const itemId = `${order.id}-${itemIdx}`;
        if (loadingItems[itemId]) return;

        setLoadingItems(prev => ({ ...prev, [itemId]: true }));

        try {
            const orderRef = doc(db, 'orders', order.id);
            const newItems = [...order.items];
            const item = newItems[itemIdx];

            // Logic: Increment servedQuantity up to readyQuantity (tracked by kitchen) or total quantity
            const currentServed = item.servedQuantity || 0;
            const currentReady = item.readyQuantity || (item.isReady ? item.quantity : 0);

            let nextServed = currentServed + 1;
            if (nextServed > currentReady) {
                nextServed = 0; // Reset just like Dispatcher logic
            }

            const isNowServed = nextServed === item.quantity;

            newItems[itemIdx] = {
                ...item,
                isServed: isNowServed,
                servedQuantity: nextServed,
                servedAt: nextServed > 0 ? new Date().toISOString() : null,
                servedBy: nextServed > 0 ? {
                    uid: currentUser?.uid || 'unknown',
                    name: currentUser?.displayName || 'Staff'
                } : null
            };

            const allServed = newItems.every((i: any) => i.isServed);

            const updateData: any = {
                items: newItems,
                updatedAt: serverTimestamp(),
                timeline: arrayUnion({
                    action: 'item_served_toggle',
                    at: new Date().toISOString(),
                    user: { uid: currentUser?.uid, name: currentUser?.displayName },
                    note: `Item ${itemIdx + 1} served quantity updated to ${nextServed}`
                })
            };

            if (allServed) {
                updateData.status = 'completed';
                updateData.completedAt = serverTimestamp();
            }

            await updateDoc(orderRef, updateData);

        } catch (err) {
            console.error("Item Serve Error:", err);
            alert("Action Failed");
        } finally {
            setLoadingItems(prev => ({ ...prev, [itemId]: false }));
        }
    };

    const handleServeAll = async (order: any) => {
        if (servingId) return;
        setServingId(order.id);

        try {
            const orderRef = doc(db, 'orders', order.id);

            // Mark all items as served
            const updatedItems = order.items.map((item: any) => ({
                ...item,
                isServed: true,
                servedQuantity: item.quantity,
                servedAt: new Date().toISOString()
            }));

            await updateDoc(orderRef, {
                status: 'completed',
                items: updatedItems,
                timeline: arrayUnion({
                    status: 'completed',
                    action: 'order_completed',
                    at: new Date().toISOString(),
                    note: `Full order served by ${currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Waiter'}`,
                    user: { uid: currentUser?.uid, name: currentUser?.displayName }
                }),
                updatedAt: serverTimestamp()
            });

        } catch (err) {
            console.error("Serve Error:", err);
            alert("Failed to mark order as served.");
        } finally {
            setServingId(null);
        }
    };

    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 lg:p-10 bg-dark/95 backdrop-blur-xl animate-in fade-in duration-300">
            <div className="w-full max-w-4xl bg-surface border border-border-subtle rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col h-[85vh] animate-in zoom-in-95 duration-300">
                {/* Header - Compact & Responsive */}
                <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-border-subtle bg-gradient-to-r from-primary/10 to-transparent flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <div className="size-8 sm:size-10 rounded-lg sm:rounded-xl bg-primary/20 flex items-center justify-center text-primary shadow-lg shadow-primary/10 shrink-0">
                            <Utensils className="size-4 sm:size-5" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-sm sm:text-lg font-black text-text-main uppercase tracking-tight leading-none truncate">Waiter Pilot</h2>
                            <p className="text-[8px] sm:text-[10px] text-text-muted font-bold uppercase tracking-widest mt-0.5 sm:mt-1 truncate">{readyOrdersLength} Orders Ready</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1 sm:gap-2 shrink-0 ml-2">
                        {onUpdateConfig && (
                            <div className="flex items-center gap-1 sm:gap-1.5 p-0.5 sm:p-1 bg-surface-light border border-border-subtle rounded-xl sm:rounded-2xl">
                                <button
                                    onClick={() => onUpdateConfig({ ...config, readyNotifications: !config.readyNotifications })}
                                    className={`size-8 sm:size-10 rounded-lg sm:rounded-xl border flex items-center justify-center transition-all cursor-pointer ${config?.readyNotifications ? 'bg-primary text-black border-primary shadow-lg shadow-primary/20' : 'bg-surface border-border-subtle text-text-muted opacity-40 hover:opacity-100 hover:border-primary/20'}`}
                                    title={config?.readyNotifications ? "Mute Ready Beep" : "Enable Ready Beep"}
                                >
                                    {config?.readyNotifications ? <Bell className="size-4 sm:size-[18px] animate-bounce" /> : <BellOff className="size-4 sm:size-[18px]" />}
                                </button>
                                <button
                                    onClick={() => onUpdateConfig({ ...config, showReadyToasts: !config.showReadyToasts })}
                                    className={`size-8 sm:size-10 rounded-lg sm:rounded-xl border flex items-center justify-center transition-all cursor-pointer ${config?.showReadyToasts ? 'bg-primary text-black border-primary shadow-lg shadow-primary/20' : 'bg-surface border-border-subtle text-text-muted opacity-40 hover:opacity-100 hover:border-primary/20'}`}
                                    title={config?.showReadyToasts ? "Hide Ready Toasts" : "Show Ready Toasts"}
                                >
                                    {config?.showReadyToasts ? <MessageSquare className="size-4 sm:size-[18px]" /> : <MessageSquareOff className="size-4 sm:size-[18px]" />}
                                </button>
                            </div>
                        )}
                        <button
                            onClick={onClose}
                            className="size-8 sm:size-10 rounded-lg sm:rounded-xl bg-surface-light border border-border-subtle flex items-center justify-center text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-all cursor-pointer group"
                        >
                            <X className="size-4 sm:size-5 group-hover:rotate-90 transition-transform" />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-4 lg:p-6 custom-scrollbar">
                    {assignedOrders.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center space-y-6 opacity-40">
                            <div className="size-24 rounded-full border-2 border-dashed border-text-muted flex items-center justify-center">
                                <Bell size={32} className="text-text-muted" />
                            </div>
                            <div>
                                <h3 className="text-lg font-black text-text-main uppercase tracking-widest mb-1">No Orders Assigned</h3>
                                <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest leading-relaxed">Orders assigned to you will appear here.</p>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {assignedOrders.map((order: any) => {
                                const isReady = order.status === 'ready' || order.status === 'out_for_delivery';

                                return (
                                    <div key={order.id} className={`bg-surface-light border rounded-[2rem] p-5 lg:p-6 transition-all group relative overflow-hidden shadow-xl ${isReady ? 'border-primary/40 hover:shadow-primary/5' : 'border-border-subtle opacity-90'}`}>
                                        {isReady && <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>}

                                        <div className="relative z-10 flex flex-col h-full">
                                            {/* Order Info - Prominent # */}
                                            <div className="flex justify-between items-start mb-6 gap-2">
                                                <div className="flex flex-col min-w-0">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-2xl font-black text-text-main tracking-tighter truncate md:overflow-visible">#{order.orderNumber}</span>
                                                        {order.tableNumber ? (
                                                            <span className="bg-primary/20 border border-primary/20 text-primary text-[10px] px-2.5 py-1 rounded-lg font-black uppercase tracking-widest shrink-0">
                                                                Table {order.tableNumber}
                                                            </span>
                                                        ) : (
                                                            <span className="bg-surface border border-border-subtle text-text-muted text-[9px] px-2 py-0.5 rounded-lg font-black uppercase tracking-widest shrink-0">
                                                                {order.deliveryMethod || order.orderType}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1.5 text-text-muted bg-dark/20 px-3 py-1.5 rounded-xl border border-border-subtle/50 shrink-0">
                                                    <Clock size={12} />
                                                    <span className="text-[10px] font-bold uppercase">{new Date(order.createdAt?.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2 mb-4 border-b border-border-subtle/30 pb-4">
                                                <User size={14} className="text-text-muted" />
                                                <span className="text-xs font-black text-text-main uppercase tracking-tight truncate">{order.contactInfo?.fullName || order.customerName || 'Walk-in Customer'}</span>
                                            </div>

                                            <div className="flex-1 space-y-3 mb-6">
                                                {order.items.map((item: any, idx: number) => {
                                                    const itemId = `${order.id}-${idx}`;
                                                    const isLoading = loadingItems[itemId];
                                                    const currentServed = item.servedQuantity || 0;
                                                    const isFullyServed = item.isServed;
                                                    const currentReady = item.isReady ? item.quantity : (item.readyQuantity || 0);

                                                    return (
                                                        <div
                                                            key={idx}
                                                            className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 ${isFullyServed ? 'bg-green-500/5 border-green-500/20' : 'bg-surface border-border-subtle/50'}`}
                                                        >
                                                            <div className="flex flex-col min-w-0">
                                                                <div className="flex items-center gap-2">
                                                                    <span className={`text-[11px] font-black uppercase truncate ${isFullyServed ? 'text-green-500 line-through' : 'text-text-main'}`}>
                                                                        {item.title}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-[9px] font-bold text-text-muted uppercase tracking-widest">
                                                                        {currentServed} / {item.quantity} Served
                                                                    </span>
                                                                    {(currentReady < item.quantity && currentReady > 0) && (
                                                                        <span className="text-[9px] font-bold text-amber-500 uppercase tracking-widest">
                                                                            ({currentReady} Ready)
                                                                        </span>
                                                                    )}
                                                                    {currentReady === 0 && !isFullyServed && order.status !== 'out_for_delivery' && (
                                                                        <span className="text-[9px] font-bold text-danger uppercase tracking-widest animate-pulse">
                                                                            Waiting...
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            <button
                                                                disabled={isLoading || (currentReady === 0 && !isFullyServed)}
                                                                onClick={() => handleToggleItemServed(order, idx)}
                                                                className={`size-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${isFullyServed
                                                                    ? 'bg-green-500 text-white shadow-lg shadow-green-500/20'
                                                                    : currentReady > currentServed
                                                                        ? 'bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-black'
                                                                        : 'bg-surface-lighter text-text-muted opacity-40 grayscale cursor-not-allowed'
                                                                    } ${isLoading ? 'animate-pulse' : ''}`}
                                                            >
                                                                {isLoading ? (
                                                                    <Loader2 size={16} className="animate-spin" />
                                                                ) : isFullyServed ? (
                                                                    <CheckCircle2 size={16} />
                                                                ) : (
                                                                    <ArrowRight size={16} />
                                                                )}
                                                            </button>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            <button
                                                onClick={() => handleServeAll(order)}
                                                disabled={!!servingId || !isReady}
                                                className={`w-full py-4 font-black uppercase text-xs tracking-[0.2em] rounded-2xl transition-all flex items-center justify-center gap-3 overflow-hidden ${isReady
                                                    ? 'bg-primary text-black hover:scale-[1.02] active:scale-95 shadow-xl shadow-primary/20 cursor-pointer'
                                                    : 'bg-surface-lighter text-text-muted border border-border-subtle cursor-not-allowed'}`}
                                            >
                                                {servingId === order.id ? (
                                                    <Loader2 className="animate-spin" size={18} />
                                                ) : isReady ? (
                                                    <>
                                                        <CheckCircle2 size={18} />
                                                        <span>Serve All Items</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Clock size={16} className="animate-pulse" />
                                                        <span>Waiting for Kitchen</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer Info */}
                <div className="p-4 bg-dark/40 border-t border-border-subtle flex items-center gap-3">
                    <div className="size-8 rounded-lg bg-surface-light border border-border-subtle flex items-center justify-center text-text-muted">
                        <ChefHat size={16} />
                    </div>
                    <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest leading-none">
                        Only orders assigned to you appear here. Mark as <span className="text-primary">"Served"</span> to complete.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default ServeQueueModal;
