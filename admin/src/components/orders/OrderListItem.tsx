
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
    ChevronDown,
    ExternalLink,
    BookOpen,
    HandCoins,
    Store,
    Globe,
    Cloud,
    Server
} from 'lucide-react';
import { useMenuStore } from '../../store/useMenuStore';
import { PartnerBadge } from './PartnerBadge';


interface OrderListItemProps {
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

// Status UI helper moved outside to be static
const getStatusStyles = (status: string) => {
    switch (status.toLowerCase()) {
        case 'waiting_payment':
            return { border: 'border-blue-500/30', text: 'text-blue-400', accent: 'bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.3)]' };
        case 'pending':
            return { border: 'border-red-500/30', text: 'text-red-400', accent: 'bg-red-500' };
        case 'verifying':
            return { border: 'border-yellow-500/30', text: 'text-yellow-400', accent: 'bg-yellow-500 shadow-[0_0_10px_rgba(234,179,8,0.3)]' };
        case 'cooking':
            return { border: 'border-orange-500/30', text: 'text-orange-400', accent: 'bg-orange-500' };
        case 'ready':
            return { border: 'border-green-500/30', text: 'text-green-400', accent: 'bg-green-500' };
        case 'out_for_delivery':
            return { border: 'border-blue-500/30', text: 'text-blue-400', accent: 'bg-blue-500' };
        case 'completed':
            return { border: 'border-border-subtle', text: 'text-text-muted', accent: '' };
        case 'returned':
            return { border: 'border-purple-500/30', text: 'text-purple-400', accent: 'bg-purple-500' };
        case 'on_hold':
            return { border: 'border-slate-500/30', text: 'text-slate-400', accent: 'bg-slate-500 shadow-[0_0_10px_rgba(100,116,139,0.3)]' };
        case 'void':
            return { border: 'border-red-900/40', text: 'text-red-900', accent: 'bg-red-950' };
        case 'refunded':
            return { border: 'border-pink-500/30', text: 'text-pink-400', accent: 'bg-pink-500 shadow-[0_0_10px_rgba(236,72,153,0.3)]' };
        default:
            return { border: 'border-border-subtle', text: 'text-text-muted', accent: '' };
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

const OrderListItem = memo(({ order, onStatusChange, onViewDetails }: OrderListItemProps) => {
    const { id, items, deliveryMethod, status, total, createdAt, source, _source, processedBy, paymentMethod, branchId } = order;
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

    // Summary of items
    const itemsSummary = items.map((i: any) => `${i.quantity}x ${i.title}`).join(', ');

    const nextAction = getNextStatus(status, deliveryMethod, paymentMethod);

    return (
        <div
            onClick={() => onViewDetails(order)}
            className={`group relative flex flex-col lg:grid lg:grid-cols-12 gap-2 lg:gap-4 px-3 lg:px-8 py-3 lg:py-6 hover:bg-surface-light transition-all duration-300 cursor-pointer border-b border-border-subtle last:border-0 w-full min-w-0 overflow-hidden ${status === 'completed' ? 'opacity-40 hover:opacity-100' : ''} ${paymentMethod === 'ledger' && (status === 'pending' || status === 'verifying' || status === 'waiting_payment') ? 'bg-indigo-500/5' : ''}`}
        >
            {/* Khata Left Accent */}
            {paymentMethod === 'ledger' && (
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)]"></div>
            )}
            {/* --- MOBILE/TABLET ONLY: Identity Header --- */}
            <div className="lg:hidden flex items-center justify-between mb-0.5">
                <span className={`font-mono font-black text-[10px] tracking-[0.2em] px-2 py-1 rounded-lg bg-surface-light border border-border-subtle ${status === 'pending' ? 'text-primary border-primary/20 bg-primary/5' : 'text-text-muted'}`}>
                    #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : id.slice(-4).toUpperCase()}
                </span>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-surface border ${styles.border} ${styles.text} text-[9px] font-black uppercase tracking-[0.15em]`}>
                    <span className={`size-1.5 rounded-full ${status === 'completed' ? 'bg-text-muted/40' : (styles.accent ? styles.accent.replace('bg-', 'bg-') : 'bg-red-500')}`}></span>
                    {status}
                </span>
                {order.deliveryPartnerName && (
                    <PartnerBadge partnerName={order.deliveryPartnerName} className="ml-2" />
                )}
            </div>


            {/* 1. Primary Identity with Tax Sync Badge */}
            <div className="hidden lg:flex lg:col-span-1 flex-col items-center gap-1">
                <span className={`font-mono font-black text-[13px] tracking-[0.2em] ${status === 'pending' ? 'text-primary' : 'text-text-muted'}`}>
                    #{order.orderNumber ? order.orderNumber.toString().padStart(3, '0') : id.slice(-4).toUpperCase()}
                </span>
                <div className="flex flex-col gap-1 mt-1">
                    <div className="flex items-center gap-1 text-[7px] font-black text-primary uppercase tracking-tighter leading-none">
                        {branchId === 'all' ? <Globe size={8} /> : <Store size={8} />}
                        {branchName}
                    </div>
                    {order.taxSyncStatus && (
                        <div
                            title={order.taxSyncStatus === 'failed' ? order.taxSyncError : ''}
                            className={`px-1.5 py-0.5 rounded-md text-[7px] font-black uppercase tracking-tighter border ${order.taxSyncStatus === 'synced' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                order.taxSyncStatus === 'failed' ? 'bg-red-500/10 text-red-500 border-red-500/20 cursor-help' :
                                    'bg-orange-500/10 text-orange-400 border-orange-500/20 animate-pulse'
                                }`}>
                            {order.taxSyncStatus === 'synced' ? 'Tax OK' : order.taxSyncStatus === 'failed' ? 'Tax Fail' : 'Tax Sync'}
                        </div>
                    )}
                    {order._source && (
                        <div className="flex items-center gap-0.5 mt-0.5">
                            {(order._source === 'cloud' || order._source === 'both') && (
                                <div title="Cloud Sync" className="p-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                    <Cloud size={8} />
                                </div>
                            )}
                            {(order._source === 'local' || order._source === 'both' || order._source === 'mongo_local' || order._source === 'local_server') && (() => {
                                const isSynced = order.sync === true || order.synced === true || order.isSynced === true || order._source === 'both';
                                return (
                                    <div 
                                        title={isSynced ? "Local Server (Synced)" : "Local Server (Unsynced)"} 
                                        className={`p-0.5 rounded border transition-colors ${
                                            isSynced 
                                                ? 'bg-green-500/10 text-green-500 border-green-500/20' 
                                                : 'bg-red-500/10 text-red-400 border-red-500/20'
                                        }`}
                                    >
                                        <Server size={8} />
                                    </div>
                                );
                            })()}
                        </div>
                    )}
                </div>
            </div>

            {/* 2. Client Profile & Financials */}
            <div className="lg:col-span-3 flex flex-col justify-center gap-1 min-w-0 w-full overflow-hidden">
                <div className="flex items-center justify-between lg:justify-start gap-3">
                    <h4 className="text-text-main font-black text-base lg:text-[15px] tracking-tight group-hover:text-primary transition-colors leading-tight truncate">
                        {order.contactInfo?.fullName || 'Guest Customer'}
                        {order.deliveryPartnerName && (
                            <PartnerBadge partnerName={order.deliveryPartnerName} className="ml-2" />
                        )}
                        {paymentMethod === 'ledger' && (

                            <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[8px] font-black uppercase tracking-tighter">
                                <BookOpen size={10} />
                                Khata
                            </span>
                        )}
                        {paymentMethod === 'split' && (
                            <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[8px] font-black uppercase tracking-tighter">
                                <HandCoins size={10} />
                                Split
                            </span>
                        )}
                    </h4>
                    {/* Mobile/Tablet Only: Yield */}
                    <span className="lg:hidden font-black text-text-main text-sm tracking-tighter shrink-0">
                        {total.toFixed(0)}
                    </span>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                    <p className="text-text-muted text-[10px] lg:text-xs font-medium truncate uppercase tracking-widest bg-surface-lighter px-2 py-0.5 rounded-lg border border-border-subtle w-full">
                        {itemsSummary}
                    </p>
                </div>
            </div>

            {/* 3. Operational Intelligence (Grid on Desktop, Row on Mobile/Tablet) */}
            <div className="lg:col-span-4 flex items-center justify-between lg:contents bg-surface-light lg:bg-transparent p-2 md:p-3 lg:p-0 rounded-xl border border-border-subtle lg:border-0 border-dashed w-full min-w-0 overflow-hidden">
                {/* Logistics Protocol */}
                <div className="lg:col-span-2 flex items-center gap-2">
                    <div className={`size-8 lg:size-11 rounded-lg lg:rounded-2xl bg-surface-light flex items-center justify-center border border-border-subtle group-hover:border-primary/20 transition-all ${deliveryMethod === 'delivery' ? 'text-blue-500' :
                        deliveryMethod === 'dine_in' ? 'text-primary shadow-lg shadow-primary/10' :
                            'text-purple-500'
                        }`}>
                        {deliveryMethod === 'delivery' ? <Bike className="w-4 h-4 lg:w-5 lg:h-5" /> :
                            deliveryMethod === 'dine_in' ? <Utensils className="w-4 h-4 lg:w-5 lg:h-5" /> :
                                <ShoppingBag className="w-4 h-4 lg:w-5 lg:h-5" />}
                    </div>
                    <div className="flex flex-col">
                        <span className="text-[7px] lg:text-[9px] text-text-muted font-black uppercase tracking-[0.2em] leading-none mb-1">
                            {(source === 'order-taker-pos' || _source === 'mongo_local' || _source === 'local_server') ? 'Staff Order' : 'Web Protocol'}
                        </span>
                        <span className="text-[10px] lg:text-xs text-text-muted font-black uppercase tracking-widest leading-none">
                            {processedBy?.name || (deliveryMethod === 'dine_in' ? 'Ground Ops' : (source === 'order-taker-pos' ? 'Staff' : deliveryMethod))}
                        </span>
                    </div>
                </div>

                {/* Registry Lifecycle */}
                <div className="lg:col-span-2 flex flex-col items-end lg:items-start text-right lg:text-left">
                    <span className="text-[7px] lg:text-[9px] text-text-muted font-black uppercase tracking-[0.2em] leading-none mb-1">Registry Time</span>
                    <div className="flex flex-wrap items-center justify-end lg:justify-start gap-2 text-[10px] lg:text-xs text-text-muted font-black tracking-widest uppercase leading-none">
                        {formattedTime}
                        {order.sessionStartDate && (
                            <span className="text-[8px] text-primary/80 font-black border-l border-border-subtle pl-2">
                                S: {new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit' }).format(order.sessionStartDate?.seconds ? new Date(order.sessionStartDate.seconds * 1000) : (order.sessionStartDate?.toDate ? order.sessionStartDate.toDate() : new Date(order.sessionStartDate)))}
                            </span>
                        )}
                        {(status === 'pending' || status === 'verifying' || status === 'waiting_payment') && (
                            <span className="relative flex h-2 w-2">
                                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${status === 'verifying' ? 'bg-yellow-400' : status === 'waiting_payment' ? 'bg-blue-400' : 'bg-red-400'} opacity-75`}></span>
                                <span className={`relative inline-flex rounded-full h-2 w-2 ${status === 'verifying' ? 'bg-yellow-500 shadow-[0_0_8px_rgba(234,179,8,0.5)]' : status === 'waiting_payment' ? 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]' : 'bg-red-500'}`}></span>
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* 4. Financial Yield (Desktop) */}
            <div className="hidden lg:flex lg:col-span-2 items-center">
                <div className="flex flex-col">
                    <span className="text-[9px] text-text-muted font-black uppercase tracking-widest leading-none mb-1">Valuation</span>
                    <span className="font-black text-text-main text-base tracking-tighter group-hover:text-primary transition-colors">
                        {total.toFixed(0)}
                    </span>
                </div>
            </div>

            {/* 5. Execution Workflow & vision */}
            <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-3 lg:gap-4 w-full min-w-0">
                {/* The "Received" button logic is now handled by generalized Next Action button if applicable */}
                <div className="flex-1 lg:flex-none">
                    {status !== 'cancelled_redundant' ? (
                        <div className="relative w-full lg:w-36" onClick={(e) => e.stopPropagation()}>
                            <select
                                value={status}
                                onChange={(e) => onStatusChange(id, e.target.value)}
                                className={`w-full bg-surface border ${styles.border} ${styles.text} text-[10px] font-black uppercase tracking-[0.15em] rounded-xl px-4 py-2.5 outline-none focus:ring-1 focus:ring-primary/50 cursor-pointer appearance-none transition-all shadow-inner`}
                            >
                                <option value="waiting_payment" className="bg-surface cursor-pointer">Waiting Payment</option>
                                <option value="on_hold" className="bg-surface cursor-pointer">On Hold</option>
                                <option value="verifying" className="bg-surface cursor-pointer">Verifying</option>
                                <option value="pending" className="bg-surface cursor-pointer">Pending</option>

                                <option value="cooking" className="bg-surface cursor-pointer">Cooking</option>
                                <option value="ready" className="bg-surface cursor-pointer">Ready</option>
                                <option value="out_for_delivery" className="bg-surface cursor-pointer">Out for Delivery</option>
                                <option value="completed" className="bg-surface cursor-pointer">Completed</option>
                                <option value="returned" className="bg-surface cursor-pointer">Returned</option>
                                <option value="cancelled" className="bg-surface cursor-pointer">Cancelled</option>
                                <option value="void" className="bg-surface cursor-pointer">Void</option>
                                <option value="refunded" className="bg-surface cursor-pointer">Refunded</option>
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-sm opacity-30 pointer-events-none w-4 h-4" />
                        </div>
                    ) : (
                        <span className={`hidden lg:inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-light border border-border-subtle text-[9px] font-black uppercase tracking-[0.2em] shadow-sm ${status === 'completed' ? 'text-text-muted' : 'text-red-500'} w-full lg:w-auto justify-center`}>
                            <span className={`size-1.5 rounded-full ${status === 'completed' ? 'bg-gray-700' : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]'}`}></span>
                            {status}
                        </span>
                    )}
                </div>

                {nextAction && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onStatusChange(id, nextAction.status);
                        }}
                        className={`${nextAction.color} px-4 lg:px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 lg:gap-3 transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-xl shadow-black/20 group/next`}
                    >
                        <nextAction.Icon className="w-4 h-4 lg:w-5 lg:h-5" />
                        <span className="text-[10px] lg:text-xs font-black uppercase tracking-widest">{nextAction.label}</span>
                    </button>
                )}

                {/* Detail Button (Fallback) */}
                {!nextAction && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onViewDetails(order);
                        }}
                        className="size-11 flex items-center justify-center rounded-2xl bg-surface-light border border-border-subtle text-text-muted hover:text-primary hover:border-primary/40 transition-all cursor-pointer shadow-xl active:scale-95 group/btn"
                    >
                        <ExternalLink className="w-5 h-5 group-hover/btn:scale-110 transition-transform" />
                    </button>
                )}
            </div>

            {/* Signature Status Accent */}
            {styles.accent && (
                <div className={`absolute left-0 top-3 bottom-3 w-1 ${styles.accent} rounded-r-full shadow-[0_0_15px_${styles.accent}] opacity-30 group-hover:opacity-100 transition-all duration-500`}></div>
            )}
        </div>
    );
});

export default OrderListItem;
