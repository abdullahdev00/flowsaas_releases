import { X, Server, ArrowUpDown, Settings, CloudUpload, Activity, Database, Cloud, Square, ClipboardList } from 'lucide-react';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useOrderStore } from '../../store/useOrderStore';
import { useState, useRef } from 'react';
import { db } from '../../firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

interface OrderSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function OrderSettingsModal({ isOpen, onClose }: OrderSettingsModalProps) {
    const { isLocalFirst, autoSync, setAutoSync, localServerIp, isServerOnline } = useLocalServerStore();
    const sourceFilter = useOrderStore(state => state.sourceFilter);
    const setSourceFilter = useOrderStore(state => state.setSourceFilter);
    const sortType = useOrderStore(state => state.sortType);
    const setSortType = useOrderStore(state => state.setSortType);
    const sortDirection = useOrderStore(state => state.sortDirection);
    const setSortDirection = useOrderStore(state => state.setSortDirection);
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncProgress, setSyncProgress] = useState(0);
    const [syncStats, setSyncStats] = useState({ done: 0, total: 0 });
    const [syncResult, setSyncResult] = useState<{success: boolean, message: string} | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);

    const handleManualSync = async () => {
        setIsSyncing(true);
        setSyncResult(null);
        setSyncProgress(0);
        setSyncStats({ done: 0, total: 0 });

        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;

        try {
            const res = await fetch(`http://${localServerIp}:3001/api/sync/queue`, { signal });
            if (!res.ok) throw new Error('Failed to fetch sync queue');
            
            const data = await res.json();
            if (!data.success) throw new Error('Invalid sync queue response');
            
            if (!data.queue || data.queue.length === 0) {
                setSyncResult({ success: true, message: 'All orders are already in the cloud.' });
                setIsSyncing(false);
                return;
            }

            const total = data.queue.length;
            setSyncStats({ done: 0, total });

            for (let i = 0; i < total; i++) {
                if (signal.aborted) {
                    throw new Error('AbortError');
                }

                const item = data.queue[i];
                try {
                    const orderRef = doc(db, 'orders', item.entityId);
                    const { _id, _rev, ...firestoreData } = item.data;
                    await setDoc(orderRef, { ...firestoreData, updatedAt: serverTimestamp() }, { merge: true });
                    
                    await fetch(`http://${localServerIp}:3001/api/sync/done`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ syncId: item._id }),
                        signal
                    });
                } catch (err: any) {
                    if (err.name === 'AbortError') throw err;
                    console.error('Error syncing individual order:', err);
                }

                setSyncStats({ done: i + 1, total });
                setSyncProgress(Math.floor(((i + 1) / total) * 100));
            }
            
            if (!signal.aborted) {
                // Purge deleted/synced orders to clean up local DB
                await fetch(`http://${localServerIp}:3001/api/sync/purge`, { method: 'POST', signal });
                setSyncResult({ success: true, message: 'Orders shifted to cloud successfully!' });
            }
        } catch (error: any) {
            if (error.name === 'AbortError' || error.message === 'AbortError') {
                setSyncResult({ success: false, message: 'Sync stopped by user.' });
            } else {
                console.error('Manual Sync Error:', error);
                setSyncResult({ success: false, message: 'Network error or local server unreachable.' });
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
                
                <div className="p-6 space-y-6 overflow-y-auto no-scrollbar">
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
                                    className={`flex items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all ${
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
                                    className={`flex items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all ${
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
                                className={`flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all ${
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
                                className={`flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all ${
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
                                className={`flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-xl border transition-all ${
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
                                    ? "Orders created locally are automatically shifted to the cloud database when internet is available."
                                    : "Orders remain locally until manually shifted. Use this to save bandwidth or review before upload."}
                            </p>
                        </div>

                        {/* Manual Sync Button */}
                        {!autoSync && isLocalFirst && (
                            <div className="mt-4 p-4 border border-dashed border-border-subtle rounded-xl bg-dark/20 flex flex-col items-center justify-center gap-3">
                                <p className="text-[10px] text-text-muted uppercase tracking-widest font-bold text-center">
                                    {isSyncing ? `Shifting ${syncStats.done} of ${syncStats.total} Orders...` : 'Manual Shift Available'}
                                </p>
                                
                                <div className="flex items-center gap-2 w-full">
                                    <button
                                        onClick={handleManualSync}
                                        disabled={!isServerOnline || isSyncing}
                                        className={`relative flex-1 py-2.5 px-4 font-black uppercase tracking-widest rounded-lg flex items-center justify-center gap-2 overflow-hidden transition-all shadow-lg ${
                                            isSyncing 
                                            ? 'bg-surface border border-border-subtle cursor-wait' 
                                            : 'bg-primary text-black hover:shadow-primary/20 hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100 disabled:cursor-not-allowed'
                                        }`}
                                    >
                                        {isSyncing && (
                                            <div 
                                                className="absolute left-0 top-0 bottom-0 bg-primary/40 transition-all duration-300 ease-out z-0"
                                                style={{ width: `${syncProgress}%` }}
                                            />
                                        )}
                                        <div className="relative z-10 flex items-center justify-center gap-2">
                                            {isSyncing ? (
                                                <>
                                                    <Activity size={16} className="animate-spin text-primary" />
                                                    <span className="text-text-main drop-shadow-md">
                                                        {syncProgress}% ({syncStats.done}/{syncStats.total})
                                                    </span>
                                                </>
                                            ) : (
                                                <>
                                                    <CloudUpload size={16} />
                                                    Shift to Cloud Now
                                                </>
                                            )}
                                        </div>
                                    </button>

                                    {isSyncing && (
                                        <button
                                            onClick={handleStopSync}
                                            className="p-2.5 rounded-lg bg-danger/10 text-danger border border-danger/20 hover:bg-danger hover:text-white transition-all shadow-sm"
                                            title="Stop Sync"
                                        >
                                            <Square size={18} fill="currentColor" />
                                        </button>
                                    )}
                                </div>
                                {syncResult && (
                                    <p className={`text-[10px] font-bold uppercase tracking-wider ${syncResult.success ? 'text-green-500' : 'text-danger'}`}>
                                        {syncResult.message}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
