import { useOfflineSync } from '../../hooks/sqlite/useOfflineSync';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { Wifi, WifiOff, RefreshCw, Database } from 'lucide-react';

export default function OfflineSyncBanner() {
    const isSqliteLocalEnabled = useLocalServerStore(state => state.isSqliteLocalEnabled);
    const { isOnline, syncing, pendingCount, syncAll } = useOfflineSync();

    if (!isSqliteLocalEnabled) return null;

    return (
        <div className="bg-neutral-900 border-b border-neutral-800 px-4 py-2 text-xs flex items-center justify-between text-neutral-300 transition-all duration-300">
            <div className="flex items-center gap-3">
                {/* Protocol Badge */}
                <div className="flex items-center gap-1.5 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-full font-medium border border-amber-500/20">
                    <Database className="w-3.5 h-3.5" />
                    <span>SQLite Protocol Active</span>
                </div>

                {/* Connection Status */}
                <div className="flex items-center gap-1.5 font-medium">
                    {isOnline ? (
                        <>
                            <Wifi className="w-4 h-4 text-emerald-500" />
                            <span className="text-emerald-400">Online Mode</span>
                        </>
                    ) : (
                        <>
                            <WifiOff className="w-4 h-4 text-rose-500 animate-pulse" />
                            <span className="text-rose-400">Offline Mode (Local)</span>
                        </>
                    )}
                </div>
            </div>

            {/* Sync Progress / Action */}
            <div className="flex items-center gap-3">
                {pendingCount > 0 ? (
                    <span className="text-amber-400 font-medium animate-pulse">
                        {pendingCount} unsynced changes
                    </span>
                ) : (
                    <span className="text-neutral-500">All local data synced</span>
                )}

                {isOnline && (
                    <button
                        onClick={syncAll}
                        disabled={syncing}
                        className="flex items-center gap-1.5 bg-neutral-800 hover:bg-neutral-700 active:scale-95 disabled:opacity-50 disabled:pointer-events-none text-white px-3 py-1 rounded transition-all duration-200 cursor-pointer font-medium"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                        <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
                    </button>
                )}
            </div>
        </div>
    );
}
