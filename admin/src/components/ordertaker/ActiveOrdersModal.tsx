import type { FC } from 'react';

interface ActiveOrdersModalProps {
    orders: any[];
    onClose: () => void;
    onEdit: (order: any) => void;
    onPrint: (order: any) => void;
}

const ActiveOrdersModal: FC<ActiveOrdersModalProps> = ({ orders, onClose, onEdit, onPrint }) => {
    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm cursor-default"
            onClick={onClose}
        >
            <div
                className="bg-[#1a1a1a] border border-white/10 w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[80vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-white/5 flex justify-between items-center bg-surface">
                    <h2 className="text-xl font-black text-white uppercase tracking-tighter flex items-center gap-2">
                        <span className="material-symbols-outlined text-primary">history</span>
                        Active Orders
                    </h2>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-white/5 flex items-center justify-center text-gray-500 transition-colors cursor-pointer">
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                    {orders.length === 0 ? (
                        <div className="py-20 text-center opacity-20">
                            <span className="material-symbols-outlined text-6xl mb-2">inventory_2</span>
                            <p className="font-black uppercase tracking-widest text-xs">No active orders</p>
                        </div>
                    ) : (
                        orders.map((order) => (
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
                                        className="size-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                                        title="Print Receipt"
                                    >
                                        <span className="material-symbols-outlined text-lg">print</span>
                                    </button>
                                    <button
                                        onClick={() => onEdit(order)}
                                        className="px-4 py-2 bg-primary text-black rounded-xl font-black uppercase text-[10px] tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20 cursor-pointer"
                                    >
                                        Edit Order
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <div className="p-4 bg-black/20 border-t border-white/5 text-center">
                    <p className="text-[8px] text-gray-500 font-black uppercase tracking-[0.3em]">Hafiz Sons POS Terminal</p>
                </div>
            </div>
        </div>
    );
};

export default ActiveOrdersModal;
