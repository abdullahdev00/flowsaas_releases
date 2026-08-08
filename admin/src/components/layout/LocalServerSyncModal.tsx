import { useState, useEffect, useRef } from 'react';
import { 
    X, RefreshCcw, CloudDownload, CloudUpload, Search, Database, CheckCircle2, AlertCircle, 
    Package, Clock, UtensilsCrossed, Tag, Layers, Table2, ShoppingCart, Users, 
    ArrowLeftRight, FileText, CalendarCheck, Wallet, Receipt, Building2, Ticket, ChefHat, 
    Sliders, Settings, Lock, HelpCircle
} from 'lucide-react';
import { collection, getDocs, doc, query, where, orderBy, limit, writeBatch, Timestamp, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useNotificationStore } from '../../store/useNotificationStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useConfig } from '../../context/ConfigContext';

interface LocalServerSyncModalProps {
    isOpen: boolean;
    onClose: () => void;
    activeBranchId: string;
}

interface CollectionStats {
    name: string;
    modelName: string;
    total: number;
    synced: number;
    pending: number;
    isSyncingPush?: boolean;
    isSyncingPull?: boolean;
}

interface CollectionConfig {
    name: string;
    label: string;
    icon: any;
    firestoreCol: string;
    localEndpoint?: string;
    bodyKey?: string;
    canPull: boolean;
    canPush: boolean;
}

