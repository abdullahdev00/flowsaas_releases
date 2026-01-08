import {
    CheckCircle2,
    CookingPot,
    BellRing,
    Bike,
    CheckCheck,
    BadgeCheck,
    Utensils,
    ShoppingBag,
    Share2,
    ChevronDown,
    ExternalLink,
    Eye
} from 'lucide-react';

interface OrderCardMobileProps {
    order: any;
    onStatusChange: (orderId: string, newStatus: string) => void;
    onViewDetails: (order: any) => void;
}

export default function OrderCardMobile({ order, onStatusChange, onViewDetails }: OrderCardMobileProps) {
    const { id, items, deliveryMethod, status, total, createdAt, source } = order;

    const getStatusStyles = (status: string) => {
        switch (status.toLowerCase()) {
            case 'waiting_payment':
                return { border: 'border-blue-500/20', text: 'text-blue-400', bg: 'bg-blue-500/5', dot: 'bg-blue-500' };
            case 'pending':
                return { border: 'border-red-500/20', text: 'text-red-400', bg: 'bg-red-500/5', dot: 'bg-red-500' };
            case 'verifying':
                return { border: 'border-yellow-500/20', text: 'text-yellow-400', bg: 'bg-yellow-500/5', dot: 'bg-yellow-500' };
            case 'cooking':
                return { border: 'border-orange-500/20', text: 'text-orange-400', bg: 'bg-orange-500/5', dot: 'bg-orange-500' };
            case 'ready':
                return { border: 'border-green-500/20', text: 'text-green-400', bg: 'bg-green-500/5', dot: 'bg-green-500' };
            case 'out_for_delivery':
                return { border: 'border-blue-500/20', text: 'text-blue-400', bg: 'bg-blue-500/5', dot: 'bg-blue-500' };
            case 'completed':
                return { border: 'border-white/5', text: 'text-gray-500', bg: 'bg-white/5', dot: 'bg-gray-700' };
            case 'returned':
                return { border: 'border-purple-500/20', text: 'text-purple-400', bg: 'bg-purple-500/5', dot: 'bg-purple-500' };
            default:
                return { border: 'border-white/5', text: 'text-gray-400', bg: 'bg-white/5', dot: 'bg-gray-600' };
        }
    };

    const styles = getStatusStyles(status);
    const orderDate = createdAt?.seconds ? new Date(createdAt.seconds * 1000) : new Date();
    const formattedTime = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).format(orderDate);

    const itemsSummary = items.map((i: any) => `${i.quantity}x ${i.title}`).join(', ');

    const getNextStatus = (currentStatus: string, deliveryMethod: string) => {
        switch (currentStatus.toLowerCase()) {
            case 'waiting_payment':
            case 'verifying':
                return { status: 'pending', label: 'Accept', Icon: CheckCircle2, color: 'bg-primary text-black' };
            case 'pending':
                return { status: 'cooking', label: 'Cook', Icon: CookingPot, color: 'bg-orange-500 text-white' };
            case 'cooking':
                return { status: 'ready', label: 'Ready', Icon: BellRing, color: 'bg-green-500 text-white' };
            case 'ready':
                if (deliveryMethod === 'delivery') {
                    return { status: 'out_for_delivery', label: 'Dispatch', Icon: Bike, color: 'bg-blue-500 text-white' };
                }
                return { status: 'completed', label: 'Done', Icon: CheckCheck, color: 'bg-gray-600 text-white' };
            case 'out_for_delivery':
                return { status: 'completed', label: 'Delivered', Icon: BadgeCheck, color: 'bg-primary text-black' };
            default:
                return null;
        }
    };

    const nextAction = getNextStatus(status, deliveryMethod);

    return (
        <div
            onClick={() => onViewDetails(order)}
            className="relative bg-surface/40 backdrop-blur-md border border-white/5 rounded-2xl p-4 flex flex-col gap-4 active:scale-[0.98] transition-all overflow-hidden group"
        >
            {/* Status Accent Line */}
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${styles.dot} opacity-40 shadow-[0_0_10px_currentColor]`}></div>

            {/* Card Header: ID & Status */}
            <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-black text-gray-500 bg-white/5 px-2 py-0.5 rounded-lg border border-white/5 tracking-wider">
                        #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : id.slice(-4).toUpperCase()}
                    </span>
                    <div className={`px-2 py-0.5 rounded-lg ${styles.bg} border ${styles.border} flex items-center gap-1.5`}>
                        <div className={`size-1.5 rounded-full ${styles.dot} ${status !== 'completed' && 'animate-pulse'}`}></div>
                        <span className={`text-[9px] font-black uppercase tracking-wider ${styles.text}`}>{status}</span>
                    </div>
                </div>
                <div className="text-right">
                    <span className="text-[9px] text-gray-500 font-black uppercase tracking-widest leading-none block mb-0.5">Registry</span>
                    <span className="text-[11px] text-white font-black leading-none">{formattedTime}</span>
                </div>
            </div>

            {/* Body: Client & Total */}
            <div className="flex justify-between items-start gap-3">
                <div className="min-w-0">
                    <h4 className="text-white font-black text-base tracking-tight truncate mb-1">
                        {order.contactInfo?.fullName || 'Guest Customer'}
                    </h4>
                    <p className="text-gray-500 text-[10px] font-medium leading-tight line-clamp-2 italic">
                        {itemsSummary}
                    </p>
                </div>
                <div className="flex flex-col items-end shrink-0">
                    <span className="text-[8px] text-gray-700 font-black uppercase tracking-widest leading-none mb-1">Financials</span>
                    <span className="text-primary font-black text-lg tracking-tighter leading-none">
                        Rs. {total.toLocaleString()}
                    </span>
                </div>
            </div>

            {/* Meta Row: Logistics & Source */}
            <div className="grid grid-cols-2 gap-2 mt-1">
                <div className="bg-black/20 border border-white/5 rounded-xl p-2 flex items-center gap-2">
                    <div className="size-7 rounded-lg bg-white/5 flex items-center justify-center text-gray-400">
                        {deliveryMethod === 'delivery' ? <Bike className="w-5 h-5" /> :
                            deliveryMethod === 'dine_in' ? <Utensils className="w-5 h-5" /> : <ShoppingBag className="w-5 h-5" />}
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="text-[7px] text-gray-600 font-black uppercase tracking-wider leading-none mb-0.5">Logistic</span>
                        <span className="text-[10px] text-gray-300 font-bold uppercase truncate leading-none">
                            {deliveryMethod === 'dine_in' ? 'Dine In' : deliveryMethod}
                        </span>
                    </div>
                </div>
                <div className="bg-black/20 border border-white/5 rounded-xl p-2 flex items-center gap-2">
                    <div className="size-7 rounded-lg bg-white/5 flex items-center justify-center text-gray-400">
                        <Share2 className="w-5 h-5" />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="text-[7px] text-gray-600 font-black uppercase tracking-wider leading-none mb-0.5">Channel</span>
                        <span className="text-[10px] text-gray-300 font-bold uppercase truncate leading-none">
                            {source === 'order-taker-pos' ? 'POS System' : 'Web App'}
                        </span>
                    </div>
                </div>
            </div>

            {/* Actions: Quick Update */}
            {status !== 'cancelled_redundant' ? (
                <div className="flex items-center gap-2 mt-1" onClick={e => e.stopPropagation()}>
                    <div className="relative flex-1">
                        <select
                            value={status}
                            onChange={(e) => onStatusChange(id, e.target.value)}
                            className={`w-full bg-black/40 border ${styles.border} ${styles.text} text-[10px] font-black uppercase tracking-widest rounded-xl px-4 py-3 outline-none focus:ring-1 focus:ring-primary/50 cursor-pointer appearance-none transition-all`}
                        >
                            <option value="waiting_payment" className="bg-[#121212]">Waiting Payment</option>
                            <option value="verifying" className="bg-[#121212]">Verifying</option>
                            <option value="pending" className="bg-[#121212]">Pending</option>
                            <option value="cooking" className="bg-[#121212]">Cooking</option>
                            <option value="ready" className="bg-[#121212]">Ready</option>
                            <option value="out_for_delivery" className="bg-[#121212]">Delivery</option>
                            <option value="completed" className="bg-[#121212]">Complete</option>
                            <option value="returned" className="bg-[#121212]">Return</option>
                            <option value="cancelled" className="bg-[#121212]">Cancel</option>
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-sm opacity-30 pointer-events-none w-4 h-4" />
                    </div>
                    {nextAction ? (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onStatusChange(id, nextAction.status);
                            }}
                            className={`flex-1 ${nextAction.color} py-3 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-black/20 active:scale-95 transition-all font-black uppercase tracking-widest text-[10px] cursor-pointer`}
                        >
                            <nextAction.Icon className="w-5 h-5" />
                            {nextAction.label}
                        </button>
                    ) : (
                        <button
                            onClick={() => onViewDetails(order)}
                            className="size-11 flex items-center justify-center rounded-xl bg-primary text-black hover:bg-primary-light transition-all cursor-pointer shadow-lg shadow-primary/10 shrink-0"
                        >
                            <Eye className="w-6 h-6" />
                        </button>
                    )}
                </div>
            ) : (
                <button
                    onClick={() => onViewDetails(order)}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white/5 border border-white/10 text-gray-400 font-black uppercase text-[10px] tracking-widest hover:bg-white/10 transition-all cursor-pointer"
                >
                    <ExternalLink className="w-4 h-4" />
                    Order Executed Details
                </button>
            )}

            {/* Handled by dynamic nextAction button */}
        </div>
    );
}
