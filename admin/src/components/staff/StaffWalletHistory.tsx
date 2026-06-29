import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import {
    collection,
    query,
    where,
    orderBy,
    limit,
    onSnapshot,
    type QueryDocumentSnapshot,
    type DocumentData,
    startAfter,
    getDocs
} from 'firebase/firestore';
import {
    X,
    ArrowUpRight,
    ArrowDownLeft,
    FileText,
    Clock,
    SearchX,
    ChevronDown,
    Printer
} from 'lucide-react';
import { format } from 'date-fns';

interface WalletLog {
    id: string;
    staffId: string;
    type: 'order_collection' | 'settlement' | 'reversal' | 'collection' | 'adjustment';
    amount: number;
    orderId?: string;
    orderNumber?: string;
    settlementId?: string;
    timestamp: any;
    note: string;
    performedBy: { uid: string, name: string };
}

interface StaffWalletHistoryProps {
    staff: {
        id: string;
        displayName?: string;
        email?: string;
        walletBalance?: number;
    };
    onClose: () => void;
}

export default function StaffWalletHistory({ staff, onClose }: StaffWalletHistoryProps) {
    const [logs, setLogs] = useState<WalletLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
    const [hasMore, setHasMore] = useState(true);
    const [isFetchingMore, setIsFetchingMore] = useState(false);

    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore();

    useEffect(() => {
        if (isSqliteLocalEnabled) {
            const fetchSqliteLogs = async () => {
                setLoading(true);
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();
                    
                    const rows = await sqliteService.query('SELECT data FROM walletlogs');
                    let list = rows.map(r => JSON.parse(r.data)) as WalletLog[];
                    
                    // Filter logs for this staff member
                    list = list.filter(log => log.staffId?.toLowerCase() === staff.id.toLowerCase());
                    
                    // Sort descending by timestamp/date
                    list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
                    
                    setLogs(list);
                    setHasMore(false); // All fetched locally
                } catch (err) {
                    console.error('Failed to fetch SQLite wallet logs:', err);
                } finally {
                    setLoading(false);
                }
            };
            fetchSqliteLogs();
            return;
        }

        if (isMongoLocalEnabled) {
            const fetchLocalLogs = async () => {
                setLoading(true);
                try {
                    const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1') ? '127.0.0.1' : mongoIp;
                    const res = await fetch(`http://${targetIp}:3001/api/wallet_logs?staffId=${staff.id.toLowerCase()}&limit=100`);
                    const json = await res.json();
                    if (json.success) {
                        setLogs(json.data);
                        setHasMore(false); // Fetching 100 is plenty for local history view
                    }
                } catch (err) {
                    console.error('Failed to fetch local wallet logs:', err);
                } finally {
                    setLoading(false);
                }
            };
            fetchLocalLogs();
            return;
        }

        const q = query(
            collection(db, 'wallet_logs'),
            where('staffId', '==', staff.id.toLowerCase()),
            orderBy('timestamp', 'desc'),
            limit(20)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as WalletLog));
            setLogs(list);
            setLastDoc(snapshot.docs[snapshot.docs.length - 1] || null);
            setHasMore(snapshot.docs.length === 20);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [staff.id, isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled]);

    const handleLoadMore = async () => {
        if (isSqliteLocalEnabled || isMongoLocalEnabled || !lastDoc || isFetchingMore) return;
        setIsFetchingMore(true);

        const q = query(
            collection(db, 'wallet_logs'),
            where('staffId', '==', staff.id.toLowerCase()),
            orderBy('timestamp', 'desc'),
            startAfter(lastDoc),
            limit(20)
        );

        try {
            const snapshot = await getDocs(q);
            const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WalletLog));
            setLogs(prev => [...prev, ...list]);
            setLastDoc(snapshot.docs[snapshot.docs.length - 1] || null);
            setHasMore(snapshot.docs.length === 20);
        } catch (error) {
            console.error(error);
        } finally {
            setIsFetchingMore(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]">
                {/* Header */}
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface-light shrink-0">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <FileText size={24} />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tighter">
                                Wallet Audit Trail
                            </h2>
                            <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] opacity-50">
                                {staff.displayName || staff.email} • Current Balance: {staff.walletBalance?.toLocaleString()}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 flex items-center justify-center hover:bg-surface-lighter rounded-full text-text-muted hover:text-text-main transition-colors cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 no-scrollbar">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-20">
                            <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                            <p className="mt-4 text-[9px] font-black uppercase tracking-widest text-text-muted">Fetching Records...</p>
                        </div>
                    ) : logs.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 opacity-30 text-center">
                            <SearchX size={48} className="mb-4" />
                            <p className="text-xs font-black uppercase tracking-widest">No History Found</p>
                            <p className="text-[9px] mt-1 uppercase font-bold">This wallet has no transactional records yet.</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {logs.map((log) => (
                                <div key={log.id} className="group bg-surface-light border border-border-subtle rounded-2xl p-4 hover:border-primary/30 transition-all duration-300">
                                    <div className="flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-4 flex-1">
                                            <div className={`size-10 rounded-xl flex items-center justify-center shrink-0 border ${log.amount > 0
                                                ? 'bg-green-500/10 border-green-500/20 text-green-500'
                                                : 'bg-red-500/10 border-red-500/20 text-red-500'
                                                }`}>
                                                {log.amount > 0 ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2 mb-0.5">
                                                    <span className="text-[10px] font-black text-text-main uppercase tracking-tight truncate">
                                                        {log.note}
                                                    </span>
                                                    {log.orderNumber && (
                                                        <span className="text-[8px] font-black bg-primary/10 text-primary px-1.5 py-0.5 rounded tracking-widest">
                                                            #{log.orderNumber}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-3 text-[8px] font-bold text-text-muted uppercase tracking-[0.1em] opacity-60">
                                                    <span className="flex items-center gap-1">
                                                        <Clock size={10} />
                                                        {log.timestamp ? format(log.timestamp.toDate?.() || new Date(log.timestamp), 'dd MMM, hh:mm a') : 'Now'}
                                                    </span>
                                                    <span className="flex items-center gap-1">
                                                        <FileText size={10} />
                                                        By {log.performedBy.name}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <span className={`text-sm font-black tracking-tighter ${log.amount > 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                {log.amount > 0 ? '+' : ''}{log.amount.toLocaleString()}
                                            </span>
                                            <p className="text-[7px] font-black text-text-muted uppercase tracking-widest opacity-40 mt-1">
                                                {log.type.replace('_', ' ')}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            ))}

                            {hasMore && (
                                <button
                                    onClick={handleLoadMore}
                                    disabled={isFetchingMore}
                                    className="w-full p-4 bg-surface-light border border-dashed border-border-subtle rounded-2xl text-[9px] font-black uppercase tracking-widest text-text-muted hover:border-primary/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {isFetchingMore ? <div className="size-3 border-2 border-text-muted border-t-transparent rounded-full animate-spin"></div> : <ChevronDown size={14} />}
                                    Load Older Logs
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer Actions */}
                <div className="p-6 bg-surface-light border-t border-border-subtle flex items-center justify-between shrink-0">
                    <p className="text-[9px] font-black text-text-muted uppercase tracking-widest opacity-40">
                        Audit trail is immutable and server-timestamped.
                    </p>
                    <button
                        className="px-6 py-2.5 bg-primary text-black rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-primary-dark transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-primary/10"
                        onClick={() => alert('Voucher printing coming soon!')}
                    >
                        <Printer size={14} /> Print Voucher
                    </button>
                </div>
            </div>
        </div>
    );
}
