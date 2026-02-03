import { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { useUserProfileStore } from '../../../store/useUserProfileStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { BookOpen, History, ListFilter, CreditCard, Calendar, CheckCircle, Clock } from 'lucide-react';

export default function LedgerInfo({ isVisible = true }: { isVisible?: boolean }) {
    const { profile } = useUserProfileStore();
    const { user } = useAuthStore();
    const [unpaidOrders, setUnpaidOrders] = useState<any[]>([]);
    const [settlements, setSettlements] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState<'orders' | 'history'>('orders');
    const [dataFetched, setDataFetched] = useState({ orders: false, history: false });

    // Fetch orders when section becomes visible
    useEffect(() => {
        if (!user?.uid || !profile?.isLedgerEnabled || !isVisible || dataFetched.orders) return;

        const fetchOrders = async () => {
            setLoading(true);
            try {
                console.log("LedgerInfo: Fetching orders for:", user.uid);
                const ordersQuery = query(
                    collection(db, 'orders'),
                    where('uid', '==', user.uid)
                );
                const ordersSnap = await getDocs(ordersQuery);
                const allUserOrders = ordersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

                const ledgerOrders = allUserOrders
                    .filter((o: any) => o.paymentMethod === 'ledger' && o.paymentStatus === 'ledger')
                    .sort((a: any, b: any) => {
                        const dateA = a.createdAt?.seconds || 0;
                        const dateB = b.createdAt?.seconds || 0;
                        return dateB - dateA;
                    });

                setUnpaidOrders(ledgerOrders);
                setDataFetched(prev => ({ ...prev, orders: true }));
            } catch (err) {
                console.error("LedgerInfo: Error fetching unpaid orders:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchOrders();
    }, [user?.uid, profile?.isLedgerEnabled, isVisible, dataFetched.orders]);

    // Fetch settlements when history tab is clicked
    useEffect(() => {
        if (!user?.uid || activeTab !== 'history' || dataFetched.history) return;

        const fetchHistory = async () => {
            setLoading(true);
            try {
                console.log("LedgerInfo: Fetching settlements for:", user.uid);
                const settlementsQuery = query(
                    collection(db, 'ledger_settlements'),
                    where('customerId', '==', user.uid)
                );
                const settlementsSnap = await getDocs(settlementsQuery);
                const allSettlements = settlementsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

                const sortedSettlements = allSettlements.sort((a: any, b: any) => {
                    const dateA = a.at?.seconds || 0;
                    const dateB = b.at?.seconds || 0;
                    return dateB - dateA;
                });

                setSettlements(sortedSettlements);
                setDataFetched(prev => ({ ...prev, history: true }));
            } catch (err) {
                console.error("LedgerInfo: Error fetching settlements:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchHistory();
    }, [user?.uid, activeTab, dataFetched.history]);

    if (!profile?.isLedgerEnabled) return null;

    const totalSettledAmount = settlements.reduce((sum, s) => sum + (s.amount || 0), 0);

    return (
        <section className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex flex-col sm:flex-row items-center justify-between border-b border-dark/10 pb-4 mb-2 gap-4 text-center sm:text-left">
                <div className="flex flex-col gap-1">
                    <h3 className="text-xl font-bold text-main flex items-center gap-2 justify-center sm:justify-start uppercase tracking-tighter">
                        <BookOpen className="text-primary" />
                        Account Statement
                    </h3>
                    <p className="text-[10px] text-muted font-black uppercase tracking-widest">Verified khata records & loyalty credit</p>
                </div>

                <div className="flex items-center gap-4 bg-darker p-4 rounded-2xl border border-dark/10 shadow-inner">
                    <div className="text-right">
                        <p className="text-[8px] text-muted font-black uppercase tracking-widest leading-none mb-1.5 opacity-60">Payable Balance</p>
                        <p className="text-2xl font-black text-main tracking-tighter italic">{profile.ledgerBalance?.toFixed(0) || 0}</p>
                    </div>
                    <div className="size-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary border border-primary/20 shadow-lg shadow-primary/5">
                        <CreditCard size={22} />
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="bg-darker rounded-[2rem] p-6 border border-dark/10 flex flex-col items-center justify-center text-center gap-2 group hover:border-primary/20 transition-all shadow-sm">
                    <div className="size-12 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500 mb-2">
                        <Clock size={24} />
                    </div>
                    <div>
                        <p className="text-[9px] text-muted font-black uppercase tracking-widest mb-1">Unpaid Orders</p>
                        <h4 className="text-2xl font-black text-main">{unpaidOrders.length}</h4>
                        <p className="text-[8px] text-muted font-bold uppercase mt-1 italic tracking-tight">Active Pending Duels</p>
                    </div>
                </div>

                <div className="bg-darker rounded-[2rem] p-6 border border-dark/10 flex flex-col items-center justify-center text-center gap-2 group hover:border-primary/20 transition-all shadow-sm">
                    <div className="size-12 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-500 mb-2">
                        <CheckCircle size={24} />
                    </div>
                    <div>
                        <p className="text-[9px] text-muted font-black uppercase tracking-widest mb-1">Total Clearances</p>
                        <h4 className="text-2xl font-black text-main">{settlements.length}</h4>
                        <p className="text-[8px] text-muted font-bold uppercase mt-1 italic tracking-tight">Lifetime Transactions</p>
                    </div>
                </div>

                <div className="bg-darker rounded-[2rem] p-6 border border-dark/10 flex flex-col items-center justify-center text-center gap-2 group hover:border-primary/20 transition-all md:col-span-2 lg:col-span-1 shadow-sm">
                    <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mb-2">
                        <History size={24} />
                    </div>
                    <div>
                        <p className="text-[9px] text-muted font-black uppercase tracking-widest mb-1">Lifetime Payments</p>
                        <h4 className="text-2xl font-black text-primary italic">{totalSettledAmount.toFixed(0)}</h4>
                        <p className="text-[8px] text-muted font-bold uppercase mt-1 italic tracking-tight">Overall Settled</p>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="bg-darker p-1.5 rounded-2xl border border-dark/10 flex self-center sm:self-start shadow-inner">
                <button
                    onClick={() => setActiveTab('orders')}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${activeTab === 'orders' ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-muted hover:text-main'}`}
                >
                    <ListFilter size={14} />
                    Pending
                    {unpaidOrders.length > 0 && (
                        <span className={`ml-1 px-1.5 rounded-full text-[8px] ${activeTab === 'orders' ? 'bg-white/20' : 'bg-primary/10 text-primary'}`}>
                            {unpaidOrders.length}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => setActiveTab('history')}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${activeTab === 'history' ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-muted hover:text-main'}`}
                >
                    <History size={14} />
                    History
                    {settlements.length > 0 && (
                        <span className={`ml-1 px-1.5 rounded-full text-[8px] ${activeTab === 'history' ? 'bg-white/20' : 'bg-primary/10 text-primary'}`}>
                            {settlements.length}
                        </span>
                    )}
                </button>
            </div>

            <div className="bg-darker rounded-[2.5rem] border border-dark/10 overflow-hidden shadow-2xl min-h-[300px]">
                {loading ? (
                    <div className="py-20 flex flex-col items-center justify-center gap-4">
                        <div className="size-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted">Synchronizing Ledger...</p>
                    </div>
                ) : (
                    <div className="divide-y divide-dark/5">
                        {activeTab === 'orders' ? (
                            unpaidOrders.length > 0 ? (
                                unpaidOrders.map((order) => (
                                    <div key={order.id} className="p-6 hover:bg-dark/20 transition-colors flex items-center justify-between group animate-in slide-in-from-right-4 duration-300">
                                        <div className="flex items-center gap-5">
                                            <div className="size-12 rounded-2xl bg-dark/40 border border-dark/10 flex items-center justify-center font-black text-[10px] text-muted group-hover:text-primary transition-colors">
                                                #{order.orderNumber || order.id.slice(-6).toUpperCase()}
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-black text-main uppercase tracking-tight">{new Date(order.createdAt?.seconds * 1000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                                    <span className="text-[7px] px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-500 border border-orange-500/20 uppercase font-black tracking-widest">Unpaid</span>
                                                </div>
                                                <p className="text-[9px] text-muted font-bold uppercase tracking-widest mt-1 opacity-70 group-hover:opacity-100">{order.items?.length || 0} Items • {order.deliveryMethod}</p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-lg font-black text-main group-hover:text-primary transition-colors italic tracking-tighter">{order.total?.toFixed(0)}</p>
                                            <div className="flex items-center gap-1 justify-end mt-1 text-[8px] font-black uppercase tracking-widest text-muted">
                                                <Calendar size={10} />
                                                Verified
                                            </div>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="py-24 text-center">
                                    <div className="size-16 bg-dark/40 rounded-full flex items-center justify-center mx-auto mb-4 border border-dark/10 grayscale opacity-30">
                                        <CheckCircle size={32} />
                                    </div>
                                    <p className="text-xs font-black uppercase tracking-widest text-muted">No Outstanding Ledger Assets</p>
                                    <p className="text-[9px] text-muted/50 font-medium mt-2">All your khata orders are fully settled.</p>
                                </div>
                            )
                        ) : (
                            settlements.length > 0 ? (
                                settlements.map((settlement) => (
                                    <div key={settlement.id} className="p-6 hover:bg-dark/20 transition-colors flex items-center justify-between group animate-in slide-in-from-right-4 duration-300">
                                        <div className="flex items-center gap-5">
                                            <div className="size-12 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-500">
                                                <CheckCircle size={24} />
                                            </div>
                                            <div>
                                                <p className="text-sm font-black text-main uppercase tracking-tight">Ledger Clearance</p>
                                                <p className="text-[9px] text-muted font-bold uppercase tracking-widest mt-1 opacity-70 group-hover:opacity-100">
                                                    {new Date(settlement.at?.seconds * 1000).toLocaleDateString()} • {new Date(settlement.at?.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-lg font-black text-green-500 italic tracking-tighter">-{settlement.amount?.toFixed(0)}</p>
                                            <p className="text-[8px] font-black uppercase tracking-widest text-muted mt-1">Managed by {settlement.settledBy?.name || 'Staff'}</p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="py-24 text-center">
                                    <div className="size-16 bg-dark/40 rounded-full flex items-center justify-center mx-auto mb-4 border border-dark/10 grayscale opacity-30">
                                        <History size={32} />
                                    </div>
                                    <p className="text-xs font-black uppercase tracking-widest text-muted">No Settlement History Found</p>
                                    <p className="text-[9px] text-muted/50 font-medium mt-2">Manual payments or order clearances will appear here.</p>
                                </div>
                            )
                        )}
                    </div>
                )}
            </div>

            <div className="bg-primary/5 border border-primary/10 rounded-2xl p-4 flex items-start gap-4">
                <div className="size-8 rounded-full bg-primary/20 flex items-center justify-center text-primary shrink-0 mt-0.5">
                    <BookOpen size={16} />
                </div>
                <div className="space-y-1">
                    <p className="text-xs font-black text-primary uppercase tracking-widest">System Protocol</p>
                    <p className="text-[10px] text-muted leading-relaxed font-medium">To settle your outstanding balance, please visit our restaurant or contact the management. Once a payment is verified by our staff, it will appear here in your audit logs automatically.</p>
                </div>
            </div>
        </section>
    );
}
