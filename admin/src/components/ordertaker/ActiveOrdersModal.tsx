import { useState, type FC } from 'react';
import {
    History,
    X,
    PackageOpen,
    Printer,
    Utensils,
    ShoppingBag,
    Bike,
    LayoutGrid,
    Search
} from 'lucide-react';

interface ActiveOrdersModalProps {
    orders: any[];
    onClose: () => void;
    onEdit: (order: any) => void;
    onPrint: (order: any) => void;
}

const ActiveOrdersModal: FC<ActiveOrdersModalProps> = ({ orders, onClose, onEdit, onPrint }) => {
    const [filter, setFilter] = useState<'all' | 'dine_in' | 'pickup' | 'delivery'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearchOpen, setIsSearchOpen] = useState(false);

    const filteredOrders = orders.filter(order => {
        // Method Category Filter
        const matchesFilter = filter === 'all' || order.deliveryMethod === filter;
        if (!matchesFilter) return false;

        // Search Filter
        if (!searchQuery.trim()) return true;
        const s = searchQuery.toLowerCase();
        const orderNum = (order.orderNumber || '').toString();
        const customer = (order.contactInfo?.fullName || '').toLowerCase();
        const table = (order.tableNumber || '').toString();

        return orderNum.includes(s) || customer.includes(s) || (table && `table ${table}`.includes(s)) || table.includes(s);
    });

    const filterTabs = [
        { id: 'all' as const, label: 'All', icon: LayoutGrid },
        { id: 'dine_in' as const, label: 'Dine-In', icon: Utensils },
        { id: 'pickup' as const, label: 'Pickup', icon: ShoppingBag },
        { id: 'delivery' as const, label: 'Delivery', icon: Bike },
    ];

    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-dark/80 backdrop-blur-sm cursor-default"
            onClick={onClose}
        >
            <div
                className="bg-surface border border-border-subtle w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-border-subtle flex flex-col gap-6 bg-surface">
                    <div className="flex justify-between items-center">
                        <h2 className="text-xl font-black text-text-main uppercase tracking-tighter flex items-center gap-2">
                            <History className="text-primary w-6 h-6" />
                            Active Orders
                        </h2>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => { setIsSearchOpen(!isSearchOpen); if (isSearchOpen) setSearchQuery(''); }}
                                className={`size-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${isSearchOpen ? 'bg-primary text-black' : 'hover:bg-surface-light text-text-muted'}`}
                                title="Search Orders"
                            >
                                <Search size={18} />
                            </button>
                            <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center text-text-muted transition-colors cursor-pointer">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    {isSearchOpen && (
                        <div className="relative animate-in slide-in-from-top-2 duration-300">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={16} />
                            <input
                                autoFocus
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search Name, Table or Order #..."
                                className="w-full bg-dark/40 border border-border-subtle rounded-2xl py-3.5 pl-12 pr-4 text-xs font-bold text-text-main placeholder:text-text-muted/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all shadow-inner"
                            />
                        </div>
                    )}

                    {/* Local Filter Tabs */}
                    <div className="flex bg-dark/40 p-1 rounded-2xl border border-border-subtle w-full">
                        {filterTabs.map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setFilter(tab.id)}
                                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${filter === tab.id
                                    ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                    : 'text-text-muted hover:text-text-main hover:bg-surface-light'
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
                            <div className="size-20 bg-surface-light rounded-full flex items-center justify-center mx-auto mb-4 opacity-20">
                                <PackageOpen className="w-10 h-10" />
                            </div>
                            <p className="font-black uppercase tracking-widest text-[10px] text-text-muted">No {filter !== 'all' ? filter.replace('_', ' ') : ''} orders found</p>
                        </div>
                    ) : (
                        filteredOrders.map((order) => (
                            <div key={order.id} className="bg-surface-light border border-border-subtle rounded-2xl p-4 flex items-center justify-between group hover:bg-surface-lighter transition-all">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-black text-text-main uppercase tracking-tighter">
                                            #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : order.id.slice(-6).toUpperCase()}
                                        </span>
                                        <span className={`text-[8px] px-2 py-0.5 rounded-lg border border-border-subtle text-primary uppercase font-black tracking-widest bg-primary/5`}>
                                            {order.deliveryMethod}
                                        </span>
                                        {order.tableNumber && (
                                            <span className="text-[8px] px-2 py-0.5 rounded-lg border border-border-subtle text-orange-400 uppercase font-black tracking-widest bg-orange-400/5">
                                                Table {order.tableNumber}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest">
                                        {order.contactInfo?.fullName || 'Customer'} • Rs. {order.total?.toFixed(0) || '0'}
                                    </p>
                                    <p className="text-[9px] text-text-muted italic">
                                        {order.items?.length || 0} Items • {order.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => onPrint(order)}
                                        className="size-10 rounded-xl bg-surface-light border border-border-subtle flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer"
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

                <div className="p-4 bg-dark/20 border-t border-border-subtle text-center">
                    <p className="text-[8px] text-text-muted font-black uppercase tracking-[0.3em]">Hafiz Sons POS Terminal — Filtered View</p>
                </div>
            </div>
        </div>
    );
};

export default ActiveOrdersModal;