export default function LocalServerSyncModal({
    isOpen,
    onClose,
    activeBranchId
}: LocalServerSyncModalProps) {
    const { addNotification } = useNotificationStore();
    const { 
        mongoIp, localServerIp, isMongoLocalEnabled, isServerOnline, isMongoOnline 
    } = useLocalServerStore();
    const { features } = useConfig();
    const CONFIG_COLLECTIONS = ['restaurantSettings', 'clientConfigs', 'branches', 'receiptSettings', 'securityConfigs'];

    const activeLocalIp = isMongoLocalEnabled ? (mongoIp || 'localhost') : (localServerIp || 'localhost');
    const LOCAL_API = `http://${activeLocalIp}:3001/api`;

    const [stats, setStats] = useState<CollectionStats[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isGlobalSyncing, setIsGlobalSyncing] = useState(false);
    const [globalProgress, setGlobalProgress] = useState('');

    const abortControllerRef = useRef<AbortController | null>(null);

    // Collection configurations mapping name, label, icon, firestore collection, local post endpoint and body key
    const COLLECTION_CONFIGS: Record<string, CollectionConfig> = {
        orders: { name: 'orders', label: 'Orders', icon: ShoppingCart, firestoreCol: 'orders', localEndpoint: '/sync/orders', bodyKey: 'orders', canPull: true, canPush: true },
        inventory: { name: 'inventory', label: 'Inventory', icon: Package, firestoreCol: 'inventory', localEndpoint: '/sync/inventory', bodyKey: 'items', canPull: true, canPush: true },
        inventory_history: { name: 'inventory_history', label: 'Inventory History', icon: Clock, firestoreCol: 'inventory_history', localEndpoint: '/sync/history', bodyKey: 'logs', canPull: true, canPush: true },
        products: { name: 'products', label: 'Products', icon: UtensilsCrossed, firestoreCol: 'products', localEndpoint: '/sync/products', bodyKey: 'products', canPull: true, canPush: true },
        categories: { name: 'categories', label: 'Categories', icon: Tag, firestoreCol: 'categories', localEndpoint: '/sync/categories', bodyKey: 'categories', canPull: true, canPush: true },
        deals: { name: 'deals', label: 'Deals', icon: Layers, firestoreCol: 'deals', localEndpoint: '/sync/deals', bodyKey: 'deals', canPull: true, canPush: true },
        tables: { name: 'tables', label: 'Tables', icon: Table2, firestoreCol: 'tables', localEndpoint: '/sync/tables', bodyKey: 'tables', canPull: true, canPush: true },
        expenses: { name: 'expenses', label: 'Expenses', icon: FileText, firestoreCol: 'expenses', localEndpoint: '/sync/expenses', bodyKey: 'expenses', canPull: true, canPush: true },
        suppliers: { name: 'suppliers', label: 'Suppliers', icon: Users, firestoreCol: 'suppliers', localEndpoint: '/sync/suppliers', bodyKey: 'suppliers', canPull: true, canPush: true },
        supplier_transactions: { name: 'supplier_transactions', label: 'Supplier Ledger', icon: ArrowLeftRight, firestoreCol: 'supplier_transactions', localEndpoint: '/sync/supplier_transactions', bodyKey: 'transactions', canPull: true, canPush: true },
        admins: { name: 'admins', label: 'Staff / Admins', icon: Users, firestoreCol: 'admins', localEndpoint: '/sync/admins', bodyKey: 'admins', canPull: true, canPush: true },
        staff_attendance: { name: 'staff_attendance', label: 'Staff Attendance', icon: CalendarCheck, firestoreCol: 'staff_attendance', localEndpoint: '/sync/staff_attendance', bodyKey: 'attendance', canPull: true, canPush: true },
        finance_accounts: { name: 'finance_accounts', label: 'Finance Accounts', icon: Wallet, firestoreCol: 'finance_accounts', localEndpoint: '/sync/finance_accounts', bodyKey: 'accounts', canPull: true, canPush: true },
        finance_transactions: { name: 'finance_transactions', label: 'Finance Transactions', icon: ArrowLeftRight, firestoreCol: 'finance_transactions', localEndpoint: '/sync/finance_transactions', bodyKey: 'transactions', canPull: true, canPush: true },
        shifts: { name: 'shifts', label: 'Shifts', icon: Clock, firestoreCol: 'shifts', localEndpoint: '/sync/shifts', bodyKey: 'shifts', canPull: true, canPush: true },
        cash_settlements: { name: 'cash_settlements', label: 'Cash Settlements', icon: Wallet, firestoreCol: 'cash_settlements', canPull: false, canPush: true },
        wallet_logs: { name: 'wallet_logs', label: 'Wallet Logs', icon: FileText, firestoreCol: 'wallet_logs', canPull: false, canPush: true },
        customers: { name: 'customers', label: 'Customers', icon: Users, firestoreCol: 'users', localEndpoint: '/sync/customers', bodyKey: 'customers', canPull: true, canPush: true },
        'delivery-partners': { name: 'delivery-partners', label: 'Delivery Partners', icon: Users, firestoreCol: 'delivery-partners', localEndpoint: '/sync/delivery-partners', bodyKey: 'partners', canPull: true, canPush: true },
        receiptSettings: { name: 'receiptSettings', label: 'Receipt Settings', icon: Receipt, firestoreCol: 'receiptSettings', localEndpoint: '/sync/receipt_settings', bodyKey: 'settings', canPull: true, canPush: true },
        branches: { name: 'branches', label: 'Branches', icon: Building2, firestoreCol: 'branches', localEndpoint: '/sync/branches', bodyKey: 'branches', canPull: true, canPush: true },
        coupons: { name: 'coupons', label: 'Coupons / Promos', icon: Ticket, firestoreCol: 'coupons', localEndpoint: '/sync/coupons', bodyKey: 'coupons', canPull: true, canPush: true },
        kitchen_sections: { name: 'kitchen_sections', label: 'Kitchen Sections', icon: ChefHat, firestoreCol: 'kitchen_sections', localEndpoint: '/sync/kitchen_sections', bodyKey: 'sections', canPull: true, canPush: true },
        ledger_settlements: { name: 'ledger_settlements', label: 'Ledger Settlements', icon: ArrowLeftRight, firestoreCol: 'ledger_settlements', localEndpoint: '/sync/ledger_settlements', bodyKey: 'settlements', canPull: true, canPush: true },
        clientConfigs: { name: 'clientConfigs', label: 'Client Configs', icon: Sliders, firestoreCol: 'clientConfigs', localEndpoint: '/sync/client_configs', bodyKey: 'configs', canPull: true, canPush: true },
        restaurantSettings: { name: 'restaurantSettings', label: 'Restaurant Settings', icon: Settings, firestoreCol: 'restaurantSettings', localEndpoint: '/sync/restaurant_settings', bodyKey: 'settings', canPull: true, canPush: true },
        securityConfigs: { name: 'securityConfigs', label: 'Security Configs', icon: Lock, firestoreCol: 'securityConfigs', localEndpoint: '/sync/security_configs', bodyKey: 'configs', canPull: true, canPush: true },
        analytics_vault: { name: 'analytics_vault', label: 'Shift Reports', icon: FileText, firestoreCol: 'analytics_vault', localEndpoint: '/sync/analytics_vault', bodyKey: 'reports', canPull: true, canPush: true },
        deletions: { name: 'deletions', label: 'Pending Deletions', icon: X, firestoreCol: 'deletions', canPull: false, canPush: true }
    };

    const fetchStats = async (showLoading = true) => {
        if (showLoading) setIsLoading(true);
        try {
            const branchQuery = activeBranchId ? `?branchId=${activeBranchId}` : '';
            const res = await fetch(`${LOCAL_API}/sync/status${branchQuery}`);
            if (!res.ok) throw new Error('Status request failed');
            const data = await res.json();
            if (data.success && data.collections) {
                // Merge with user-friendly labels and sorts
                const mergedStats: CollectionStats[] = data.collections.map((c: any) => ({
                    name: c.name,
                    modelName: c.modelName,
                    total: c.total,
                    synced: c.synced,
                    pending: c.pending
                }));
                // Sort stats to put collections with pending items first, then alphabetical
                mergedStats.sort((a, b) => {
                    if (b.pending !== a.pending) return b.pending - a.pending;
                    const labelA = COLLECTION_CONFIGS[a.name]?.label || a.name;
                    const labelB = COLLECTION_CONFIGS[b.name]?.label || b.name;
                    return labelA.localeCompare(labelB);
                });
                setStats(mergedStats);
            }
        } catch (err: any) {
            console.error('Fetch Stats Error:', err);
            addNotification({
                title: 'Sync Status Check Failed ❌',
                message: err.message || 'Could not fetch status from local server. Ensure server is online.',
                type: 'error'
            });
        } finally {
            if (showLoading) setIsLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen) {
            fetchStats();
        }
        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [isOpen, activeBranchId, activeLocalIp]);

    // Push local unsynced records to Firestore for a single collection
    const handlePushCollection = async (collectionName: string) => {
        const config = COLLECTION_CONFIGS[collectionName];
        if (!config || !config.canPush) return;

        setStats(prev => prev.map(s => s.name === collectionName ? { ...s, isSyncingPush: true } : s));
        let pushedCount = 0;
        try {
            let hasMore = true;
            const branchFilter = activeBranchId || 'all';

            while (hasMore) {
                // 1. Fetch pending records from local server
                const queueRes = await fetch(`${LOCAL_API}/sync/queue?limit=100&type=${collectionName}&branchId=${branchFilter}`);
                if (!queueRes.ok) throw new Error('Failed to retrieve sync queue from local server');
                
                const queueData = await queueRes.json();
                if (!queueData.success || !queueData.queue || queueData.queue.length === 0) {
                    hasMore = false;
                    break;
                }

                // 2. Commit to Firestore
                const batch = writeBatch(db);
                const syncIds: string[] = [];

                for (const item of queueData.queue) {
                    const entityType = item.entityType;
                    if (entityType === 'deletions') {
                        const deleteRef = doc(db, item.data.collectionName, item.data.itemId);
                        batch.delete(deleteRef);
                        syncIds.push(item._id);
                        continue;
                    }

                    let firestoreCollection = config.firestoreCol;
                    if (entityType === 'counter') firestoreCollection = 'branch_counters';

                    const targetRef = doc(db, firestoreCollection, item.entityId);
                    const { _id, _rev, ...firestoreData } = item.data;

                    // Convert ISO strings back to Firestore Timestamps for standard fields
                    const convertToTimestamp = (val: any) => {
                        if (!val) return val;
                        if (typeof val === 'string') {
                            try { return Timestamp.fromDate(new Date(val)); } catch (_e) { return val; }
                        }
                        return val;
                    };

                    const dateFields = ['createdAt', 'sessionStartDate', 'updatedAt', 'lastSyncAt', 'lastResetAt', 'timestamp', 'date', 'settledAt'];
                    dateFields.forEach(field => {
                        if (firestoreData[field]) {
                            firestoreData[field] = convertToTimestamp(firestoreData[field]);
                        }
                    });

                    batch.set(targetRef, { ...firestoreData, updatedAt: serverTimestamp() }, { merge: true });
                    syncIds.push(item._id);
                }

                await batch.commit();

                // 3. Confirm completion to Local Server
                const doneRes = await fetch(`${LOCAL_API}/sync/done-batch`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ syncIds })
                });

                if (!doneRes.ok) throw new Error('Failed to confirm sync done to local server');
                pushedCount += syncIds.length;

                if (queueData.queue.length < 100) {
                    hasMore = false;
                }
            }

            addNotification({
                title: `${config.label} Push Complete ✅`,
                message: `Successfully pushed ${pushedCount} documents to the Cloud.`,
                type: 'success'
            });
        } catch (err: any) {
            console.error(`Push error for ${collectionName}:`, err);
            addNotification({
                title: `${config.label} Push Failed ❌`,
                message: err.message || 'Error occurred during push sync.',
                type: 'error'
            });
        } finally {
            setStats(prev => prev.map(s => s.name === collectionName ? { ...s, isSyncingPush: false } : s));
            fetchStats(false);
        }
    };

    // Pull Firestore collection data down to local MongoDB
    const handlePullCollection = async (collectionName: string) => {
        const config = COLLECTION_CONFIGS[collectionName];
        if (!config || !config.canPull || !config.localEndpoint) return;

        setStats(prev => prev.map(s => s.name === collectionName ? { ...s, isSyncingPull: true } : s));
        try {
            // 1. Build query depending on active branch ID and collection specific requirements
            let q = query(collection(db, config.firestoreCol));

            const hasBranchField = ['orders', 'inventory', 'inventory_history', 'expenses', 'suppliers', 'staff_attendance', 'finance_accounts', 'finance_transactions', 'shifts', 'tables'].includes(collectionName);
            if (hasBranchField && activeBranchId && activeBranchId !== 'all') {
                if (['inventory', 'inventory_history', 'suppliers'].includes(collectionName)) {
                    q = query(collection(db, config.firestoreCol), where('branchId', 'in', [activeBranchId, 'global', 'all', '']));
                } else {
                    q = query(collection(db, config.firestoreCol), where('branchId', '==', activeBranchId));
                }
            }

            // Specific limits & sorting for safety/performance
            if (collectionName === 'orders') {
                q = query(collection(db, config.firestoreCol), where('branchId', '==', activeBranchId), orderBy('createdAt', 'desc'), limit(500));
            } else if (collectionName === 'inventory_history') {
                q = query(collection(db, config.firestoreCol), where('branchId', 'in', [activeBranchId, 'global', 'all', '']), orderBy('timestamp', 'desc'), limit(200));
            } else if (collectionName === 'expenses') {
                q = query(collection(db, config.firestoreCol), where('branchId', '==', activeBranchId), orderBy('date', 'desc'), limit(500));
            } else if (collectionName === 'finance_transactions') {
                q = query(collection(db, config.firestoreCol), where('branchId', '==', activeBranchId), orderBy('date', 'desc'), limit(500));
            } else if (collectionName === 'staff_attendance') {
                q = query(collection(db, config.firestoreCol), where('branchId', '==', activeBranchId), orderBy('date', 'desc'), limit(500));
            } else if (collectionName === 'analytics_vault') {
                if (activeBranchId && activeBranchId !== 'all') {
                    q = query(collection(db, config.firestoreCol), where('branchId', '==', activeBranchId), orderBy('metadata.date', 'desc'), limit(100));
                } else {
                    q = query(collection(db, config.firestoreCol), orderBy('metadata.date', 'desc'), limit(100));
                }
            }

            const snap = await getDocs(q);
            
            // 2. Process documents to handle timestamps
            const items = snap.docs.map(docSnap => {
                const data = docSnap.data();
                const processed: Record<string, any> = { id: docSnap.id, ...data };
                for (const key in processed) {
                    if (processed[key] instanceof Timestamp) {
                        processed[key] = (processed[key] as Timestamp).toDate().toISOString();
                    } else if (processed[key] && typeof processed[key] === 'object' && processed[key].seconds && typeof processed[key].seconds === 'number') {
                        processed[key] = new Date(processed[key].seconds * 1000).toISOString();
                    }
                }
                return processed;
            });

            if (items.length === 0) {
                addNotification({
                    title: `${config.label} Empty`,
                    message: 'No cloud documents found for this query.',
                    type: 'info'
                });
                return;
            }

            // 3. Post to Local MongoDB Endpoint (either as chunk or single payload)
            if (collectionName === 'orders') {
                // Orders are posted in chunks of 100
                const chunkSize = 100;
                for (let i = 0; i < items.length; i += chunkSize) {
                    const chunk = items.slice(i, i + chunkSize);
                    const res = await fetch(`${LOCAL_API}${config.localEndpoint}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ [config.bodyKey || 'orders']: chunk })
                    });
                    if (!res.ok) throw new Error(`Orders chunk upload failed at ${i}`);
                }
            } else {
                const res = await fetch(`${LOCAL_API}${config.localEndpoint}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ [config.bodyKey || 'items']: items })
                });
                if (!res.ok) throw new Error('Local server rejected document payload');
            }

            addNotification({
                title: `${config.label} Pull Complete ✅`,
                message: `Successfully synchronized ${items.length} records to local MongoDB.`,
                type: 'success'
            });
        } catch (err: any) {
            console.error(`Pull error for ${collectionName}:`, err);
            addNotification({
                title: `${config.label} Pull Failed ❌`,
                message: err.message || 'Error occurred during pull sync.',
                type: 'error'
            });
        } finally {
            setStats(prev => prev.map(s => s.name === collectionName ? { ...s, isSyncingPull: false } : s));
            fetchStats(false);
        }
    };

    // Push ALL pending unsynced records to cloud sequentially
    const handlePushAllUnsynced = async () => {
        const pendingCollections = stats.filter(s => s.pending > 0);
        if (pendingCollections.length === 0) {
            addNotification({
                title: 'Nothing to Sync',
                message: 'All collections are already fully synced!',
                type: 'info'
            });
            return;
        }

        setIsGlobalSyncing(true);
        try {
            for (let i = 0; i < pendingCollections.length; i++) {
                const col = pendingCollections[i];
                const label = COLLECTION_CONFIGS[col.name]?.label || col.name;
                setGlobalProgress(`Syncing ${label} (${i + 1}/${pendingCollections.length})...`);
                await handlePushCollection(col.name);
            }
            addNotification({
                title: 'Global Sync Complete ✅',
                message: 'All pending documents pushed to Firestore successfully.',
                type: 'success'
            });
        } catch (err: any) {
            console.error('Push All error:', err);
        } finally {
            setIsGlobalSyncing(false);
            setGlobalProgress('');
            fetchStats(false);
        }
    };

    const isConnected = isMongoLocalEnabled ? isMongoOnline : isServerOnline;
    const filteredStats = stats.filter(stat => {
        const config = COLLECTION_CONFIGS[stat.name];
        const label = config?.label || stat.name;
        return label.toLowerCase().includes(searchQuery.toLowerCase()) || 
               stat.name.toLowerCase().includes(searchQuery.toLowerCase());
    });

    const totalUnsyncedCount = stats.reduce((sum, s) => sum + s.pending, 0);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-300">
            <div className="w-full max-w-4xl max-h-[85vh] bg-surface border border-border-subtle rounded-[2.5rem] shadow-[0_32px_128px_-32px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col">
                
                {/* Header */}
                <div className="px-8 py-6 border-b border-border-subtle flex items-center justify-between bg-surface-lighter/50 shrink-0">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary ring-1 ring-primary/20">
                            <Database size={24} />
                        </div>
                        <div>
                            <h3 className="text-sm font-black uppercase tracking-widest text-text-main flex items-center gap-2">
                                Database Sync Viewer
                                {isConnected ? (
                                    <span className="size-2 rounded-full bg-green-500 animate-pulse" title="Server Connected" />
                                ) : (
                                    <span className="size-2 rounded-full bg-red-500" title="Server Offline" />
                                )}
                            </h3>
                            <p className="text-[10px] font-medium text-text-muted mt-0.5">
                                Local MongoDB: <span className="text-primary font-mono">{activeLocalIp}:3001</span> • Manage tenant data flow
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => fetchStats()}
                            disabled={isLoading || isGlobalSyncing}
                            className="p-2.5 rounded-xl hover:bg-surface-light border border-border-subtle/50 text-text-muted hover:text-text-main transition-all disabled:opacity-50"
                            title="Refresh Counts"
                        >
                            <RefreshCcw size={16} className={isLoading ? 'animate-spin' : ''} />
                        </button>
                        <button
                            onClick={onClose}
                            className="p-2.5 hover:bg-surface-light border border-border-subtle/50 rounded-xl transition-all text-text-muted hover:text-text-main cursor-pointer"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>

                {/* Operations Header */}
                <div className="px-8 py-4 border-b border-border-subtle bg-surface-light/30 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {/* Search */}
                    <div className="relative flex-1 max-w-sm">
                        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
                        <input
                            type="text"
                            placeholder="Search collections..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 text-[10px] font-bold uppercase tracking-wider bg-surface-light border border-border-subtle rounded-xl focus:outline-none focus:border-primary transition-all text-text-main placeholder-text-muted"
                        />
                        {searchQuery && (
                            <button 
                                onClick={() => setSearchQuery('')}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main text-[9px] font-bold"
                            >Clear</button>
                        )}
                    </div>

                    {/* Pending Actions */}
                    <div className="flex items-center gap-3 self-end sm:self-auto">
                        {totalUnsyncedCount > 0 && (
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-400 text-[10px] font-black uppercase tracking-widest animate-pulse">
                                <AlertCircle size={12} />
                                {totalUnsyncedCount} Pending Sync
                            </div>
                        )}
                        <button
                            onClick={handlePushAllUnsynced}
                            disabled={isGlobalSyncing || isLoading || totalUnsyncedCount === 0 || !isConnected || (!features?.cloudBackup && stats.filter(s => s.pending > 0).every(s => !CONFIG_COLLECTIONS.includes(s.name)))}
                            className={`px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 transition-all cursor-pointer ${
                                totalUnsyncedCount === 0 || !isConnected || (!features?.cloudBackup && stats.filter(s => s.pending > 0).every(s => !CONFIG_COLLECTIONS.includes(s.name)))
                                    ? 'bg-surface-light text-text-muted border border-border-subtle cursor-not-allowed'
                                    : 'bg-primary text-black hover:scale-[1.02] active:scale-95 shadow-md shadow-primary/20'
                            }`}
                        >
                            {isGlobalSyncing ? (
                                <>
                                    <RefreshCcw size={12} className="animate-spin" />
                                    <span>Syncing...</span>
                                </>
                            ) : (
                                <>
                                    <CloudUpload size={12} />
                                    <span>Sync All ({totalUnsyncedCount})</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Progress bar for Global Push */}
                {isGlobalSyncing && (
                    <div className="bg-primary/10 px-8 py-2 border-b border-primary/20 flex items-center justify-between text-[10px] font-black uppercase text-primary tracking-widest animate-in slide-in-from-top duration-200">
                        <div className="flex items-center gap-2">
                            <RefreshCcw size={12} className="animate-spin" />
                            <span>{globalProgress}</span>
                        </div>
                    </div>
                )}

                {/* Main Content */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-8">
                    {!features?.cloudBackup && (
                        <div className="mb-6 p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center gap-3 text-amber-500 text-[10px] font-black uppercase tracking-widest leading-normal">
                            <Lock size={16} className="shrink-0 animate-pulse" />
                            <span>Cloud Backup is disabled. Manual pushing and pulling features are restricted (except for settings and configurations).</span>
                        </div>
                    )}
                    {!isConnected && (
                        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center gap-3 text-red-500 text-[10px] font-black uppercase tracking-widest">
                            <AlertCircle size={16} />
                            <span>Local server is currently offline. Connect mongoose/bridge protocol to start syncing operations.</span>
                        </div>
                    )}

                    {isLoading && stats.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 gap-4">
                            <RefreshCcw size={32} className="animate-spin text-primary" />
                            <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Loading collection status...</p>
                        </div>
                    ) : filteredStats.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 gap-2">
                            <HelpCircle size={32} className="text-text-muted opacity-50" />
                            <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">No collections found matching "{searchQuery}"</p>
                        </div>
                    ) : (
                        <div className="border border-border-subtle rounded-2xl overflow-hidden bg-surface-light/10">
                            <table className="w-full border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-border-subtle bg-surface-light/40 text-[9px] font-black uppercase tracking-widest text-text-muted">
                                        <th className="py-4 px-5">Collection</th>
                                        <th className="py-4 px-4 text-center">Total Docs</th>
                                        <th className="py-4 px-4 text-center">Synced</th>
                                        <th className="py-4 px-4 text-center">Unsynced</th>
                                        <th className="py-4 px-5 text-right">Synchronization Controls</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border-subtle/50 text-[11px] font-bold text-text-main">
                                    {filteredStats.map((stat) => {
                                        const config = COLLECTION_CONFIGS[stat.name];
                                        const label = config?.label || stat.name;
                                        const Icon = config?.icon || Database;
                                        
                                        return (
                                            <tr key={stat.name} className="hover:bg-surface-light/35 transition-all group">
                                                <td className="py-3 px-5 flex items-center gap-3">
                                                    <div className={`size-8 rounded-lg flex items-center justify-center ${
                                                        stat.pending > 0 
                                                            ? 'bg-orange-500/10 text-orange-500 ring-1 ring-orange-500/20' 
                                                            : 'bg-surface-light text-text-muted group-hover:text-primary transition-all'
                                                    }`}>
                                                        <Icon size={14} />
                                                    </div>
                                                    <div>
                                                        <p className="text-[10px] font-black uppercase tracking-tight leading-tight">{label}</p>
                                                        <p className="text-[8px] font-mono text-text-muted font-medium lowercase tracking-normal mt-0.5">{stat.modelName}</p>
                                                    </div>
                                                </td>
                                                <td className="py-3 px-4 text-center font-mono tabular-nums text-text-body">{stat.total.toLocaleString()}</td>
                                                <td className="py-3 px-4 text-center font-mono tabular-nums text-green-500/90">{stat.synced.toLocaleString()}</td>
                                                <td className="py-3 px-4 text-center font-mono tabular-nums">
                                                    {stat.pending > 0 ? (
                                                        <span className="px-2 py-0.5 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400 font-black text-[9px] inline-block animate-pulse">
                                                            {stat.pending.toLocaleString()}
                                                        </span>
                                                    ) : (
                                                        <span className="text-text-muted font-medium opacity-60">0</span>
                                                    )}
                                                </td>
                                                <td className="py-3 px-5 text-right">
                                                    <div className="inline-flex items-center gap-2">
                                                        
                                                        {/* PULL (Cloud to Local) */}
                                                        {config?.canPull && (
                                                            <button
                                                                onClick={() => handlePullCollection(stat.name)}
                                                                disabled={!isConnected || stat.isSyncingPull || stat.isSyncingPush || (!features?.cloudBackup && !CONFIG_COLLECTIONS.includes(stat.name))}
                                                                className={`px-2.5 py-1.5 rounded-lg border text-[8px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all cursor-pointer ${
                                                                    !isConnected || (!features?.cloudBackup && !CONFIG_COLLECTIONS.includes(stat.name))
                                                                        ? 'bg-transparent border-border-subtle text-text-muted opacity-50 cursor-not-allowed'
                                                                        : 'bg-primary/5 border-primary/20 text-primary hover:bg-primary hover:text-black hover:border-transparent active:scale-95'
                                                                }`}
                                                                title="Pull fresh data from Firebase down to Local Server"
                                                            >
                                                                {stat.isSyncingPull ? (
                                                                    <RefreshCcw size={10} className="animate-spin" />
                                                                ) : (
                                                                    <CloudDownload size={10} />
                                                                )}
                                                                <span>Pull</span>
                                                            </button>
                                                        )}

                                                        {/* PUSH (Local to Cloud) */}
                                                        {config?.canPush && (
                                                            <button
                                                                onClick={() => handlePushCollection(stat.name)}
                                                                disabled={!isConnected || stat.pending === 0 || stat.isSyncingPush || stat.isSyncingPull || (!features?.cloudBackup && !CONFIG_COLLECTIONS.includes(stat.name))}
                                                                className={`px-2.5 py-1.5 rounded-lg border text-[8px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all cursor-pointer ${
                                                                    stat.pending === 0 || !isConnected || (!features?.cloudBackup && !CONFIG_COLLECTIONS.includes(stat.name))
                                                                        ? 'bg-transparent border-border-subtle/50 text-text-muted opacity-40 cursor-not-allowed'
                                                                        : 'bg-orange-500/10 border-orange-500/20 text-orange-400 hover:bg-orange-500 hover:text-black hover:border-transparent active:scale-95 shadow-sm shadow-orange-500/5'
                                                                }`}
                                                                title="Push unsynced local documents to Firebase Cloud"
                                                            >
                                                                {stat.isSyncingPush ? (
                                                                    <RefreshCcw size={10} className="animate-spin" />
                                                                ) : (
                                                                    <CloudUpload size={10} />
                                                                )}
                                                                <span>Push</span>
                                                            </button>
                                                        )}

                                                        {/* Actions Hidden / Disabled Placeholder */}
                                                        {!config?.canPull && !config?.canPush && (
                                                            <span className="text-[7px] font-black uppercase tracking-widest text-text-muted italic opacity-50">Local Only</span>
                                                        )}

                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-8 py-5 border-t border-border-subtle bg-surface-lighter/50 shrink-0 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-text-muted">
                        <CheckCircle2 size={12} className="text-green-500" />
                        <span>All systems fully linked. Sync records securely.</span>
                    </div>
                    <button
                        onClick={onClose}
                        className="px-6 py-2.5 rounded-xl bg-surface-light border border-border-subtle text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-main hover:border-text-muted transition-all cursor-pointer"
                    >
                        Close
                    </button>
                </div>

            </div>
        </div>
    );
}
