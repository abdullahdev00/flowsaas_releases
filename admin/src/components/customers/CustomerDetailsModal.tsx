import { useState, useEffect } from 'react';
import { collection, query, where, orderBy, limit, startAfter, getDocs, getCountFromServer, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { X, Mail, Phone, MessageSquare, Calendar, MapPin, ShoppingBag, History, Crown, BookOpen } from 'lucide-react';
import OrderDetailsModal from '../orders/OrderDetailsModal';
import { isTauriEnvironment } from '../../utils/tauriUtils';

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
                // --- TAURI DESKTOP MODE ---
                if (isTauriEnvironment()) {
                    const { mongoService } = await import('../../services/mongoService');
                    const ordersList = await mongoService.find('orders', {
                        $or: [
                            { uid: customer.id },
                            { 'contactInfo.phoneNumber': customer.phoneNumber }
                        ]
                    }, PAGE_SIZE);

                    const normalized = ordersList.map((o: any) => {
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
                    setTotalCount(customer.totalOrders || ordersList.length);
                    setHasMore(ordersList.length === PAGE_SIZE);
                    setLoading(false);
                    return;
                }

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

                if (liveCount !== customer.totalOrders) {
                    console.log(`Syncing order count for ${customer.displayName}: ${customer.totalOrders} -> ${liveCount}`);
                    const userRef = doc(db, 'users', customer.id);

                    await updateDoc(userRef, {
                        totalOrders: liveCount,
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
        if (!isMongoLocalEnabled && !isSqliteLocalEnabled && !isTauriEnvironment() && !lastDoc) return;

        setLoading(true);
        try {
            // --- TAURI DESKTOP MODE ---
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../../services/mongoService');
                const currentCount = userOrders.length;
                const ordersList = await mongoService.find('orders', {
                    $or: [
                        { uid: customer.id },
                        { 'contactInfo.phoneNumber': customer.phoneNumber }
                    ]
                }, currentCount + PAGE_SIZE);

                const normalized = ordersList.map((o: any) => {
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
                setHasMore(ordersList.length === currentCount + PAGE_SIZE);
                setLoading(false);
                return;
            }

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

            <div className="relative bg-surface border border-border-subtle w-full max-w-4xl rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
                {/* Header - Compact */}
                <div className="p-3.5 sm:p-4 px-5 sm:px-6 border-b border-border-subtle flex justify-between items-center bg-surface-light shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="relative">
                            {customer.photoURL ? (
                                <img src={customer.photoURL} alt="" className="size-9 sm:size-10 rounded-xl border border-border-subtle object-cover" />
                            ) : (
                                <div className="size-9 sm:size-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black text-sm sm:text-base">
                                    {customer.displayName?.[0] || '?'}
                                </div>
                            )}
                            {customer.statusType === 'vip' && (
                                <div className="absolute -top-1 -right-1 size-4 bg-primary rounded-full border-2 border-surface flex items-center justify-center">
                                    <Crown size={8} className="text-black fill-black" />
                                </div>
                            )}
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-sm sm:text-base font-black text-text-main flex items-center gap-2 uppercase tracking-tight truncate">
                                {customer.displayName || 'Anonymous Customer'}
                            </h2>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className={`text-[7px] px-1.5 py-0.5 rounded-md border uppercase font-black tracking-widest ${customer.statusType === 'vip' ? 'bg-primary/10 border-primary/20 text-primary' :
                                    customer.statusType === 'blocked' ? 'bg-red-500/10 border-red-500/20 text-red-500' :
                                        'bg-surface-light border-border-subtle text-text-muted'
                                    }`}>
                                    {customer.status || 'Active'}
                                </span>
                                <p className="text-text-muted text-[8px] font-black uppercase tracking-widest hidden sm:block">ID: {customer.id?.slice(-8)}</p>
                            </div>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-8 rounded-xl flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer" title="Close">
                        <X size={16} />
                    </button>
                </div>

                <div className="overflow-y-auto no-scrollbar p-4 sm:p-6 flex-1">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Summary Column */}
                        <div className="space-y-5 sm:space-y-6">
                            <section>
                                <h3 className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mb-3 flex items-center gap-2">
                                    <span className="size-1.5 rounded-full bg-primary"></span>
                                    Contact Profile
                                </h3>
                                <div className="bg-surface-light rounded-2xl p-4 border border-border-subtle space-y-4">
                                    <div className="flex flex-col gap-1">
                                        <p className="text-[8px] text-text-muted uppercase font-black tracking-widest">Email Address</p>
                                        <div className="flex items-center gap-2.5 text-xs text-text-main font-bold truncate">
                                            <Mail size={13} className="text-text-muted shrink-0" />
                                            <span className="truncate">{customer.email || 'Not Provided / No Email'}</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <p className="text-[8px] text-text-muted uppercase font-black tracking-widest">Phone Number</p>
                                        <div className="flex items-center gap-2.5 text-xs text-text-main font-black tracking-widest">
                                            <Phone size={13} className="text-text-muted shrink-0" />
                                            {customer.phoneNumber || 'N/A'}
                                        </div>
                                    </div>
                                    {customer.whatsappNumber && (
                                        <div className="flex flex-col gap-1">
                                            <p className="text-[8px] text-text-muted uppercase font-black tracking-widest">WhatsApp Number</p>
                                            <div className="flex items-center gap-2.5 text-xs text-text-main font-black tracking-widest">
                                                <MessageSquare size={13} className="text-text-muted shrink-0" />
                                                {customer.whatsappNumber}
                                            </div>
                                        </div>
                                    )}
                                    <div className="flex flex-col gap-1">
                                        <p className="text-[8px] text-text-muted uppercase font-black tracking-widest">Joined Date</p>
                                        <div className="flex items-center gap-2.5 text-xs text-text-main font-bold">
                                            <Calendar size={13} className="text-text-muted shrink-0" />
                                            {customer.createdAt?.seconds ? new Date(customer.createdAt.seconds * 1000).toLocaleDateString() : 'Date Not Available'}
                                        </div>
                                    </div>

                                    {/* Ledger Info */}
                                    {customer.isLedgerEnabled && (
                                        <div className="pt-3 mt-3 border-t border-border-subtle flex flex-col gap-1.5">
                                            <p className="text-[8px] text-blue-500 uppercase font-black tracking-widest flex items-center gap-1.5">
                                                <BookOpen size={10} />
                                                Khata / Ledger Balance
                                            </p>
                                            <p className="text-[9px] text-text-muted font-black uppercase tracking-widest leading-none">Total Outstanding</p>
                                            <h4 className="text-xl font-black text-blue-500 tracking-tighter">{customer.ledgerBalance?.toFixed(0) || 0}</h4>
                                            {customer.ledgerBalance > 0 && (
                                                <span className="text-[8px] font-black text-text-muted uppercase tracking-widest opacity-60">Collect Payment</span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </section>

                            <section>
                                <h3 className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-3 flex items-center gap-2">
                                    <span className="size-1.5 rounded-full bg-text-muted"></span>
                                    Saved Addresses
                                </h3>
                                <div className="space-y-2.5">
                                    {customer.addresses?.length > 0 ? (
                                        customer.addresses.map((addr: any) => (
                                            <div key={addr.id || addr.address} className="bg-surface-light rounded-xl p-3 border border-border-subtle group hover:border-primary/20 transition-all">
                                                <p className="text-[8px] text-primary uppercase font-black mb-1 tracking-widest flex items-center gap-1.5">
                                                    <MapPin size={10} />
                                                    {addr.label || 'Home'}
                                                </p>
                                                <p className="text-[10px] text-text-muted leading-relaxed font-bold uppercase tracking-tight">{addr.address}</p>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="p-3.5 bg-surface-light rounded-xl border border-border-subtle border-dashed text-center">
                                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest">No addresses saved</p>
                                        </div>
                                    )}
                                </div>
                            </section>
                        </div>

                        {/* Order History Column */}
                        <div className="lg:col-span-2 space-y-5 sm:space-y-6">
                            <section>
                                <div className="flex justify-between items-center mb-3">
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-2">
                                        <span className="size-1.5 rounded-full bg-primary"></span>
                                        Order History
                                    </h3>
                                    <div className="flex items-center gap-2">
                                        {loading && <div className="size-3 border-2 border-primary/20 border-t-primary rounded-full animate-spin"></div>}
                                        <div className="flex flex-col items-end">
                                            <span className="text-[8px] text-text-main font-black uppercase tracking-widest bg-primary/20 px-2 py-0.5 rounded-md border border-primary/20">
                                                {totalCount !== null ? `${totalCount} Total Orders` : 'Counting Orders...'}
                                            </span>
                                            <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest mt-0.5">Showing: {userOrders.length}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2.5">
                                    {userOrders.length > 0 ? (
                                        userOrders.map((order: any) => (
                                            <div key={order.id} onClick={() => setSelectedOrder(order)} className="flex items-center justify-between bg-surface-light p-3 sm:p-4 rounded-xl border border-border-subtle hover:border-primary/20 transition-all group animate-in slide-in-from-top-2 duration-300 cursor-pointer">
                                                <div className="flex items-center gap-3">
                                                    <div className={`size-9 sm:size-10 rounded-lg flex items-center justify-center font-black text-[9px] border ${order.status === 'completed' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                                        order.status === 'pending' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                                                            'bg-red-500/10 text-red-500 border-red-500/20'
                                                        }`}>
                                                        #{order.orderNumber || (order.id && typeof order.id === 'string' ? order.id.slice(-3).toUpperCase() : '---')}
                                                    </div>
                                                    <div>
                                                        <p className="text-xs text-text-main font-black uppercase tracking-tight">
                                                            {order.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent'}
                                                        </p>
                                                        <p className="text-[8px] text-text-muted uppercase font-black tracking-widest mt-0.5">{order.items?.length || 0} Items • {order.deliveryMethod || order.orderType || 'Order'}</p>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-xs text-text-main font-black italic tracking-tighter">{order.total?.toFixed(0) || 0}</p>
                                                    <p className="text-[8px] text-text-muted font-bold uppercase tracking-widest leading-none mt-0.5">{order.status}</p>
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        !loading && (
                                            <div className="py-12 text-center bg-surface-light rounded-2xl border border-border-subtle border-dashed">
                                                <ShoppingBag size={36} className="text-text-muted mb-2 mx-auto opacity-50" />
                                                <p className="text-[9px] text-text-muted font-black uppercase tracking-[0.2em]">No order history found</p>
                                            </div>
                                        )
                                    )}

                                    {hasMore && (
                                        <div className="pt-4 pb-2 flex justify-center">
                                            <button
                                                onClick={loadMore}
                                                disabled={loading}
                                                className="w-full sm:w-auto px-6 py-2 bg-surface-light border border-border-subtle rounded-xl text-[9px] font-black text-text-muted uppercase tracking-widest hover:bg-surface-lighter hover:border-primary/30 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                                            >
                                                {loading ? (
                                                    <div className="size-3 border-2 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                                                ) : (
                                                    <History size={14} />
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

                {/* Footer - Compact */}
                <div className="p-3 sm:p-4 px-5 sm:px-6 bg-surface-light border-t border-border-subtle flex justify-end shrink-0">
                    <button onClick={onClose} className="w-full sm:w-auto px-6 py-2.5 bg-primary text-black font-black uppercase tracking-wider rounded-xl hover:scale-105 active:scale-95 transition-all text-xs cursor-pointer shadow-lg shadow-primary/20">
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
