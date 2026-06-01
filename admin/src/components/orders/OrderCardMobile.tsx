import { memo } from 'react';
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
    Eye,
    BookOpen,
    HandCoins,
    Store,
    Globe,
    Cloud,
    Server
} from 'lucide-react';
import { useMenuStore } from '../../store/useMenuStore';
import { PartnerBadge } from './PartnerBadge';


interface OrderCardMobileProps {
    order: any;
    onStatusChange: (orderId: string, newStatus: string) => void;
    onViewDetails: (order: any) => void;
}

// Fixed formatters outside component range to prevent re-creation
const timeFormatter = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
});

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
            return { border: 'border-border-subtle', text: 'text-text-muted', bg: 'bg-surface-light', dot: 'bg-text-muted/50' };
        case 'returned':
            return { border: 'border-purple-500/20', text: 'text-purple-400', bg: 'bg-purple-500/5', dot: 'bg-purple-500' };
        case 'on_hold':
            return { border: 'border-slate-500/20', text: 'text-slate-400', bg: 'bg-slate-500/5', dot: 'bg-slate-500' };
        case 'void':
            return { border: 'border-red-900/40', text: 'text-red-900', bg: 'bg-red-950/20', dot: 'bg-red-950' };
        case 'refunded':
            return { border: 'border-pink-500/20', text: 'text-pink-400', bg: 'bg-pink-500/5', dot: 'bg-pink-500' };
        default:
            return { border: 'border-border-subtle', text: 'text-text-muted', bg: 'bg-surface-light', dot: 'bg-text-muted/50' };
    }
};

