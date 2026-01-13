import { useState, type FC } from 'react';
import {
    History,
    X,
    PackageOpen,
    Printer,
    Utensils,
    ShoppingBag,
    Bike,
    LayoutGrid
} from 'lucide-react';

interface ActiveOrdersModalProps {
    orders: any[];
    onClose: () => void;
    onEdit: (order: any) => void;
    onPrint: (order: any) => void;
}

const ActiveOrdersModal: FC<ActiveOrdersModalProps> = ({ orders, onClose, onEdit, onPrint }) => {
    const [filter, setFilter] = useState<'all' | 'dine_in' | 'pickup' | 'delivery'>('all');

    const filteredOrders = orders.filter(order => {
        if (filter === 'all') return true;
        return order.deliveryMethod === filter;
    });

    const filterTabs = [
        { id: 'all' as const, label: 'All', icon: LayoutGrid },
        { id: 'dine_in' as const, label: 'Dine-In', icon: Utensils },
        { id: 'pickup' as const, label: 'Pickup', icon: ShoppingBag },
        { id: 'delivery' as const, label: 'Delivery', icon: Bike },
    ];

    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm cursor-default"
            onClick={onClose}
        >
            <div
                className="bg-[#1a1a1a] border border-white/10 w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-white/5 flex flex-col gap-6 bg-surface">
                    <div className="flex justify-between items-center">
                        <h2 className="text-xl font-black text-white uppercase tracking-tighter flex items-center gap-2">
                            <History className="text-primary w-6 h-6" />
                            Active Orders
                        </h2>
                        <button onClick={onClose} className="size-10 rounded-full hover:bg-white/5 flex items-center justify-center text-gray-500 transition-colors cursor-pointer">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Local Filter Tabs */}
                    <div className="flex bg-black/40 p-1 rounded-2xl border border-white/5 w-full">
                        {filterTabs.map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setFilter(tab.id)}
                                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${filter === tab.id
                                        ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                        : 'text-gray-500 hover:text-white hover:bg-white/5'
                                    }`}
                            >
                                <tab.icon className="size-4" />
                                <span className="hidden sm:inline">{tab.label}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                    {filteredOrders.length === 0 ? (
                        <div className="py-24 text-center">
                            <div className="size-20 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-4 opacity-20">
                                <PackageOpen className="w-10 h-10" />
                            </div>
                            <p className="font-black uppercase tracking-widest text-[10px] text-gray-600">No {filter !== 'all' ? filter.replace('_', ' ') : ''} orders found</p>
                        </div>
                    ) : (
                        filteredOrders.map((order) => (
                            <div key={order.id} className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center justify-between group hover:bg-white/[0.08] transition-all">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-black text-white uppercase tracking-tighter">
                                            #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : order.id.slice(-6).toUpperCase()}
                                        </span>
                                        <span className={`text-[8px] px-2 py-0.5 rounded-lg border border-white/10 text-primary uppercase font-black tracking-widest bg-primary/5`}>
                                            {order.deliveryMethod}
                                        </span>
                                        {order.tableNumber && (
                                            <span className="text-[8px] px-2 py-0.5 rounded-lg border border-white/10 text-orange-400 uppercase font-black tracking-widest bg-orange-400/5">
                                                Table {order.tableNumber}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                                        {order.contactInfo?.fullName || 'Customer'} • Rs. {order.total?.toFixed(0) || '0'}
                                    </p>
                                    <p className="text-[9px] text-gray-500 italic">
                                        {order.items?.length || 0} Items • {order.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => onPrint(order)}
                                        className="size-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                                        title="Print Receipt"
                                    >
                                        <Printer className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={() => onEdit(order)}
                                        className="px-5 py-2.5 bg-primary text-black rounded-xl font-black uppercase text-[10px] tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20 cursor-pointer"
                                    >
                                        Edit Order
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <div className="p-4 bg-black/20 border-t border-white/5 text-center">
                    <p className="text-[8px] text-gray-500 font-black uppercase tracking-[0.3em]">Hafiz Sons POS Terminal — Filtered View</p>
                </div>
            </div>
        </div>
    );
};

export default ActiveOrdersModal;
