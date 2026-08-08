import { X, Server, ArrowUpDown, Settings, CloudUpload, Activity, Database, Cloud, Square, ClipboardList, Trash2, Info, CheckCircle2, AlertCircle } from 'lucide-react';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useOrderStore } from '../../store/useOrderStore';
import { useState, useRef } from 'react';
import { db } from '../../firebase';
import { doc, serverTimestamp, writeBatch, runTransaction } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import ConfirmationModal from '../ui/ConfirmationModal';

interface OrderSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function OrderSettingsModal({ isOpen, onClose }: OrderSettingsModalProps) {
    const { 
        isLocalFirst, autoSync, setAutoSync, localServerIp, isServerOnline,
        isMongoLocalEnabled, mongoIp, isMongoOnline
    } = useLocalServerStore();
    const activeLocalIp = isMongoLocalEnabled ? (mongoIp || 'localhost') : (localServerIp || 'localhost');
    const isLocalServerAvailable = isMongoLocalEnabled ? isMongoOnline : isServerOnline;
    const sourceFilter = useOrderStore(state => state.sourceFilter);
    const setSourceFilter = useOrderStore(state => state.setSourceFilter);
    const sortType = useOrderStore(state => state.sortType);
    const setSortType = useOrderStore(state => state.setSortType);
    const sortDirection = useOrderStore(state => state.sortDirection);
    const setSortDirection = useOrderStore(state => state.setSortDirection);
    const { activeBranchId, canDeleteOrder } = useAuth();
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncProgress, setSyncProgress] = useState(0);
    const [syncStats, setSyncStats] = useState({ done: 0, total: 0 });
    const [storageStats, setStorageStats] = useState<{localOrders: number, syncedOrders: number, pendingSync: number} | null>(null);
    const [isCheckingStorage, setIsCheckingStorage] = useState(false);
    const [isPurging, setIsPurging] = useState(false);
    const [isConfirmingPurge, setIsConfirmingPurge] = useState(false);
    const [storageModalOpen, setStorageModalOpen] = useState(false);
    const abortControllerRef = useRef<AbortController | null>(null);

    const handleManualSync = async () => {
        setIsSyncing(true);
        setSyncProgress(0);
        setSyncStats({ done: 0, total: 0 });

        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;

        try {
            // 1. Get total pending count for accurate progress tracking
            const statusRes = await fetch(`http://${activeLocalIp}:3001/api/sync/status?branchId=${activeBranchId || 'all'}&t=${Date.now()}`, { signal });
            if (!statusRes.ok) throw new Error('Could not reach local server sync status');
            const statusData = await statusRes.json();
            const totalToSync = statusData.pendingSync || 0;

            if (totalToSync === 0) {
                setIsSyncing(false);
                return;
            }

            setSyncStats({ done: 0, total: totalToSync });
            let processedSoFar = 0;

            // 2. Process in dynamic batches of 500 for maximum throughput
            while (processedSoFar < totalToSync) {
                if (signal.aborted) throw new Error('AbortError');

                // Fetch next chunk
                const res = await fetch(`http://${activeLocalIp}:3001/api/sync/queue?limit=500&branchId=${activeBranchId || 'all'}`, { signal });
                if (!res.ok) throw new Error('Failed to fetch sync chunk');
                const data = await res.json();
                
                if (!data.success || !data.queue?.length) break;

                const currentBatchCount = data.queue.length;
                const batch = writeBatch(db);
                const syncIds = [];
                let maxBatchOrderNumber = 0;

                // Prepare Firestore updates in RAM
                for (const item of data.queue) {
                    try {
                        const entityType = item.entityType || 'orders';
                        
                        // Handle deletion sync
                        if (entityType === 'deletions') {
                            const deleteRef = doc(db, item.data.collectionName, item.data.itemId);
                            batch.delete(deleteRef);
                            syncIds.push(item._id);
                            continue;
                        }

                        let collectionName = entityType;
                        if (entityType === 'counter') collectionName = 'branch_counters';

                        const docRef = doc(db, collectionName, item.entityId);
                        const { _id, _rev, ...firestoreData } = item.data;
                        
                        // Add to Firestore Atomic Batch
                        batch.set(docRef, { ...firestoreData, updatedAt: serverTimestamp() }, { merge: true });
                        
                        // Entity-specific logic
                        if (entityType === 'orders' && firestoreData.orderNumber) {
                            // Extract numeric portion of order number for counter sync
                            const numericCounter = parseInt(String(firestoreData.orderNumber).replace(/\D/g, ''), 10);
                            if (!isNaN(numericCounter) && numericCounter > maxBatchOrderNumber) {
                                maxBatchOrderNumber = numericCounter;
                            }
                        }
                        
                        syncIds.push(item._id);
                    } catch (err) { console.error('Batch Item Error:', err); }
                }

                // Execute Firestore Cloud Commit
                await batch.commit();

                // Align Cloud Counter if this batch has higher numbers
                if (maxBatchOrderNumber > 0 && activeBranchId && activeBranchId !== 'all') {
                    const counterRef = doc(db, 'branch_counters', activeBranchId);
                    await runTransaction(db, async (t) => {
                        const snap = await t.get(counterRef);
                        const currentCloud = snap.exists() ? (snap.data().lastOrderNumber || 0) : 0;
                        if (maxBatchOrderNumber > currentCloud || !snap.exists()) {
                            t.set(counterRef, {
                                lastOrderNumber: maxBatchOrderNumber,
                                updatedAt: serverTimestamp()
                            }, { merge: true });
                        }
                    }).catch(e => console.warn("Counter Transaction Failed (Non-Critical):", e));
                }

                // Mark processed items as synced locally in ONE call
                await fetch(`http://${activeLocalIp}:3001/api/sync/done-batch?branchId=${activeBranchId || 'all'}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ syncIds }),
                    signal
                });

                processedSoFar += currentBatchCount;
                setSyncStats({ done: processedSoFar, total: totalToSync });
                setSyncProgress(Math.floor((processedSoFar / totalToSync) * 100));
            }
            
            if (!signal.aborted) {
                // Garbage collect locally synced terminal orders
                await fetch(`http://${activeLocalIp}:3001/api/sync/purge?branchId=${activeBranchId || 'all'}`, { method: 'POST', signal });
            }
        } catch (error: any) {
            if (error.name === 'AbortError' || error.message === 'AbortError') {
                // Silently handle stop
            } else {
                console.error('Manual Sync Error:', error);
            }
        } finally {
            setIsSyncing(false);
            abortControllerRef.current = null;
        }
    };

    const handleStopSync = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
    };

    const fetchStorageStatus = async () => {
        if (!isLocalServerAvailable) return;
        setIsCheckingStorage(true);
        try {
            const res = await fetch(`http://${activeLocalIp}:3001/api/sync/status?branchId=${activeBranchId || 'all'}&t=${Date.now()}`);
            if (res.ok) {
                const data = await res.json();
                setStorageStats({
                    localOrders: data.localOrders || 0,
                    syncedOrders: data.syncedOrders || 0,
                    pendingSync: data.pendingSync || 0
                });
            }
        } catch (err) {
            console.error('Storage Check Error:', err);
        } finally {
            setIsCheckingStorage(false);
        }
    };

    const handlePurge = async () => {
        setIsConfirmingPurge(false);
        setIsPurging(true);
        try {
            const res = await fetch(`http://${activeLocalIp}:3001/api/sync/purge?branchId=${activeBranchId || 'all'}`, { method: 'POST' });
            if (res.ok) {
                // Give the server a moment to complete the purge operation and update indexes
                await new Promise(resolve => setTimeout(resolve, 800));
                fetchStorageStatus();
            }
        } catch (err) {
            console.error('Clear operation failed:', err);
        } finally {
            setIsPurging(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="w-full max-w-md bg-surface border border-border-subtle rounded-2xl shadow-2xl shadow-primary/5 flex flex-col overflow-hidden animate-in zoom-in-95 duration-300">
                <div className="p-4 border-b border-border-subtle flex justify-between items-center bg-surface-light shrink-0">
                    <h2 className="text-lg font-black text-text-main tracking-tight flex items-center gap-2">
                        <Settings className="text-primary mt-1" size={20} />
                        Order Settings
                    </h2>
                    <button
                        onClick={onClose}
                        className="p-2 text-text-muted hover:text-danger hover:bg-danger/10 rounded-xl transition-all cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>
                
                <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto no-scrollbar">
                    {/* Sort Preference Setting */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="p-1.5 rounded-lg bg-surface-light text-primary border border-border-subtle">
                                <ArrowUpDown size={16} />
                            </span>
                            <label className="text-xs font-black uppercase tracking-widest text-text-main">Sorting Preferences</label>
                        </div>
                        
                        <div className="space-y-3">
                            {/* Sort Type: Time vs Number */}
                            <div className="bg-surface-dark border border-border-subtle rounded-xl p-1.5 flex gap-1.5">
                                <button
                                    onClick={() => setSortType('time')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg transition-all ${
                                        sortType === 'time'
                                            ? 'bg-surface border border-border-subtle text-primary shadow-sm'
                                            : 'text-text-muted hover:text-text-main hover:bg-surface/50'
                                    }`}
                                >
                                    <Activity size={14} className={sortType === 'time' ? 'text-primary' : ''} />
                                    <span className="text-[10px] font-black uppercase tracking-widest">By Time</span>
                                </button>
                                <button
                                    onClick={() => setSortType('number')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg transition-all ${
                                        sortType === 'number'
                                            ? 'bg-surface border border-border-subtle text-primary shadow-sm'
                                            : 'text-text-muted hover:text-text-main hover:bg-surface/50'
                                    }`}
                                >
                                    <ClipboardList size={14} className={sortType === 'number' ? 'text-primary' : ''} />
                                    <span className="text-[10px] font-black uppercase tracking-widest">By Number</span>
                                </button>
                            </div>

                            {/* Sort Direction: Asc vs Desc */}
                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    onClick={() => setSortDirection('desc')}
                                    className={`flex items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all cursor-pointer ${
                                        sortDirection === 'desc'
                                            ? 'border-primary bg-primary/10 text-primary shadow-lg shadow-primary/20 scale-[1.02]'
                                            : 'border-border-subtle bg-surface hover:border-text-muted text-text-muted hover:bg-surface-light'
                                    }`}
                                >
                                    <ArrowUpDown size={16} />
                                    <span className="text-[10px] font-bold uppercase tracking-tight">
                                        {sortType === 'time' ? 'Newest' : 'Highest'} First
                                    </span>
                                </button>
                                <button
                                    onClick={() => setSortDirection('asc')}
                                    className={`flex items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all cursor-pointer ${
                                        sortDirection === 'asc'
                                            ? 'border-primary bg-primary/10 text-primary shadow-lg shadow-primary/20 scale-[1.02]'
                                            : 'border-border-subtle bg-surface hover:border-text-muted text-text-muted hover:bg-surface-light'
                                    }`}
                                >
                                    <ArrowUpDown size={16} className="rotate-180" />
                                    <span className="text-[10px] font-bold uppercase tracking-tight">
                                        {sortType === 'time' ? 'Oldest' : 'Lowest'} First
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Data Source Filter */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 mb-3 mt-6">
                            <span className="p-1.5 rounded-lg bg-surface-light text-primary border border-border-subtle">
                                <Database size={16} />
                            </span>
                            <label className="text-xs font-black uppercase tracking-widest text-text-main">Data Matrix View</label>
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                            <button
                                onClick={() => setSourceFilter('all')}
                                className={`flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all cursor-pointer ${
                                    sourceFilter === 'all'
                                        ? 'border-primary bg-primary/10 text-primary shadow-lg shadow-primary/20 scale-[1.02]'
                                        : 'border-border-subtle bg-surface hover:border-text-muted text-text-muted hover:bg-surface-light'
                                }`}
                            >
                                <Database size={16} />
                                <span className="text-[9px] font-bold uppercase tracking-wider">All Data</span>
                            </button>
                            <button
                                onClick={() => setSourceFilter('cloud')}
                                className={`flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all cursor-pointer ${
                                    sourceFilter === 'cloud'
                                        ? 'border-blue-500 bg-blue-500/10 text-blue-500 shadow-lg shadow-blue-500/20 scale-[1.02]'
                                        : 'border-border-subtle bg-surface hover:border-text-muted text-text-muted hover:bg-surface-light'
                                }`}
                            >
                                <Cloud size={16} />
                                <span className="text-[9px] font-bold uppercase tracking-wider">Cloud Only</span>
                            </button>
                            <button
                                onClick={() => setSourceFilter('local')}
                                className={`flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all cursor-pointer ${
                                    sourceFilter === 'local'
                                        ? 'border-amber-500 bg-amber-500/10 text-amber-500 shadow-lg shadow-amber-500/20 scale-[1.02]'
                                        : 'border-border-subtle bg-surface hover:border-text-muted text-text-muted hover:bg-surface-light'
                                }`}
                            >
                                <Server size={16} />
                                <span className="text-[9px] font-bold uppercase tracking-wider">Local Only</span>
                            </button>
                        </div>
                    </div>

                    {/* Local to Cloud Sync Settings */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2 mb-3 mt-6">
                            <span className="p-1.5 rounded-lg bg-surface-light text-primary border border-border-subtle">
                                <CloudUpload size={16} />
                            </span>
                            <label className="text-xs font-black uppercase tracking-widest text-text-main">Data Matrix sync</label>
                        </div>
                        
                        <div className="bg-surface-light border border-border-subtle rounded-xl p-4 transition-all hover:border-primary/30 group">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                    <Server size={18} className={autoSync ? "text-primary" : "text-text-muted"} />
                                    <span className="font-bold text-text-main text-sm">Auto-Shift to Cloud</span>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="sr-only peer"
                                        checked={autoSync}
                                        onChange={(e) => setAutoSync(e.target.checked)}
                                    />
                                    <div className="w-11 h-6 bg-surface-dark peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary shadow-inner"></div>
                                </label>
                            </div>
                            <p className="text-[11px] text-text-muted/80 mt-2 leading-relaxed">
                                {autoSync 
                                    ? "Local orders sync to cloud automatically."
                                    : "Local orders must be manually shifted to cloud."}
                            </p>
                        </div>

                        {/* Manual Sync Button / Local Storage Health */}
                        {(isLocalFirst || isMongoLocalEnabled) && (
                            <div className="space-y-4">
                                {!autoSync && (
                                    <div className="p-4 border border-dashed border-border-subtle rounded-xl bg-dark/10 flex flex-col items-center justify-center gap-3">
                                        <p className="text-[10px] text-text-muted uppercase tracking-widest font-bold text-center">
                                            {isSyncing ? `${syncStats.done} of ${syncStats.total} Orders...` : 'Manual Shift Available'}
                                        </p>
                                        
                                        <div className="flex items-center gap-2 w-full">
                                            <button
                                                onClick={handleManualSync}
                                                disabled={!isLocalServerAvailable || isSyncing}
                                                className={`relative flex-1 py-3 px-4 font-black uppercase tracking-widest rounded-lg flex items-center justify-center gap-2 overflow-hidden transition-all shadow-lg cursor-pointer ${
                                                    isSyncing 
                                                    ? 'bg-surface border border-border-subtle cursor-wait' 
                                                    : 'bg-primary text-black hover:shadow-primary/20 hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100 disabled:cursor-not-allowed disabled:cursor-default'
                                                }`}
                                            >
                                                {isSyncing && (
                                                    <div className="absolute left-0 top-0 bottom-0 right-0 z-0 bg-surface-dark overflow-hidden">
                                                        <div 
                                                            className="h-full bg-primary/40 transition-all duration-300 ease-out relative"
                                                            style={{ width: `${syncProgress}%` }}
                                                        >
                                                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent w-[200%] animate-pulse" style={{ transform: 'translateX(-50%)' }}></div>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="relative z-10 flex items-center justify-center gap-2">
                                                    {isSyncing ? (
                                                        <span className="text-white font-black tracking-widest drop-shadow-md flex items-center gap-2">
                                                            <Activity size={14} className="animate-pulse" />
                                                            {syncStats.done} / {syncStats.total} ({syncProgress}%)
                                                        </span>
                                                    ) : (
                                                        <>
                                                            <CloudUpload size={16} />
                                                            Shift to Cloud
                                                        </>
                                                    )}
                                                </div>
                                            </button>

                                            {isSyncing && (
                                                <button
                                                    onClick={handleStopSync}
                                                    className="p-3 rounded-lg bg-danger/10 text-danger border border-danger/20 hover:bg-danger hover:text-white transition-all shadow-sm relative z-10 cursor-pointer"
                                                    title="Stop Sync"
                                                >
                                                    <Square size={18} fill="currentColor" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Storage Health Tool */}
                                <button
                                    onClick={() => {
                                        setStorageModalOpen(true);
                                        fetchStorageStatus();
                                    }}
                                    className="w-full flex items-center justify-between p-4 bg-surface border border-border-subtle rounded-xl hover:border-text-muted hover:bg-surface-light transition-all group cursor-pointer"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500 group-hover:scale-110 transition-transform">
                                            <Database size={18} />
                                        </div>
                                        <div className="text-left">
                                            <p className="text-sm font-black text-text-main leading-tight">Local Storage Helper</p>
                                            <p className="text-[10px] text-text-muted uppercase tracking-wider font-bold">Health & Space Monitor</p>
                                        </div>
                                    </div>
                                    <ArrowUpDown size={16} className="text-text-muted rotate-90" />
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* --- STORAGE HEALTH SUB-MODAL --- */}
                {storageModalOpen && (
                    <div className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
                        <div className="w-full max-w-sm bg-surface border border-border-subtle rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-500">
                            <div className="p-5 border-b border-border-subtle bg-surface-light flex justify-between items-center">
                                <h3 className="font-black text-text-main uppercase tracking-tight flex items-center gap-2">
                                    <Database className="text-blue-500" size={18} />
                                    Storage Health
                                </h3>
                                <button onClick={() => setStorageModalOpen(false)} className="p-2 hover:bg-danger/10 hover:text-danger rounded-xl transition-all cursor-pointer">
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="p-6 space-y-5">
                                {isCheckingStorage ? (
                                    <div className="py-12 flex flex-col items-center justify-center gap-4">
                                        <Activity className="text-primary animate-spin" size={32} />
                                        <p className="text-[10px] font-black uppercase tracking-widest text-text-muted animate-pulse">Checking space...</p>
                                    </div>
                                ) : (
                                    <>
                                        <div className="grid grid-cols-1 gap-3">
                                            {/* Total Card */}
                                            <div className="p-4 bg-surface-dark border border-border-subtle rounded-2xl flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="p-2.5 rounded-xl bg-surface text-text-main shadow-sm"><Server size={18} /></div>
                                                    <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Total Records</span>
                                                </div>
                                                <span className="text-xl font-black text-text-main tabular-nums">{storageStats?.localOrders || 0}</span>
                                            </div>

                                            {/* Synced Card */}
                                            <div className="p-4 bg-surface-dark border border-border-subtle rounded-2xl flex items-center justify-between group">
                                                <div className="flex items-center gap-3">
                                                    <div className="p-2.5 rounded-xl bg-green-500/10 text-green-500 shadow-sm"><CheckCircle2 size={18} /></div>
                                                    <div>
                                                        <span className="block text-xs font-bold text-text-muted uppercase tracking-wider leading-none">Ready to Clear</span>
                                                        <span className="text-[9px] font-medium text-green-500/70 uppercase">Already on Cloud</span>
                                                    </div>
                                                </div>
                                                <span className="text-xl font-black text-green-500 tabular-nums">{storageStats?.syncedOrders || 0}</span>
                                            </div>

                                            {/* Pending Card */}
                                            <div className="p-4 bg-surface-dark border border-border-subtle rounded-2xl flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500 shadow-sm"><AlertCircle size={18} /></div>
                                                    <div>
                                                        <span className="block text-xs font-bold text-text-muted uppercase tracking-wider leading-none">Pending Sync</span>
                                                        <span className="text-[9px] font-medium text-amber-500/70 uppercase">Do NOT Clear</span>
                                                    </div>
                                                </div>
                                                <span className="text-xl font-black text-amber-500 tabular-nums">{storageStats?.pendingSync || 0}</span>
                                            </div>
                                        </div>

                                         <div className="pt-4 space-y-3">
                                            {canDeleteOrder ? (
                                                <button
                                                    onClick={() => setIsConfirmingPurge(true)}
                                                    disabled={isPurging || !storageStats?.syncedOrders}
                                                    className="w-full py-4 bg-danger text-white font-black uppercase tracking-widest rounded-2xl shadow-xl shadow-danger/20 hover:scale-[1.02] active:scale-95 disabled:grayscale disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                                                >
                                                    {isPurging ? <Activity className="animate-spin" size={18} /> : <Trash2 size={18} />}
                                                    Clear Synced Data
                                                </button>
                                            ) : (
                                                <div className="p-4 bg-danger/5 border border-danger/10 rounded-2xl text-center">
                                                    <p className="text-[10px] text-danger font-black uppercase tracking-widest">Access Restricted</p>
                                                    <p className="text-[8px] text-text-muted font-bold uppercase tracking-tight mt-1">Only Superadmins can purge local data</p>
                                                </div>
                                            )}
                                            <div className="flex items-start gap-2 p-3 bg-blue-500/5 rounded-xl border border-blue-500/10">
                                                <Info size={14} className="text-blue-500 shrink-0 mt-0.5" />
                                                <p className="text-[9px] leading-relaxed text-text-muted font-medium">Deletes only the orders that are already uploaded to the cloud. Your active and local orders are completely safe.</p>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>

                            {/* --- GLOBAL REUSABLE CONFIRMATION MODAL --- */}
                            <ConfirmationModal
                                isOpen={isConfirmingPurge}
                                onClose={() => setIsConfirmingPurge(false)}
                                onConfirm={handlePurge}
                                title="Are you sure?"
                                message="This will clear up space on your local server by deleting only the already synced orders."
                                confirmText="Clear"
                                cancelText="Cancel"
                                isLoading={isPurging}
                                variant="danger"
                            />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