const getNextStatus = (currentStatus: string, deliveryMethod: string, paymentMethod?: string) => {
    switch (currentStatus.toLowerCase()) {
        case 'waiting_payment':
        case 'verifying':
            if (paymentMethod === 'ledger') {
                return { status: 'pending', label: 'Khata Accept', Icon: BookOpen, color: 'bg-indigo-600 text-white' };
            }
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

const OrderCardMobile = memo(({ order, onStatusChange, onViewDetails }: OrderCardMobileProps) => {
    const { id, items, deliveryMethod, status, total, createdAt, source, paymentMethod, branchId } = order;
    const branches = useMenuStore(state => state.branches);
    const branchName = branchId === 'all' ? 'Global' : (branches.find(b => b.id === branchId)?.name || branchId || 'Main');

    const styles = getStatusStyles(status);
    
    let orderDate = new Date();
    if (createdAt) {
        if (createdAt.seconds) {
            orderDate = new Date(createdAt.seconds * 1000);
        } else if (typeof createdAt.toDate === 'function') {
            orderDate = createdAt.toDate();
        } else {
            orderDate = new Date(createdAt);
        }
    }
    const formattedTime = timeFormatter.format(orderDate);

    const itemsSummary = items.map((i: any) => `${i.quantity}x ${i.title}`).join(', ');

    const nextAction = getNextStatus(status, deliveryMethod, paymentMethod);

    return (
        <div
            onClick={() => onViewDetails(order)}
            className="relative bg-surface/40 backdrop-blur-md border border-border-subtle rounded-xl md:rounded-2xl p-3 md:p-4 flex flex-col gap-3 md:gap-4 active:scale-[0.98] transition-all overflow-hidden group"
        >
            {/* Status Accent Line */}
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${styles.dot} opacity-40 shadow-[0_0_10px_currentColor]`}></div>

            {/* Card Header: ID & Status */}
            <div className="flex justify-between items-start gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-[9px] font-mono font-black text-text-muted bg-surface-light px-1.5 py-0.5 rounded-lg border border-border-subtle tracking-wider truncate">
                        #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : id.slice(-4).toUpperCase()}
                    </span>
                    <div className={`px-1.5 py-0.5 rounded-lg ${styles.bg} border ${styles.border} flex items-center gap-1 shrink-0`}>
                        <div className={`size-1 rounded-full ${styles.dot} ${status !== 'completed' && 'animate-pulse'}`}></div>
                        <span className={`text-[8px] font-black uppercase tracking-wider ${styles.text}`}>{status}</span>
                    </div>
                    {paymentMethod === 'ledger' && (
                        <div className="px-1.5 py-0.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center gap-1 shrink-0">
                            <BookOpen size={8} className="text-indigo-400" />
                            <span className="text-[8px] font-black uppercase tracking-wider text-indigo-400">Khata</span>
                        </div>
                    )}
                    {paymentMethod === 'split' && (
                        <div className="px-1.5 py-0.5 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center gap-1 shrink-0">
                            <HandCoins size={8} className="text-amber-500" />
                            <span className="text-[8px] font-black uppercase tracking-wider text-amber-500">Split</span>
                        </div>
                    )}
                    {order.deliveryPartnerName && (
                        <PartnerBadge partnerName={order.deliveryPartnerName} />
                    )}
                    {order.taxSyncStatus && (

                        <div
                            title={order.taxSyncStatus === 'failed' ? order.taxSyncError : ''}
                            className={`px-1.5 py-0.5 rounded-lg border flex items-center gap-1 shrink-0 ${order.taxSyncStatus === 'synced' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                order.taxSyncStatus === 'failed' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                    'bg-orange-500/10 text-orange-400 border-orange-500/20'
                                }`}>
                            <span className={`size-1 rounded-full ${order.taxSyncStatus === 'synced' ? 'bg-green-500' : order.taxSyncStatus === 'failed' ? 'bg-red-500' : 'bg-orange-500'}`}></span>
                            <span className="text-[8px] font-black uppercase tracking-wider">{order.taxSyncStatus === 'synced' ? 'Tax OK' : order.taxSyncStatus === 'failed' ? 'Tax Fail' : 'Tax Sync'}</span>
                        </div>
                    )}
                    {order._source && (
                        <div className="flex items-center gap-1 ml-0.5">
                            {(order._source === 'cloud' || order._source === 'both') && (
                                <div title="Cloud Sync" className="p-1 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                    <Cloud size={10} />
                                </div>
                            )}
                            {(order._source === 'local' || order._source === 'both' || order._source === 'mongo_local' || order._source === 'local_server') && (() => {
                                const isSynced = order.sync === true || order.synced === true || order.isSynced === true || order._source === 'both';
                                return (
                                    <div 
                                        title={isSynced ? "Local Server (Synced)" : "Local Server (Unsynced)"} 
                                        className={`p-1 rounded-lg border transition-colors ${
                                            isSynced 
                                                ? 'bg-green-500/10 text-green-500 border-green-500/20' 
                                                : 'bg-red-500/10 text-red-400 border-red-500/20'
                                        }`}
                                    >
                                        <Server size={10} />
                                    </div>
                                );
                            })()}
                        </div>
                    )}
                </div>
                <div className="text-right shrink-0">
                    <span className="text-[8px] text-text-muted font-black uppercase tracking-tight leading-none block mb-0.5 opacity-60">Registry</span>
                    <span className="text-[10px] text-text-main font-black leading-none">{formattedTime}</span>
                    {order.sessionStartDate && (
                        <span className="text-[7px] text-primary font-black uppercase tracking-tighter leading-none block mt-1">
                            S: {new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit' }).format(order.sessionStartDate?.seconds ? new Date(order.sessionStartDate.seconds * 1000) : (order.sessionStartDate?.toDate ? order.sessionStartDate.toDate() : new Date(order.sessionStartDate)))}
                        </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[7px] font-black text-primary uppercase tracking-tighter leading-none mt-1">
                        {branchId === 'all' ? <Globe size={8} /> : <Store size={8} />}
                        {branchName}
                    </span>
                </div>
            </div>

            {/* Body: Client & Total */}
            <div className="flex justify-between items-start gap-3">
                <div className="min-w-0 flex-1">
                    <h4 className="text-text-main font-black text-sm md:text-base tracking-tight truncate mb-0.5 flex items-center gap-2">
                        {order.contactInfo?.fullName || 'Guest Customer'}
                        {order.deliveryPartnerName && (
                            <PartnerBadge partnerName={order.deliveryPartnerName} />
                        )}
                    </h4>

                    <p className="text-text-muted text-[10px] font-medium leading-[1.2] line-clamp-2 italic opacity-80">
                        {itemsSummary}
                    </p>
                </div>
                <div className="flex flex-col items-end shrink-0">
                    <span className="text-[8px] text-text-muted/80 font-black uppercase tracking-tight leading-none mb-1 opacity-60">Financials</span>
                    <span className="text-primary font-black text-base md:text-lg tracking-tighter leading-none">
                        {total.toLocaleString()}
                    </span>
                </div>
            </div>

            {/* Meta Row: Logistics & Source */}
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2 mt-0.5">
                <div className="bg-surface-light border border-border-subtle rounded-xl p-1.5 md:p-2 flex items-center gap-2">
                    <div className="size-6 md:size-7 rounded-lg bg-surface-lighter flex items-center justify-center text-text-muted">
                        {deliveryMethod === 'delivery' ? <Bike className="w-4 h-4 md:w-5 md:h-5" /> :
                            deliveryMethod === 'dine_in' ? <Utensils className="w-4 h-4 md:w-5 md:h-5" /> : <ShoppingBag className="w-4 h-4 md:w-5 md:h-5" />}
                    </div>
                    <div className="flex flex-col min-w-0 overflow-hidden">
                        <span className="text-[7px] text-text-muted font-black uppercase tracking-wider leading-none mb-0.5">Logistic</span>
                        <span className="text-[10px] text-text-main font-bold uppercase truncate leading-none">
                            {deliveryMethod === 'dine_in' ? 'Dine In' : deliveryMethod}
                        </span>
                    </div>
                </div>
                <div className="bg-surface-light border border-border-subtle rounded-xl p-1.5 md:p-2 flex items-center gap-2">
                    <div className="size-6 md:size-7 rounded-lg bg-surface-lighter flex items-center justify-center text-text-muted">
                        <Share2 className="w-4 h-4 md:w-5 md:h-5" />
                    </div>
                    <div className="flex flex-col min-w-0 overflow-hidden">
                        <span className="text-[7px] text-text-muted font-black uppercase tracking-wider leading-none mb-0.5">Channel</span>
                        <span className="text-[10px] text-text-main font-bold uppercase truncate leading-none">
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
                            className={`w-full bg-surface-light border ${styles.border} ${styles.text} text-[10px] font-black uppercase tracking-wider rounded-xl px-3 md:px-4 py-3 outline-none focus:ring-1 focus:ring-primary/50 cursor-pointer appearance-none transition-all`}
                        >
                            <option value="waiting_payment" className="bg-surface">Waiting Payment</option>
                            <option value="on_hold" className="bg-surface">On Hold</option>
                            <option value="verifying" className="bg-surface">Verifying</option>
                            <option value="pending" className="bg-surface">Pending</option>
                            <option value="cooking" className="bg-surface">Cooking</option>
                            <option value="ready" className="bg-surface">Ready</option>
                            <option value="out_for_delivery" className="bg-surface">Delivery</option>
                            <option value="completed" className="bg-surface">Complete</option>
                            <option value="returned" className="bg-surface">Return</option>
                            <option value="cancelled" className="bg-surface">Cancel</option>
                            <option value="void" className="bg-surface">Void</option>
                            <option value="refunded" className="bg-surface">Refunded</option>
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
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-surface-light border border-border-subtle text-text-muted font-black uppercase text-[10px] tracking-widest hover:bg-surface-lighter transition-all cursor-pointer"
                >
                    <ExternalLink className="w-4 h-4" />
                    Order Executed Details
                </button>
            )}

            {/* Handled by dynamic nextAction button */}
        </div>
    );
});

export default OrderCardMobile;
