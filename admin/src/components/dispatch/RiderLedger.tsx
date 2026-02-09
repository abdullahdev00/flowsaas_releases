import React, { useState } from 'react';
import { Wallet, User, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ConfirmationModal from '../ui/ConfirmationModal';

interface RiderLedgerProps {
    orders: any[];
    riders: any[];
    onSettle: (orderId: string) => Promise<void>;
}

export const RiderLedger: React.FC<RiderLedgerProps> = ({ orders, riders, onSettle }) => {
    const { role, user } = useAuth();
    const [settleAllConfirm, setSettleAllConfirm] = useState<{ isOpen: boolean, rider: any | null }>({
        isOpen: false,
        rider: null
    });
    const [isSettlingAll, setIsSettlingAll] = useState(false);

    // Group orders by rider - DEEP SYNC (Admin + Staff View)
    const ledgerData = riders.map(rider => {
        const rName = (rider.displayName || rider.name || '').toLowerCase();
        const rEmail = (rider.email || '').toLowerCase();
        const rUid = rider.uid || rider.id;

        const riderOrders = orders.filter(o => {
            // 1. Match by Unique ID (Manual Claims)
            const matchesId = rUid && o.riderId === rUid;
            // 2. Match by Email (Admin Assignments)
            const matchesEmail = rEmail && o.riderId?.toLowerCase() === rEmail;
            // 3. Match by Name (Fallback for legacy/manual sync)
            const matchesName = rName && o.riderName?.toLowerCase() === rName;

            return matchesId || matchesEmail || matchesName;
        });

        // Only active debt (In Transit or Collected) AND Unpaid orders (Excluding Khata)
        const activeDebtOrders = riderOrders.filter(o =>
            (o.riderPaymentStatus === 'collected' || o.riderPaymentStatus === 'pending') &&
            o.paymentStatus !== 'paid' &&
            o.paymentStatus !== 'ledger' &&
            o.paymentMethod !== 'ledger'
        );

        const totalDue = activeDebtOrders.reduce((sum, o) => sum + (o.total || 0), 0);

        return {
            ...rider,
            activeDebtOrders,
            totalDue
        };
    }).filter(r => {
        // ADMIN/MANAGER see all riders with active debt
        if (role === 'superadmin' || role === 'admin' || role === 'manager') {
            return r.totalDue > 0;
        }
        // STAFF/RIDER: Always show their own wallet (Match by Email or UID)
        const myEmail = user?.email;
        const myUid = user?.uid;
        const riderId = r.uid || r.id;
        return (riderId === myEmail || riderId === myUid);
    });

    const handleSettleAll = async () => {
        if (!settleAllConfirm.rider) return;
        setIsSettlingAll(true);
        try {
            // Settle each order sequentially
            for (const order of settleAllConfirm.rider.activeDebtOrders) {
                await onSettle(order.id);
            }
        } finally {
            setIsSettlingAll(false);
            setSettleAllConfirm({ isOpen: false, rider: null });
        }
    };

    return (
        <div className="w-full max-w-[1400px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-500">
            {ledgerData.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 opacity-50 text-text-muted bg-surface border border-dashed border-border-subtle rounded-2xl">
                    <Wallet className="size-12 mb-3 text-text-muted" />
                    <p className="text-[10px] font-black uppercase tracking-[0.3em]">All Cash Settled</p>
                </div>
            ) : (
                <div className="flex flex-col gap-6">
                    {ledgerData.map(rider => (
                        <div key={rider.id || rider.uid} className="bg-surface border border-border-subtle rounded-3xl overflow-hidden shadow-xl flex flex-col group transition-all duration-500 hover:border-orange-500/20 w-full">
                            {/* Rider Summary Header - Professional & Compact */}
                            <div className="px-6 py-5 bg-surface-lighter/40 border-b border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <div className="size-12 rounded-2xl bg-orange-500/10 flex items-center justify-center text-orange-500 border border-orange-500/20 shadow-inner shrink-0">
                                        <User className="size-6" />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-xl font-black text-text-main uppercase tracking-tight truncate leading-tight">
                                            {rider.displayName || rider.name || (rider.email && rider.email.split('@')[0]) || 'Staff Member'}
                                        </h3>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-[10px] text-text-muted font-black uppercase tracking-widest">
                                                {rider.activeDebtOrders?.length || 0} Orders
                                            </span>
                                            <span className="size-1.5 bg-orange-500 rounded-full"></span>
                                            <span className="text-[10px] text-text-muted font-bold uppercase tracking-tight">
                                                {rider.email || 'No Email'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-6">
                                    <div className="flex flex-col md:items-end">
                                        <span className="text-[9px] font-black text-text-muted uppercase tracking-widest block mb-0.5">Balance Due</span>
                                        <span className="text-2xl font-black leading-none text-orange-500 tabular-nums">
                                            Rs. {rider.totalDue.toLocaleString()}
                                        </span>
                                    </div>
                                    {(role === 'superadmin' || role === 'admin' || role === 'manager') && (
                                        <button
                                            onClick={() => setSettleAllConfirm({ isOpen: true, rider })}
                                            className="px-4 py-2.5 bg-orange-500/10 hover:bg-orange-500 text-orange-500 hover:text-white border border-orange-500/20 rounded-xl transition-all text-[10px] font-black uppercase tracking-wider cursor-pointer"
                                        >
                                            Settle All
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Order List - Compact Grid */}
                            <div className="p-4 md:p-6 bg-surface-lighter/5">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                    {rider.activeDebtOrders.map((order: any) => (
                                        <div key={order.id} className="bg-surface border border-border-subtle rounded-2xl p-4 flex items-center justify-between gap-4 hover:border-orange-500/30 transition-all shadow-sm">
                                            <div className="flex items-center gap-4">
                                                <div className="flex flex-col">
                                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Order ID</span>
                                                    <span className="text-xs font-black text-text-main">#{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
                                                </div>
                                                <ArrowRight className="size-3 text-text-muted/30" />
                                                <div className="flex flex-col">
                                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Amount</span>
                                                    <span className="text-xs font-black text-primary">Rs. {order.total.toLocaleString()}</span>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-4">
                                                <div className={`text-[9px] font-black uppercase px-2 py-1 rounded-lg border ${order.riderPaymentStatus === 'pending' ? 'bg-blue-500/10 text-blue-500 border-blue-500/10' : 'bg-orange-500/10 text-orange-500 border-orange-500/10'}`}>
                                                    {order.riderPaymentStatus === 'pending' ? 'Transit' : 'Cash'}
                                                </div>

                                                {(role === 'superadmin' || role === 'admin' || role === 'manager') && (
                                                    <button
                                                        onClick={() => onSettle(order.id)}
                                                        className="size-8 flex items-center justify-center bg-orange-500/10 hover:bg-orange-500 text-orange-500 hover:text-white rounded-lg transition-all cursor-pointer border border-orange-500/20"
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

                            <div className="px-6 py-3 border-t border-border-subtle bg-surface-lighter/10 flex justify-between items-center text-[8px] font-black text-text-muted/30 uppercase tracking-[0.2em]">
                                <span>Security Hash: {rider.id?.slice(0, 8)}</span>
                                <span>Audit Trail Locked</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <ConfirmationModal
                isOpen={settleAllConfirm.isOpen}
                onClose={() => setSettleAllConfirm({ isOpen: false, rider: null })}
                onConfirm={handleSettleAll}
                title="Settle Entire Wallet?"
                message={`Are you sure you want to settle ALL orders for ${settleAllConfirm.rider?.displayName || 'this staff'}? This will mark Rs. ${settleAllConfirm.rider?.totalDue.toLocaleString()} as received.`}
                confirmText="Yes, Settle All"
                isLoading={isSettlingAll}
                variant="primary"
            />
        </div>
    );
};

