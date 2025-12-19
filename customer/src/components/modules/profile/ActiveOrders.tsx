import { useState, useEffect } from 'react';
import { useAuthStore } from '../../../store/useAuthStore';
import { useOrderStore } from '../../../store/useOrderStore';

export default function ActiveOrders() {
    const { user } = useAuthStore();
    const {
        activeOrders: orders,
        fetchOrders,
        isLoading: loading,
        error,
        lastFetched
    } = useOrderStore();

    const [isRefreshing, setIsRefreshing] = useState(false);
    const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

    const toggleExpand = (orderId: string) => {
        setExpandedOrderId(prev => prev === orderId ? null : orderId);
    };

    useEffect(() => {
        if (user) {
            fetchOrders(user.uid);
        }
    }, [user, fetchOrders]);

    const handleRefresh = async () => {
        if (!user) return;
        setIsRefreshing(true);
        await fetchOrders(user.uid, true);
        setIsRefreshing(false);
    };

    const getStatusColor = (status: string) => {
        switch (status.toLowerCase()) {
            case 'pending': return 'bg-yellow-500/20 text-yellow-500 border-yellow-500/30';
            case 'confirmed': return 'bg-blue-500/20 text-blue-500 border-blue-500/30';
            case 'cooking': return 'bg-orange-500/20 text-orange-500 border-orange-500/30';
            case 'out_for_delivery': return 'bg-purple-500/20 text-purple-500 border-purple-500/30';
            case 'rejected': return 'bg-red-500/20 text-red-500 border-red-500/30';
            default: return 'bg-green-500/20 text-green-500 border-green-500/30';
        }
    };

    if (loading && orders.length === 0) {
        return (
            <div className="mb-10 animate-pulse">
                <div className="h-8 w-48 bg-white/5 rounded-lg mb-6"></div>
                <div className="space-y-4">
                    <div className="h-24 bg-surface border border-white/5 rounded-xl"></div>
                </div>
            </div>
        );
    }

    return (
        <div className="mb-10">
            <div className="flex justify-between items-end mb-6 border-b border-white/10 pb-4">
                <div>
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                        <span className="material-symbols-outlined text-primary">shopping_bag</span>
                        Active Orders
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                        <p className="text-sm text-gray-400">Track your currently active culinary journeys.</p>
                        {lastFetched && (
                            <span className="text-[10px] text-gray-600 uppercase tracking-widest font-bold">
                                • Updated {new Date(lastFetched).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        )}
                    </div>
                </div>
                <button
                    onClick={handleRefresh}
                    disabled={isRefreshing}
                    className="p-2 rounded-lg bg-white/5 border border-white/10 text-gray-400 hover:text-primary hover:border-primary transition-all disabled:opacity-50 cursor-pointer group"
                >
                    <span className={`material-symbols-outlined text-xl ${isRefreshing ? 'animate-spin' : 'group-hover:rotate-180 transition-transform duration-500'}`}>
                        refresh
                    </span>
                </button>
            </div>

            {error && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl mb-4 flex items-center gap-3 text-red-500 text-sm">
                    <span className="material-symbols-outlined">error</span>
                    {error}
                </div>
            )}

            {orders.length === 0 ? (
                <div className="bg-surface/30 border border-dashed border-white/5 rounded-2xl p-8 flex flex-col items-center justify-center text-center">
                    <div className="size-12 rounded-full bg-white/5 flex items-center justify-center mb-3">
                        <span className="material-symbols-outlined text-2xl text-gray-600">receipt_long</span>
                    </div>
                    <p className="text-gray-500 text-sm font-medium">No active orders at the moment.</p>
                    <p className="text-gray-600 text-xs mt-1">When you place an order, it will appear here.</p>
                </div>
            ) : (
                <div className="flex flex-col gap-4">
                    {orders.map((order) => {
                        const isExpanded = expandedOrderId === order.id;

                        return (
                            <div
                                key={order.id}
                                className={`bg-surface border rounded-2xl transition-all duration-300 overflow-hidden ${isExpanded ? 'border-primary/40 shadow-[0_0_30px_rgba(212,175,55,0.1)] ring-1 ring-primary/20' : 'border-white/5 hover:border-white/20 shadow-lg shadow-black/20'}`}
                            >
                                {/* Header / Summary Area */}
                                <div
                                    onClick={() => toggleExpand(order.id)}
                                    className="p-5 md:p-6 cursor-pointer flex flex-col gap-4"
                                >
                                    <div className="flex flex-col md:flex-row justify-between gap-4">
                                        <div className="flex gap-4">
                                            <div className="flex -space-x-4">
                                                {order.items.slice(0, 3).map((item, i) => (
                                                    <div key={i} className="size-12 rounded-xl border-2 border-surface bg-dark overflow-hidden shrink-0 shadow-lg relative group-hover:z-20 transition-all">
                                                        <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                                                    </div>
                                                ))}
                                                {order.items.length > 3 && (
                                                    <div className="size-12 rounded-xl border-2 border-surface bg-dark flex items-center justify-center text-[10px] font-bold text-gray-400 shrink-0 shadow-lg">
                                                        +{order.items.length - 3}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex flex-col justify-center">
                                                <h4 className="text-white font-bold text-sm md:text-base">
                                                    {order.items[0].title}
                                                    {order.items.length > 1 && <span className="text-gray-500 font-medium ml-1"> & {order.items.length - 1} more</span>}
                                                </h4>
                                                <p className="text-gray-500 text-xs font-medium uppercase tracking-widest mt-1">
                                                    ID: <span className="text-gray-400">#{order.id.slice(-6).toUpperCase()}</span> • {new Date(order.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} at {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between md:justify-end gap-6 border-t md:border-t-0 border-white/5 pt-4 md:pt-0">
                                            <div className="flex flex-col items-end gap-1">
                                                <p className="text-xs text-gray-500 uppercase tracking-tighter">Total Price</p>
                                                <p className="text-primary font-black text-lg">${order.total.toFixed(2)}</p>
                                            </div>
                                            <div className={`px-4 py-2 rounded-lg border text-xs font-bold uppercase tracking-widest ${getStatusColor(order.status)} flex items-center gap-2 h-fit`}>
                                                <span className="relative flex h-2 w-2">
                                                    <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-current`}></span>
                                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-current"></span>
                                                </span>
                                                {order.status.replace('_', ' ')}
                                            </div>
                                            <span className={`material-symbols-outlined text-gray-500 transition-transform duration-300 hidden md:block ${isExpanded ? 'rotate-180 text-primary' : ''}`}>
                                                expand_more
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Expanded Details Area */}
                                <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                    <div className="overflow-hidden">
                                        <div className="p-6 pt-2 border-t border-white/5 bg-black/20">
                                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-4">
                                                {/* Left Column: Items */}
                                                <div className="flex flex-col gap-4">
                                                    <p className="text-sm font-bold text-gray-400 uppercase tracking-widest border-b border-white/5 pb-2">Order Items</p>
                                                    <div className="flex flex-col gap-3">
                                                        {order.items.map((item, idx) => (
                                                            <div key={idx} className="flex gap-4 items-center bg-white/5 p-3 rounded-xl border border-white/5">
                                                                <div className="size-14 rounded-lg overflow-hidden shrink-0 border border-white/10">
                                                                    <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                                                                </div>
                                                                <div className="flex-1">
                                                                    <h5 className="text-white text-sm font-bold">{item.title}</h5>
                                                                    <p className="text-xs text-gray-500 mt-0.5">Quantity: {item.quantity} x ${item.price.toFixed(2)}</p>
                                                                    {item.notes && <p className="text-[10px] text-primary/60 italic mt-1 font-medium">"{item.notes}"</p>}
                                                                </div>
                                                                <p className="text-white font-bold text-sm">${(item.quantity * item.price).toFixed(2)}</p>
                                                            </div>
                                                        ))}
                                                    </div>

                                                    {/* Cost Breakdown */}
                                                    <div className="bg-dark/50 p-4 rounded-xl border border-white/5 mt-2">
                                                        <div className="space-y-2 border-b border-white/5 pb-3">
                                                            <div className="flex justify-between text-sm text-gray-400">
                                                                <span>Subtotal</span>
                                                                <span className="text-white">${order.subtotal.toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between text-sm text-gray-400">
                                                                <span>Delivery Fee</span>
                                                                <span className="text-white">${order.deliveryFee.toFixed(2)}</span>
                                                            </div>
                                                            <div className="flex justify-between text-sm text-gray-400">
                                                                <span>Tax (5%)</span>
                                                                <span className="text-white">${order.tax.toFixed(2)}</span>
                                                            </div>
                                                        </div>
                                                        <div className="flex justify-between font-black text-primary pt-3">
                                                            <span>GRAND TOTAL</span>
                                                            <span>${order.total.toFixed(2)}</span>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Right Column: Delivery Info */}
                                                <div className="flex flex-col gap-6">
                                                    <div>
                                                        <p className="text-sm font-bold text-gray-400 uppercase tracking-widest border-b border-white/5 pb-2 mb-4">Delivery Details</p>
                                                        <div className="space-y-4">
                                                            <div className="flex gap-4">
                                                                <div className="size-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                                                    <span className="material-symbols-outlined text-primary text-xl">
                                                                        {order.deliveryMethod === 'delivery' ? 'local_shipping' : 'storefront'}
                                                                    </span>
                                                                </div>
                                                                <div>
                                                                    <p className="text-xs text-gray-500 font-bold uppercase tracking-tighter">Method</p>
                                                                    <p className="text-white font-medium capitalize">{order.deliveryMethod}</p>
                                                                </div>
                                                            </div>

                                                            <div className="flex gap-4">
                                                                <div className="size-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                                                    <span className="material-symbols-outlined text-primary text-xl">location_on</span>
                                                                </div>
                                                                <div>
                                                                    <p className="text-xs text-gray-500 font-bold uppercase tracking-tighter">Address</p>
                                                                    <p className="text-white text-sm leading-relaxed">{(order as any).shippingAddress || 'No address provided'}</p>
                                                                </div>
                                                            </div>

                                                            {(order as any).instructions && (
                                                                <div className="flex gap-4">
                                                                    <div className="size-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                                                        <span className="material-symbols-outlined text-primary text-xl">description</span>
                                                                    </div>
                                                                    <div>
                                                                        <p className="text-xs text-gray-500 font-bold uppercase tracking-tighter">Instructions</p>
                                                                        <p className="text-gray-300 text-sm italic">{(order as any).instructions}</p>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="mt-auto pt-6 flex justify-end">
                                                        <button
                                                            onClick={() => toggleExpand(order.id)}
                                                            className="text-gray-500 hover:text-primary transition-colors text-xs font-bold uppercase tracking-widest flex items-center gap-2 cursor-pointer"
                                                        >
                                                            Close Details
                                                            <span className="material-symbols-outlined text-sm rotate-180">expand_more</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
