
import { useState, useEffect } from 'react';
import { collection, query, where, orderBy, limit, startAfter, getDocs, getCountFromServer, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { X, Mail, Phone, MessageSquare, Calendar, MapPin, ShoppingBag, History, Crown, BookOpen } from 'lucide-react';
import OrderDetailsModal from '../orders/OrderDetailsModal';

interface CustomerDetailsModalProps {
    customer: any;
    onClose: () => void;
}

const PAGE_SIZE = 10;

export default function CustomerDetailsModal({ customer, onClose }: CustomerDetailsModalProps) {
    const [userOrders, setUserOrders] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [lastDoc, setLastDoc] = useState<any>(null);
    const [hasMore, setHasMore] = useState(false);
    const [totalCount, setTotalCount] = useState<number | null>(null);
    const [isFallbackMode, setIsFallbackMode] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore();

    const getTargetIp = () => {
        if (!mongoIp) return '127.0.0.1';
        const host = window.location.hostname;
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
        return isLocal ? '127.0.0.1' : mongoIp;
    };

    const normalizeMongoOrders = (orders: any[]) => {
        return orders.map((o: any) => ({
            ...o,
            createdAt: o.createdAt ? { seconds: Math.floor(new Date(o.createdAt).getTime() / 1000) } : null
        }));
    };

    useEffect(() => {
        if (!customer?.id) return;

        const fetchInitialData = async () => {
            setLoading(true);
            try {
                // --- SQLITE MODE ---
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    const rows = await sqliteService.query('SELECT id, data FROM orders');
                    const allUserOrders = rows.map((r: any) => ({ id: r.id, ...JSON.parse(r.data) }))
                        .filter((o: any) => o.uid === customer.id || (customer.phoneNumber && o.contactInfo?.phoneNumber === customer.phoneNumber))
                        .sort((a: any, b: any) => {
                            const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                            const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                            return dateB - dateA;
                        });

                    const sliced = allUserOrders.slice(0, PAGE_SIZE);
                    const normalized = sliced.map((o: any) => {
                        let sec = 0;
                        if (o.createdAt) {
                            if (typeof o.createdAt === 'string') sec = Math.floor(new Date(o.createdAt).getTime() / 1000);
                            else if (o.createdAt.seconds) sec = o.createdAt.seconds;
                            else if (o.createdAt.toDate) sec = Math.floor(o.createdAt.toDate().getTime() / 1000);
                            else sec = Math.floor(new Date(o.createdAt).getTime() / 1000);
                        }
                        return {
                            ...o,
                            createdAt: sec ? { seconds: sec } : null
                        };
                    });

                    setUserOrders(normalized);
                    setTotalCount(allUserOrders.length);
                    setHasMore(allUserOrders.length > PAGE_SIZE);
                    return;
                }

                // --- MONGO MODE ---
                if (isMongoLocalEnabled) {
                    const ip = getTargetIp();
                    const res = await fetch(`http://${ip}:3001/api/orders?uid=${customer.id}&limit=${PAGE_SIZE}`);
                    if (!res.ok) throw new Error('Local fetch failed');
                    const { data } = await res.json();
                    
                    const normalized = normalizeMongoOrders(data);
                    setUserOrders(normalized);
                    setTotalCount(customer.totalOrders || normalized.length);
                    setHasMore(data.length === PAGE_SIZE);
                    return;
                }

                // 1. Fetch Total Count
                const countQuery = query(collection(db, 'orders'), where('uid', '==', customer.id));
                const countSnap = await getCountFromServer(countQuery);
                const liveCount = countSnap.data().count;
                setTotalCount(liveCount);

                // 2. Fetch Orders with OrderBy
                const q = query(
                    collection(db, 'orders'),
                    where('uid', '==', customer.id),
                    orderBy('createdAt', 'desc'),
                    limit(PAGE_SIZE)
                );
                const snapshot = await getDocs(q);
                const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

                // Calculate live total spent if there's a discrepancy (optional but good for accuracy)
                // Since we only have 10 docs, we might need more to sync totalSpent accurately.
                // However, syncing totalOrders is the priority here.

                if (liveCount !== customer.totalOrders) {
                    console.log(`Syncing order count for ${customer.displayName}: ${customer.totalOrders} -> ${liveCount}`);
                    const userRef = doc(db, 'users', customer.id);

                    // Basic sync for count
                    await updateDoc(userRef, {
                        totalOrders: liveCount,
                        // If we wanted to sync totalSpent, we'd need to fetch all orders or use a sum aggregation
                    });
                }

                setUserOrders(docs);
                setLastDoc(snapshot.docs[snapshot.docs.length - 1]);
                setHasMore(snapshot.docs.length === PAGE_SIZE);
                setIsFallbackMode(false);
            } catch (err) {
                console.warn("Retrying with fallback query (No OrderBy)...", err);
                setIsFallbackMode(true);
                try {
                    const qBasic = query(
                        collection(db, 'orders'),
                        where('uid', '==', customer.id),
                        limit(PAGE_SIZE)
                    );
                    const snapshot = await getDocs(qBasic);
                    const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                    setUserOrders(docs.sort((a: any, b: any) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
                    setLastDoc(snapshot.docs[snapshot.docs.length - 1]);
                    setHasMore(snapshot.docs.length === PAGE_SIZE);
                } catch (fallbackErr) {
                    console.error("Critical fetch error:", fallbackErr);
                }
            } finally {
                setLoading(false);
            }
        };

        fetchInitialData();
    }, [customer?.id, customer.totalOrders, isSqliteLocalEnabled]);

    const loadMore = async () => {
        if (loading || !hasMore) return;
        if (!isMongoLocalEnabled && !isSqliteLocalEnabled && !lastDoc) return;

        setLoading(true);
        try {
            // --- SQLITE MODE ---
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();

                const rows = await sqliteService.query('SELECT id, data FROM orders');
                const allUserOrders = rows.map((r: any) => ({ id: r.id, ...JSON.parse(r.data) }))
                    .filter((o: any) => o.uid === customer.id || (customer.phoneNumber && o.contactInfo?.phoneNumber === customer.phoneNumber))
                    .sort((a: any, b: any) => {
                        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                        return dateB - dateA;
                    });

                const skip = userOrders.length;
                const sliced = allUserOrders.slice(skip, skip + PAGE_SIZE);
                const normalized = sliced.map((o: any) => {
                    let sec = 0;
                    if (o.createdAt) {
                        if (typeof o.createdAt === 'string') sec = Math.floor(new Date(o.createdAt).getTime() / 1000);
                        else if (o.createdAt.seconds) sec = o.createdAt.seconds;
                        else if (o.createdAt.toDate) sec = Math.floor(o.createdAt.toDate().getTime() / 1000);
                        else sec = Math.floor(new Date(o.createdAt).getTime() / 1000);
                    }
                    return {
                        ...o,
                        createdAt: sec ? { seconds: sec } : null
                    };
                });

                setUserOrders(prev => [...prev, ...normalized]);
                setHasMore(allUserOrders.length > skip + PAGE_SIZE);
                return;
            }

            // --- MONGO MODE ---
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const skip = userOrders.length;
                const res = await fetch(`http://${ip}:3001/api/orders?uid=${customer.id}&limit=${PAGE_SIZE}&skip=${skip}`);
                if (!res.ok) throw new Error('Local load more failed');
                const { data } = await res.json();
                
                const normalized = normalizeMongoOrders(data);
                setUserOrders(prev => [...prev, ...normalized]);
                setHasMore(data.length === PAGE_SIZE);
                return;
            }

            let q;
            if (isFallbackMode) {
                // In fallback mode, we don't use orderBy to avoid index requirement
                q = query(
                    collection(db, 'orders'),
                    where('uid', '==', customer.id),
                    startAfter(lastDoc),
                    limit(PAGE_SIZE)
                );
            } else {
                q = query(
                    collection(db, 'orders'),
                    where('uid', '==', customer.id),
                    orderBy('createdAt', 'desc'),
                    startAfter(lastDoc),
                    limit(PAGE_SIZE)
                );
            }

            const snapshot = await getDocs(q);
            const newOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

            setUserOrders(prev => {
                const combined = [...prev, ...newOrders];
                if (isFallbackMode) {
                    return combined.sort((a: any, b: any) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
                }
                return combined;
            });

            setLastDoc(snapshot.docs[snapshot.docs.length - 1]);
            setHasMore(snapshot.docs.length === PAGE_SIZE);
        } catch (err) {
            console.error("Error loading more:", err);
            setHasMore(false);
        } finally {
            setLoading(false);
        }
    };

    if (!customer) return null;

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/80 backdrop-blur-sm" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-4xl rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="p-5 sm:p-8 border-b border-border-subtle flex justify-between items-center bg-surface-light shrink-0">
                    <div className="flex items-center gap-4">
                        <div className="relative">
                            {customer.photoURL ? (
                                <img src={customer.photoURL} alt="" className="size-12 sm:size-14 rounded-2xl border border-border-subtle object-cover" />
                            ) : (
                                <div className="size-12 sm:size-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black text-xl">
                                    {customer.displayName?.[0] || '?'}
                                </div>
                            )}
                            {customer.statusType === 'vip' && (
                                <div className="absolute -top-1 -right-1 size-5 bg-primary rounded-full border-2 border-surface flex items-center justify-center">
                                    <Crown size={10} className="text-black fill-black" />
                                </div>
                            )}
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-lg sm:text-2xl font-black text-text-main flex items-center gap-2 uppercase tracking-tighter truncate">
                                {customer.displayName || 'Anonymous Customer'}
                            </h2>
                            <div className="flex items-center gap-2 mt-1">
                                <span className={`text-[8px] px-2 py-0.5 rounded-lg border uppercase font-black tracking-widest ${customer.statusType === 'vip' ? 'bg-primary/10 border-primary/20 text-primary' :
                                    customer.statusType === 'blocked' ? 'bg-red-500/10 border-red-500/20 text-red-500' :
                                        'bg-surface-light border-border-subtle text-text-muted'
                                    }`}>
                                    {customer.status}
                                </span>
                                <p className="text-text-muted text-[8px] font-black uppercase tracking-widest hidden sm:block">ID: {customer.id.slice(-8)}</p>
                            </div>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                <div className="overflow-y-auto no-scrollbar p-5 sm:p-8 flex-1">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* Summary Column */}
                        <div className="space-y-6 sm:space-y-8">
                            <section>
                                <h3 className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                                    <span className="size-1.5 rounded-full bg-primary"></span>
                                    Contact Profile
                                </h3>
                                <div className="bg-surface-light rounded-[2rem] p-5 border border-border-subtle space-y-5">
                                    <div className="flex flex-col gap-1.5">
                                        <p className="text-[8px] text-text-muted uppercase font-black tracking-widest">Email Address</p>
                                        <div className="flex items-center gap-3 text-xs sm:text-sm text-text-main font-bold truncate">
                                            <Mail size={14} className="text-text-muted" />
                                            {customer.email || 'Not Provided / No Email'}
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                        <p className="text-[8px] text-text-muted uppercase font-black tracking-widest">Phone Number</p>
                                        <div className="flex items-center gap-3 text-xs sm:text-sm text-text-main font-black tracking-widest">
                                            <Phone size={14} className="text-text-muted" />
                                            {customer.phoneNumber || 'N/A'}
                                        </div>
                                    </div>
                                    {customer.whatsappNumber && (
                                        <div className="flex flex-col gap-1.5">
                                            <p className="text-[8px] text-text-muted uppercase font-black tracking-widest">WhatsApp Number</p>
                                            <div className="flex items-center gap-3 text-xs sm:text-sm text-text-main font-black tracking-widest">
                                                <MessageSquare size={14} className="text-text-muted" />
                                                {customer.whatsappNumber}
                                            </div>
                                        </div>
                                    )}
                                    <div className="flex flex-col gap-1.5">
                                        <p className="text-[8px] text-text-muted uppercase font-black tracking-widest">Joined Date</p>
                                        <div className="flex items-center gap-3 text-xs sm:text-sm text-text-main font-bold">
                                            <Calendar size={14} className="text-text-muted" />
                                            {customer.createdAt?.seconds ? new Date(customer.createdAt.seconds * 1000).toLocaleDateString() : 'Date Not Available'}
                                        </div>
                                    </div>

                                    {/* Ledger Info */}
                                    {customer.isLedgerEnabled && (
                                        <div className="pt-4 mt-4 border-t border-border-subtle flex flex-col gap-2">
                                            <p className="text-[8px] text-blue-500 uppercase font-black tracking-widest flex items-center gap-2">
                                                <BookOpen size={10} />
                                                Khata / Ledger Balance
                                            </p>
                                            <p className="text-[10px] text-text-muted font-black uppercase tracking-widest mb-1 leading-none">Total Outstanding</p>
                                            <h4 className="text-2xl font-black text-blue-500 tracking-tighter">{customer.ledgerBalance?.toFixed(0) || 0}</h4>
                                            {customer.ledgerBalance > 0 && (
                                                <span className="text-[8px] font-black text-text-muted uppercase tracking-widest opacity-60">Collect Payment</span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </section>

                            <section>
                                <h3 className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
                                    <span className="size-1.5 rounded-full bg-text-muted"></span>
                                    Saved Addresses
                                </h3>
                                <div className="space-y-3">
                                    {customer.addresses?.length > 0 ? (
                                        customer.addresses.map((addr: any) => (
                                            <div key={addr.id} className="bg-surface-light rounded-2xl p-4 border border-border-subtle group hover:border-primary/20 transition-all">
                                                <p className="text-[8px] text-primary uppercase font-black mb-1.5 tracking-widest flex items-center gap-2">
                                                    <MapPin size={10} />
                                                    {addr.label}
                                                </p>
                                                <p className="text-[11px] text-text-muted leading-relaxed font-bold uppercase tracking-tight">{addr.address}</p>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="p-4 bg-surface-light rounded-2xl border border-border-subtle border-dashed text-center">
                                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest">No addresses saved</p>
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>

                        {/* Order History Column */}
                        <div className="lg:col-span-2 space-y-6 sm:space-y-8">
                            <section>
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-2">
                                        <span className="size-1.5 rounded-full bg-primary"></span>
                                        Order History
                                    </h3>
                                    <div className="flex items-center gap-2">
                                        {loading && <div className="size-3 border-2 border-primary/20 border-t-primary rounded-full animate-spin"></div>}
                                        <div className="flex flex-col items-end">
                                            <span className="text-[9px] text-text-main font-black uppercase tracking-widest bg-primary/20 px-2 py-0.5 rounded-md border border-primary/20">
                                                {totalCount !== null ? `${totalCount} Total Orders` : 'Counting Orders...'}
                                            </span>
                                            <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest mt-0.5">Showing: {userOrders.length}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    {userOrders.length > 0 ? (
                                        userOrders.map((order: any) => (
                                            <div key={order.id} onClick={() => setSelectedOrder(order)} className="flex items-center justify-between bg-surface-light p-4 sm:p-5 rounded-2xl border border-border-subtle hover:border-primary/20 transition-all group animate-in slide-in-from-top-2 duration-300 cursor-pointer">
                                                <div className="flex items-center gap-4">
                                                    <div className={`size-10 sm:size-12 rounded-xl flex items-center justify-center font-black text-[10px] border ${order.status === 'completed' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                                        order.status === 'pending' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                                                            'bg-red-500/10 text-red-500 border-red-500/20'
                                                        }`}>
                                                        #{order.orderNumber || order.id.slice(-3).toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <p className="text-xs sm:text-sm text-text-main font-black uppercase tracking-tight">{new Date(order.createdAt?.seconds * 1000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                                                        <p className="text-[8px] sm:text-[9px] text-text-muted uppercase font-black tracking-widest mt-0.5">{order.items?.length || 0} Items • {order.deliveryMethod}</p>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-xs sm:text-sm text-text-main font-black italic tracking-tighter">{order.total?.toFixed(0)}</p>
                                                    <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest leading-none mt-1">{order.status}</p>
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        !loading && (
                                            <div className="py-16 text-center bg-surface-light rounded-[2.5rem] border border-border-subtle border-dashed">
                                                <ShoppingBag size={48} className="text-text-muted mb-3 mx-auto" />
                                                <p className="text-[10px] text-text-muted font-black uppercase tracking-[0.2em]">No order history found</p>
                                            </div>
                                        )
                                    )}

                                    {hasMore && (
                                        <div className="pt-6 pb-2 flex justify-center">
                                            <button
                                                onClick={loadMore}
                                                disabled={loading}
                                                className="w-full sm:w-auto px-8 py-3 bg-surface-light border border-border-subtle rounded-2xl text-[10px] font-black text-text-muted uppercase tracking-widest hover:bg-surface-lighter hover:border-primary/30 transition-all cursor-pointer flex items-center justify-center gap-3 disabled:opacity-50"
                                            >
                                                {loading ? (
                                                    <div className="size-3 border-2 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                                                ) : (
                                                    <History size={16} />
                                                )}
                                                Load More Orders
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-5 sm:p-8 bg-surface-light border-t border-border-subtle flex justify-end shrink-0">
                    <button onClick={onClose} className="w-full sm:w-auto px-10 py-4 bg-primary text-black font-black uppercase tracking-widest rounded-full hover:scale-105 active:scale-95 transition-all text-sm cursor-pointer shadow-xl shadow-primary/20">
                        Close Profile
                    </button>
                </div>
            </div>

            {selectedOrder && (
                <OrderDetailsModal
                    order={selectedOrder}
                    onClose={() => setSelectedOrder(null)}
                />
            )}
        </div>
    );
}
