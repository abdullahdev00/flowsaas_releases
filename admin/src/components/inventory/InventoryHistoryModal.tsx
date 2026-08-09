import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { 
    collection, 
    query, 
    where, 
    orderBy, 
    Timestamp,
    onSnapshot,
    limit
} from 'firebase/firestore';
import { X, Search, Calendar, Package, ArrowUpRight, ArrowDownLeft, RefreshCw, Filter, User, Hash, History, Store, Globe, Server, ChevronDown } from 'lucide-react';
import { type InventoryLog } from '../../utils/inventory_control';
import { useMenuStore } from '../../store/useMenuStore';
import UserProfilePopover from '../ui/UserProfilePopover';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useConfig } from '../../context/ConfigContext';

interface InventoryHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    activeBranchId: string;
    initialSearch?: string;
}
export default function InventoryHistoryModal({ isOpen, onClose, activeBranchId, initialSearch = '' }: InventoryHistoryModalProps) {
    const { settings } = useConfig();
    const { branches } = useMenuStore();
    const [history, setHistory] = useState<InventoryLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [filterType, setFilterType] = useState<string>('all');
    const [searchTerm, setSearchTerm] = useState(initialSearch);
    const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});

    const toggleExpand = (logId: string) => {
        setExpandedLogs(prev => ({
            ...prev,
            [logId]: !prev[logId]
        }));
    };
    
    const { isLocalFirst, localServerIp, isServerOnline, isMongoLocalEnabled, mongoIp, isMongoOnline, isSqliteLocalEnabled } = useLocalServerStore();
    const isAnyLocalMode = isLocalFirst || isMongoLocalEnabled;
    const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
    const isAnyOnline = isMongoLocalEnabled ? isMongoOnline : isServerOnline;

    // Improved Date Initialization
    const [selectedDate, setSelectedDate] = useState(() => {
        return settings?.businessDate || new Date().toLocaleDateString('en-CA');
    });
    const [draftDate, setDraftDate] = useState(selectedDate);
    const [queryLimit, setQueryLimit] = useState<number | 'all'>(20);
    
    // Separated state update for branch changes / businessDate updates
    useEffect(() => {
        if (!isOpen) return;
        const currentBusinessDate = settings?.businessDate;
        if (currentBusinessDate && currentBusinessDate !== selectedDate) {
            setSelectedDate(currentBusinessDate);
            setDraftDate(currentBusinessDate);
        }
    }, [isOpen, settings?.businessDate]);

    useEffect(() => {
        if (!isOpen) return;

        let intervalId: any;

        // --- SQLITE MODE ---
        if (isSqliteLocalEnabled) {
            const fetchSqliteHistory = async () => {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT id, data FROM inventoryhistories');
                    let logs: InventoryLog[] = [];
                    rows.forEach((r: any) => {
                        const docData = JSON.parse(r.data);
                        // Filter by date
                        const logDate = docData.businessDate || (docData.timestamp ? new Date(docData.timestamp).toLocaleDateString('en-CA') : '');
                        if (logDate !== selectedDate) return;

                        if (docData.items && Array.isArray(docData.items)) {
                            docData.items.forEach((item: any, idx: number) => {
                                logs.push({
                                    ...docData,
                                    id: `${r.id}_${idx}`,
                                    items: undefined,
                                    itemId: item.itemId,
                                    itemName: item.itemName,
                                    quantity: item.quantityChange,
                                    previousQuantity: item.previousQuantity,
                                    newQuantity: item.newQuantity
                                } as InventoryLog);
                            });
                        } else {
                            logs.push({ ...docData, id: r.id } as InventoryLog);
                        }
                    });

                    if (activeBranchId && activeBranchId !== 'all') {
                        logs = logs.filter(d => 
                            d.branchId === activeBranchId || 
                            d.branchId === 'global' || 
                            d.branchId === 'all' || 
                            !d.branchId
                        );
                    }

                    // Sort by timestamp desc
                    logs.sort((a, b) => {
                        const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
                        const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                        return tb - ta;
                    });

                    if (queryLimit !== 'all') logs = logs.slice(0, queryLimit);

                    setHistory(logs);
                } catch (err) {
                    console.error('SQLite history fetch error:', err);
                } finally {
                    setLoading(false);
                }
            };
            setLoading(true);
            fetchSqliteHistory();
            intervalId = setInterval(fetchSqliteHistory, 4000);
            return () => clearInterval(intervalId);
        }

        const fetchLocalHistory = async () => {
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
            if (isTauri && isMongoLocalEnabled) {
                try {
                    const { mongoService } = await import('../../services/mongoService');
                    const allLogs = await mongoService.find('inventory_history', {}).catch(() => []);
                    let logs: InventoryLog[] = [];
                    allLogs.forEach((doc: any) => {
                        const logDate = doc.businessDate || (doc.timestamp ? new Date(doc.timestamp).toLocaleDateString('en-CA') : '');
                        if (selectedDate && logDate !== selectedDate) return;

                        if (doc.items && Array.isArray(doc.items)) {
                            doc.items.forEach((item: any, idx: number) => {
                                logs.push({
                                    ...doc,
                                    id: `${doc._id || doc.id}_${idx}`,
                                    items: undefined,
                                    itemId: item.itemId,
                                    itemName: item.itemName,
                                    quantity: item.quantityChange,
                                    previousQuantity: item.previousQuantity,
                                    newQuantity: item.newQuantity
                                } as InventoryLog);
                            });
                        } else {
                            logs.push({ ...doc, id: doc._id || doc.id } as InventoryLog);
                        }
                    });

                    if (activeBranchId && activeBranchId !== 'all') {
                        logs = logs.filter(d => 
                            d.branchId === activeBranchId || 
                            d.branchId === 'global' || 
                            d.branchId === 'all' || 
                            !d.branchId
                        );
                    }

                    logs.sort((a, b) => {
                        const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
                        const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                        return tb - ta;
                    });

                    if (queryLimit !== 'all') logs = logs.slice(0, queryLimit);
                    setHistory(logs);
                    setLoading(false);
                    return;
                } catch (e) {
                    console.error("Native Tauri Mongo history error:", e);
                }
            }

            if (!isAnyLocalMode || !isAnyOnline) return;
            
            try {
                // Optimized: Pass branchId to backend
                const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : (activeIp || '127.0.0.1');
                const res = await fetch(`http://${targetIp}:3001/api/inventory/history?date=${selectedDate}&limit=${queryLimit}&branchId=${activeBranchId}`);
                const data = await res.json();
                if (data.success) {
                    let logs: InventoryLog[] = [];
                    data.data.forEach((doc: any) => {
                        if (doc.items && Array.isArray(doc.items)) {
                            doc.items.forEach((item: any, idx: number) => {
                                logs.push({
                                    ...doc,
                                    id: `${doc._id || doc.id}_${idx}`,
                                    items: undefined,
                                    itemId: item.itemId,
                                    itemName: item.itemName,
                                    quantity: item.quantityChange,
                                    previousQuantity: item.previousQuantity,
                                    newQuantity: item.newQuantity
                                } as InventoryLog);
                            });
                        } else {
                            logs.push({ ...doc, id: doc._id || doc.id } as InventoryLog);
                        }
                    });

                    // Still keep frontend filter as safety net for 'all' / 'global'
                    if (activeBranchId && activeBranchId !== 'all') {
                        logs = logs.filter(d => 
                            d.branchId === activeBranchId || 
                            d.branchId === 'global' || 
                            d.branchId === 'all' || 
                            !d.branchId
                        );
                    }
                    setHistory(logs);
                }
            } catch (e) {
                console.error("Local history error:", e);
            } finally {
                setLoading(false);
            }
        };

        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
        if ((isAnyLocalMode && isAnyOnline) || (isTauri && isMongoLocalEnabled)) {
            setLoading(true);
            fetchLocalHistory();
            intervalId = setInterval(fetchLocalHistory, 5000); // 5s Refresh
            return () => clearInterval(intervalId);
        }

        // Only proceed to Cloud Mode if NOT in Local First mode.
        // If we are in local first mode but server is offline, we should just stay loading/empty
        // rather than fetching potentially conflicting cloud data.
        if (isAnyLocalMode) return;

        setLoading(true);
        const startOfDay = new Date(selectedDate);
        startOfDay.setHours(0, 0, 0, 0);
        
        const endOfDay = new Date(selectedDate);
        endOfDay.setHours(23, 59, 59, 999);

        const constraints: any[] = [
            where('timestamp', '>=', startOfDay),
            where('timestamp', '<=', endOfDay),
            orderBy('timestamp', 'desc')
        ];

        if (queryLimit !== 'all') {
            constraints.push(limit(queryLimit));
        }

        const q = query(collection(db, 'inventory_history'), ...constraints);

        const unsubscribe = onSnapshot(q, (snapshot) => {
            let data: InventoryLog[] = [];
            snapshot.docs.forEach(doc => {
                const docData = doc.data();
                if (docData.items && Array.isArray(docData.items)) {
                    // Flatten bulk operations
                    docData.items.forEach((item: any, idx: number) => {
                        data.push({
                            ...docData,
                            id: `${doc.id}_${idx}`,
                            items: undefined,
                            itemId: item.itemId,
                            itemName: item.itemName,
                            quantity: item.quantityChange,
                            previousQuantity: item.previousQuantity,
                            newQuantity: item.newQuantity
                        } as InventoryLog);
                    });
                } else {
                    data.push({
                        ...docData,
                        id: doc.id
                    } as InventoryLog);
                }
            });

            if (activeBranchId && activeBranchId !== 'all') {
                data = data.filter(d => 
                    d.branchId === activeBranchId || 
                    d.branchId === 'global' || 
                    d.branchId === 'all' || 
                    !d.branchId
                );
            }

            setHistory(data);
            setLoading(false);
        }, (error) => {
            console.error("Error fetching inventory history:", error);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [isOpen, activeBranchId, selectedDate, queryLimit, isLocalFirst, isServerOnline, localServerIp, isMongoLocalEnabled, mongoIp, isMongoOnline, isSqliteLocalEnabled]);

    const [categoryFilter, setCategoryFilter] = useState<'all' | 'ingredient' | 'menu_item'>('all');

    const filteredHistory = history.filter(log => {
        const matchesType = filterType === 'all' || log.type === filterType;
        const matchesCategory = categoryFilter === 'all' || 
            (log.itemCategory ? log.itemCategory === categoryFilter : (categoryFilter === 'menu_item' ? log.itemName?.includes('(Direct Stock)') : !log.itemName?.includes('(Direct Stock)')));
        const itemNameStr = log.itemName || '';
        const orderNumStr = log.orderNumber ? String(log.orderNumber) : '';
        const notesStr = log.notes || '';
        const matchesSearch = itemNameStr.toLowerCase().includes(searchTerm.toLowerCase()) || 
                             orderNumStr.toLowerCase().includes(searchTerm.toLowerCase()) ||
                             notesStr.toLowerCase().includes(searchTerm.toLowerCase());
        return matchesType && matchesCategory && matchesSearch;
    });

    if (!isOpen) return null;

    const getTypeColor = (type: string) => {
        switch (type) {
            case 'add': return 'text-green-500 bg-green-500/10 border-green-500/20';
            case 'order_deduct': return 'text-orange-500 bg-orange-500/10 border-orange-500/20';
            case 'deduct': return 'text-red-500 bg-red-500/10 border-red-500/20';
            case 'correction': return 'text-blue-500 bg-blue-500/10 border-blue-500/20';
            case 'expiry_cleanup': return 'text-purple-500 bg-purple-500/10 border-purple-500/20';
            default: return 'text-text-muted bg-surface-lighter border-border-subtle';
        }
    };

    const getTypeIcon = (type: string) => {
        switch (type) {
            case 'add': return <ArrowUpRight size={12} />;
            case 'order_deduct': return <Hash size={12} />;
            case 'deduct': return <ArrowDownLeft size={12} />;
            case 'correction': return <RefreshCw size={12} />;
            case 'expiry_cleanup': return <Calendar size={12} />;
            default: return <Filter size={12} />;
        }
    };

    const formatTimestamp = (ts: any) => {
        if (!ts) return '';
        const date = ts instanceof Timestamp ? ts.toDate() : new Date(ts);
        return date.toLocaleString([], { 
            month: 'short', 
            day: 'numeric', 
            hour: '2-digit', 
            minute: '2-digit' 
        });
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose} />
            
            <div className="relative w-full max-w-4xl bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between bg-dark/20">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-lg shadow-primary/5">
                            <History className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-text-main uppercase tracking-tight leading-none mb-0.5">Inventory History</h2>
                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest opacity-60">Transaction Logs</p>
                        </div>
                    </div>
                    <button 
                        onClick={onClose}
                        className="p-2.5 bg-surface-light border border-border-subtle hover:border-red-500/50 text-text-muted hover:text-red-500 rounded-xl transition-all cursor-pointer group"
                    >
                        <X className="w-5 h-5 group-active:scale-90" />
                    </button>
                </div>

                {/* Filters Row */}
                <div className="p-4 bg-surface-lighter/50 border-b border-border-subtle flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1 group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted w-4 h-4 group-focus-within:text-primary transition-colors" />
                        <input
                            type="text"
                            placeholder="SEARCH BY ITEM, ORDER #, OR LOGS..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-dark/40 border border-border-subtle text-[10px] font-black uppercase tracking-widest rounded-xl pl-11 pr-4 py-3 focus:ring-1 focus:ring-primary/50 outline-none transition-all placeholder:text-text-muted/30"
                        />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                        <div className="flex items-center rounded-xl overflow-hidden border border-border-subtle bg-dark/40 focus-within:ring-1 focus-within:ring-primary/50 transition-all shrink-0">
                            <input
                                type="date"
                                value={draftDate}
                                onChange={(e) => setDraftDate(e.target.value)}
                                className="bg-transparent flex-1 w-full text-[10px] font-black uppercase tracking-widest px-4 py-3 outline-none cursor-pointer"
                                style={{ colorScheme: 'dark' }}
                            />
                            <div className="w-px h-6 bg-border-subtle/50 shrink-0"></div>
                            <button
                                onClick={() => setSelectedDate(draftDate)}
                                className="bg-primary/10 text-primary hover:bg-primary hover:text-dark font-black text-[10px] uppercase tracking-widest px-5 flex items-center justify-center gap-2 self-stretch transition-colors whitespace-nowrap cursor-pointer shrink-0"
                            >
                                <Search className="w-3.5 h-3.5" />
                                Search
                            </button>
                        </div>
                        <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value as any)}
                            className="bg-dark/40 w-full sm:w-auto border border-border-subtle text-[10px] font-black uppercase tracking-widest rounded-xl px-4 py-3.5 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer hover:bg-surface-light transition-all"
                        >
                            <option value="all">ALL STOCK TYPES</option>
                            <option value="ingredient">RECIPE INGREDIENTS</option>
                            <option value="menu_item">MENU DIRECT STOCK</option>
                        </select>
                        <select
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value)}
                            className="bg-dark/40 w-full sm:w-auto border border-border-subtle text-[10px] font-black uppercase tracking-widest rounded-xl px-4 py-3.5 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer hover:bg-surface-light transition-all"
                        >
                            <option value="all">ALL FILTERS</option>
                            <option value="order_deduct">ORDER DEDUCTIONS</option>
                            <option value="manual_update">MANUAL UPDATES</option>
                            <option value="add">STOCK IN</option>
                            <option value="deduct">STOCK OUT</option>
                            <option value="correction">CORRECTIONS</option>
                            <option value="expiry_cleanup">EXPIRY CLEANUP</option>
                        </select>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto no-scrollbar p-4 md:p-8">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-20 opacity-50">
                            <RefreshCw className="w-10 h-10 mb-4 animate-spin text-primary" />
                            <p className="text-[10px] font-black uppercase tracking-[0.2em]">Intercepting Data Stream...</p>
                        </div>
                    ) : filteredHistory.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 opacity-30 grayscale">
                            <Package className="w-16 h-16 mb-4" />
                            <p className="text-[10px] font-black uppercase tracking-[0.2em]">No History Records Found</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredHistory.map((log, index) => {
                                const logId = log.id || `log-${index}`;
                                const branchName = log.branchId === 'all' 
                                    ? 'Global' 
                                    : branches.find(b => b.id === log.branchId)?.name || 'Unknown Branch';

                                return (
                                    <div 
                                        key={logId} 
                                        onClick={() => toggleExpand(logId)}
                                        className="group p-4 bg-surface border border-border-subtle rounded-2xl hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all cursor-pointer select-none flex flex-col"
                                    >
                                        {/* Top Row: Main info (always visible) */}
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                            <div className="flex items-center gap-4 min-w-0">
                                                <div className={`size-12 rounded-xl border flex items-center justify-center shrink-0 ${getTypeColor(log.type)}`}>
                                                    {getTypeIcon(log.type)}
                                                </div>
                                                <div className="flex flex-col min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="text-sm font-black text-text-main uppercase tracking-tight truncate">{log.itemName || 'Unknown Item'}</span>
                                                        <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest border shrink-0 ${getTypeColor(log.type)}`}>
                                                            {log.type.replace('_', ' ')}
                                                        </span>
                                                        
                                                        {isAnyLocalMode && (
                                                            <span
                                                                title={((log as any).isSynced !== false && (log as any).sync !== false && (log as any).synced !== false) ? 'Synced to Cloud' : 'Sync Pending'}
                                                                className={`shrink-0 ${((log as any).isSynced !== false && (log as any).sync !== false && (log as any).synced !== false) ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                                            >
                                                                <Server size={10} />
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between sm:justify-end gap-4 pl-16 sm:pl-0">
                                                {/* Status Box */}
                                                <div className="flex items-center bg-dark/30 rounded-xl border border-border-subtle/50 divide-x divide-border-subtle/50 overflow-hidden shrink-0">
                                                    <div className="flex flex-col items-center px-3 py-1.5">
                                                        <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted mb-0.5">Prev Bal.</span>
                                                        <span className="text-xs font-black leading-none text-text-main opacity-80">
                                                            {(log.newQuantity || 0) - (log.quantity || 0)}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-col items-center px-3 py-1.5 bg-dark/20">
                                                        <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted mb-0.5">Change</span>
                                                        <span className={`text-xs font-black leading-none ${(log.quantity || 0) > 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                            {(log.quantity || 0) > 0 ? '+' : ''}{log.quantity || 0}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-col items-center px-3 py-1.5">
                                                        <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted mb-0.5">New Bal.</span>
                                                        <span className="text-xs font-black leading-none text-text-main underline decoration-primary/50 decoration-2 underline-offset-4">
                                                            {log.newQuantity || 0}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Expand Arrow */}
                                                <div className="text-text-muted hover:text-primary transition-colors p-1">
                                                    <ChevronDown 
                                                        size={16} 
                                                        className={`transition-transform duration-200 ${expandedLogs[logId] ? 'rotate-180 text-primary' : 'opacity-60'}`} 
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Bottom Row: Detail Drawer (only visible when expanded) */}
                                        {expandedLogs[logId] && (
                                            <div className="border-t border-border-subtle/50 pt-3 mt-3 flex flex-col md:flex-row md:items-center justify-between gap-4 text-[10px] font-bold text-text-muted animate-in fade-in slide-in-from-top-2 duration-200">
                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                                    {log.userName && (
                                                        <UserProfilePopover userId={log.userId} fallbackName={log.userName}>
                                                            <div className="flex items-center gap-1.5 text-text-muted hover:text-primary transition-colors cursor-pointer">
                                                                <User size={12} className="opacity-60" />
                                                                <span className="uppercase tracking-wider">User: {log.userName}</span>
                                                            </div>
                                                        </UserProfilePopover>
                                                    )}
                                                    
                                                    {branchName && (
                                                        <div className="flex items-center gap-1.5 text-text-muted">
                                                            {log.branchId === 'all' ? <Globe size={12} className="opacity-60 text-primary" /> : <Store size={12} className="opacity-60 text-primary" />}
                                                            <span className="uppercase tracking-wider">Branch: {branchName}</span>
                                                        </div>
                                                    )}

                                                    <div className="flex items-center gap-1.5 text-text-muted">
                                                        <Calendar size={12} className="opacity-60" />
                                                        <span className="uppercase tracking-wider">Real Time: {formatTimestamp(log.timestamp)}</span>
                                                    </div>

                                                    {log.businessDate && (
                                                        <div className="flex items-center gap-1.5 text-text-muted">
                                                            <Calendar size={12} className="opacity-60 text-primary" />
                                                            <span className="uppercase tracking-wider text-primary">Session: {log.businessDate}</span>
                                                        </div>
                                                    )}
                                                </div>

                                                {log.notes && (
                                                    <div className="flex flex-col items-start md:items-end min-w-[150px]">
                                                        <span className="text-[8px] font-bold text-text-muted uppercase tracking-widest mb-0.5 opacity-60">Reference / Notes</span>
                                                        <span className="text-[10px] text-text-main font-bold capitalize">
                                                            {log.notes}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 md:px-6 md:py-4 bg-dark/40 border-t border-border-subtle flex flex-col sm:flex-row justify-between items-center gap-4 text-[9px] font-black uppercase tracking-[0.2em] text-text-muted">
                    <div className="flex items-center gap-2">
                        <div className="size-2 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(var(--primary-rgb),0.5)]"></div>
                        Live History Stream
                    </div>
                    
                    <div className="flex items-center gap-3">
                        <span className="opacity-60">Show:</span>
                        <div className="flex items-center gap-1 bg-surface border border-border-subtle rounded-lg p-1">
                            {[20, 50, 'ALL'].map((limitVal) => (
                                <button
                                    key={limitVal}
                                    onClick={() => setQueryLimit(limitVal === 'ALL' ? 'all' : limitVal as number)}
                                    className={`cursor-pointer px-3 py-1.5 rounded-md transition-all ${
                                        queryLimit === (limitVal === 'ALL' ? 'all' : limitVal)
                                        ? 'bg-primary text-dark shadow-sm' 
                                        : 'hover:bg-surface-light hover:text-text-main text-text-muted/70'
                                    }`}
                                >
                                    {limitVal}
                                </button>
                            ))}
                        </div>
                    </div>

                    <p className="opacity-60">Total Displayed: {filteredHistory.length}</p>
                </div>
            </div>
        </div>
    );
}

