import { useState, type FC } from 'react';
import { Wallet, X, User, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ConfirmationModal from '../ui/ConfirmationModal';

interface WalletModalProps {
    isOpen: boolean;
    onClose: () => void;
    orders: any[];
    staff: any[];
    onSettle: (orderId: string) => Promise<void>;
}

const WalletModal: FC<WalletModalProps> = ({ isOpen, onClose, orders, staff, onSettle }) => {
    const { role, user } = useAuth();
    const [settleAllConfirm, setSettleAllConfirm] = useState<{ isOpen: boolean, staff: any | null }>({
        isOpen: false,
        staff: null
    });
    const [isSettlingAll, setIsSettlingAll] = useState(false);

    if (!isOpen) return null;

    // Group orders by staff members who have active debt
    const ledgerData = staff.map(member => {
        const sName = (member.displayName || member.name || '').toLowerCase();
        const sEmail = (member.email || '').toLowerCase();
        const sUid = member.uid || member.id;

        const staffOrders = orders.filter(o => {
            const matchesId = sUid && o.riderId === sUid;
            const matchesEmail = sEmail && o.riderId?.toLowerCase() === sEmail;
            const matchesName = sName && o.riderName?.toLowerCase() === sName;
            return matchesId || matchesEmail || matchesName;
        });

        // Current unpaid debt (Transit or Delivered cash)
        const activeDebtOrders = staffOrders.filter(o =>
            (o.riderPaymentStatus === 'collected' || o.riderPaymentStatus === 'pending') &&
            o.paymentStatus !== 'paid' &&
            o.paymentStatus !== 'ledger' &&
            o.paymentMethod !== 'ledger'
        );

        const totalDue = activeDebtOrders.reduce((sum, o) => sum + (o.total || 0), 0);

        return {
            ...member,
            activeDebtOrders,
            totalDue
        };
    }).filter(s => {
        // Management see everyone with debt
        if (role === 'superadmin' || role === 'admin' || role === 'manager') {
            return s.totalDue > 0;
        }
        // Others only see their own wallet
        return (s.uid === user?.uid || s.email === user?.email);
    });

    const handleSettleAll = async () => {
        if (!settleAllConfirm.staff) return;
        setIsSettlingAll(true);
        try {
            for (const order of settleAllConfirm.staff.activeDebtOrders) {
                await onSettle(order.id);
            }
        } finally {
            setIsSettlingAll(false);
            setSettleAllConfirm({ isOpen: false, staff: null });
        }
    };

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={onClose} />
            <div className="relative w-full max-w-4xl bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-300">

                {/* Header */}
                <div className="p-6 lg:p-8 border-b border-border-subtle flex items-center justify-between bg-surface-light/30">
                    <div className="flex items-center gap-4">
                        <div className="size-12 lg:size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner border border-primary/20">
                            <Wallet className="size-6 lg:size-7" />
                        </div>
                        <div>
                            <h2 className="text-xl lg:text-2xl font-black text-white uppercase tracking-tighter leading-tight">Cash Ledger</h2>
                            <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em]">Pending Handover Wallet</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-3 hover:bg-white/5 rounded-2xl transition-colors text-text-muted hover:text-white cursor-pointer">
                        <X size={24} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 lg:p-8 custom-scrollbar bg-dark/20">
                    {ledgerData.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 opacity-50 text-text-muted bg-surface rounded-3xl border border-dashed border-border-subtle">
                            <CheckCircle2 className="size-12 mb-3 text-green-500/50" />
                            <p className="text-[10px] font-black uppercase tracking-[0.3em]">All Payments Settled</p>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {ledgerData.map(st => (
                                <div key={st.uid || st.id} className="bg-surface-light/50 border border-border-subtle rounded-[2rem] overflow-hidden shadow-lg group hover:border-primary/20 transition-all duration-500">
                                    {/* Staff Bar */}
                                    <div className="px-6 py-5 border-b border-border-subtle bg-surface-light flex flex-col md:flex-row md:items-center justify-between gap-4">
                                        <div className="flex items-center gap-4">
                                            <div className="size-12 rounded-2xl bg-white/5 flex items-center justify-center text-text-muted group-hover:text-primary transition-colors border border-white/5">
                                                <User className="size-6" />
                                            </div>
                                            <div>
                                                <h3 className="text-lg font-black text-text-main uppercase tracking-tight leading-tight">
                                                    {st.displayName || st.name || 'Staff Member'}
                                                </h3>
                                                <span className="text-[9px] text-text-muted font-black uppercase tracking-widest">
                                                    {st.activeDebtOrders?.length || 0} Open Orders
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <span className="text-[8px] font-black text-text-muted uppercase tracking-widest block mb-0.5">Amount Due</span>
                                                <span className="text-2xl font-black leading-none text-primary tabular-nums">
                                                    Rs. {st.totalDue.toLocaleString()}
                                                </span>
                                            </div>
                                            {(role === 'superadmin' || role === 'admin' || role === 'manager') && (
                                                <button
                                                    onClick={() => setSettleAllConfirm({ isOpen: true, staff: st })}
                                                    className="px-5 py-2.5 bg-primary text-black rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20"
                                                >
                                                    Settle All
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Orders List */}
                                    <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {st.activeDebtOrders.map((order: any) => (
                                            <div key={order.id} className="bg-dark/20 border border-border-subtle rounded-2xl p-4 flex items-center justify-between gap-4 hover:border-primary/30 transition-all">
                                                <div className="flex items-center gap-4">
                                                    <div className="flex flex-col">
                                                        <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">ID</span>
                                                        <span className="text-xs font-black text-text-main">#{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
                                                    </div>
                                                    <ArrowRight className="size-3 text-text-muted/30" />
                                                    <div className="flex flex-col">
                                                        <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Amount</span>
                                                        <span className="text-xs font-black text-primary">Rs. {order.total?.toLocaleString()}</span>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-3">
                                                    <span className={`text-[8px] font-black uppercase px-2 py-1 rounded-lg border ${order.riderPaymentStatus === 'pending' ? 'bg-amber-500/10 text-amber-500 border-amber-500/10' : 'bg-primary/10 text-primary border-primary/10'}`}>
                                                        {order.riderPaymentStatus === 'pending' ? 'Transit' : 'Held'}
                                                    </span>
                                                    {(role === 'superadmin' || role === 'admin' || role === 'manager') && (
                                                        <button
                                                            onClick={() => onSettle(order.id)}
                                                            className="size-8 flex items-center justify-center bg-primary/10 hover:bg-primary text-primary hover:text-black rounded-lg transition-all cursor-pointer border border-primary/20"
                                                            title="Settle Order"
                                                        >
                                                            <CheckCircle2 className="size-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="p-6 border-t border-border-subtle bg-surface-light flex items-center justify-center gap-2">
                    <div className="size-1.5 bg-primary rounded-full animate-pulse" />
                    <span className="text-[10px] font-black text-text-muted uppercase tracking-[0.3em]">Live Ledger Feed Syncing</span>
                </div>
            </div>

            <ConfirmationModal
                isOpen={settleAllConfirm.isOpen}
                onClose={() => setSettleAllConfirm({ isOpen: false, staff: null })}
                onConfirm={handleSettleAll}
                title="Settle Handover?"
                message={`Mark Rs. ${settleAllConfirm.staff?.totalDue.toLocaleString()} as received from ${settleAllConfirm.staff?.displayName || 'this member'}?`}
                confirmText="Confirm Settlement"
                isLoading={isSettlingAll}
                variant="primary"
            />
        </div>
    );
};

export default WalletModal;
