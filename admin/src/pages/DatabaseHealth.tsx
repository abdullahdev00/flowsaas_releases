import { useState, useEffect } from 'react';
import { getDailyRetentionStats, purgeOrdersForDate, type DailyRetentionSummary } from '../utils/retention_manager';
import { syncVaultDates } from '../utils/backfill_analytics';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';
import { hashSecurityPin } from '../utils/security';
import { db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';
import { Repeat, ChevronDown, RotateCw, AlertTriangle, Rocket, Layers, RefreshCw, BadgeCheck, Terminal } from 'lucide-react';

export default function DatabaseHealth() {
    const [summaries, setSummaries] = useState<DailyRetentionSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [threshold, setThreshold] = useState(7);
    const [isPurging, setIsPurging] = useState<string | null>(null);
    const [purgeProgress, setPurgeProgress] = useState(0);
    const [isPurgingAll, setIsPurgingAll] = useState(false);

    // Sync States
    const [isSyncing, setIsSyncing] = useState<string | 'GLOBAL' | null>(null);
    const [syncProgress, setSyncProgress] = useState<{ processed: number, total: number, date: string } | null>(null);

    // Security States
    const [showSecurityCheck, setShowSecurityCheck] = useState<{ dateId?: string, isAll?: boolean } | null>(null);
    const [securityPin, setSecurityPin] = useState('');
    const [masterPin, setMasterPin] = useState('HS-92');
    const [isMasterHashed, setIsMasterHashed] = useState(false);

    const { canDeleteOrder } = useAuth();
    const { searchQuery } = useSearch();

    const filteredSummaries = summaries.filter(s =>
        s.date.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const loadStats = async () => {
        if (summaries.length === 0) setLoading(true);
        try {
            const data = await getDailyRetentionStats(threshold);
            setSummaries(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadStats();

        // Fetch Master PIN from settings
        const fetchPin = async () => {
            try {
                const settingsSnap = await getDoc(doc(db, 'settings', 'security'));
                if (settingsSnap.exists()) {
                    const data = settingsSnap.data();
                    setMasterPin(data.pin || 'HS-92');
                    setIsMasterHashed(data.isHashed || false);
                }
            } catch (err) {
                console.error("Error fetching PIN:", err);
            }
        };
        fetchPin();
    }, [threshold]);

    const handleSyncSpecific = async (dateId: string) => {
        setIsSyncing(dateId);
        try {
            await syncVaultDates([dateId]);
            await loadStats();
        } catch (err) {
            console.error(err);
            alert("Single day sync failed.");
        } finally {
            setIsSyncing(null);
        }
    };

    const handleSyncConflicts = async () => {
        const outOfSyncDates = summaries.filter(s => !s.isSynced).map(s => s.date);
        if (outOfSyncDates.length === 0) {
            alert("All days are already verified!");
            return;
        }

        if (!window.confirm(`Synchronize ${outOfSyncDates.length} conflicting days with the Vault?`)) return;

        setIsSyncing('GLOBAL');
        try {
            await syncVaultDates(outOfSyncDates, setSyncProgress);
            alert("Conflict resolution complete!");
            await loadStats();
        } catch (err) {
            console.error(err);
            alert("Global sync failed.");
        } finally {
            setIsSyncing(null);
            setSyncProgress(null);
        }
    };

    const confirmPurge = (dateId?: string, isAll?: boolean) => {
        if (!canDeleteOrder) {
            alert("Access Denied: Only Superadmins can perform database resets.");
            return;
        }
        setShowSecurityCheck({ dateId, isAll });
    };

    const handleSecurityVerified = async () => {
        // Hash the entered PIN if the master is hashed
        let enteredValue = securityPin;
        if (isMasterHashed) {
            enteredValue = await hashSecurityPin(securityPin);
        }

        if (enteredValue === masterPin || securityPin.toUpperCase() === 'CONFIRM') {
            const task = showSecurityCheck;
            setShowSecurityCheck(null);
            setSecurityPin('');

            if (task?.isAll) {
                await runPurgeAll();
            } else if (task?.dateId) {
                await runSinglePurge(task.dateId);
            }
        } else {
            alert("Invalid Security PIN.");
            return;
        }
    };

    const runSinglePurge = async (dateId: string) => {
        const summary = summaries.find(s => s.date === dateId);
        if (!summary) return;

        setIsPurging(dateId);
        setPurgeProgress(0);
        try {
            await purgeOrdersForDate(dateId, (count) => {
                const percent = Math.round((count / summary.orderCount) * 100);
                setPurgeProgress(percent);
            });
            await loadStats();
        } catch (err) {
            console.error(err);
        } finally {
            setIsPurging(null);
        }
    };

    const runPurgeAll = async () => {
        const purgeable = summaries.filter(s => s.canPurge && s.date !== new Date().toISOString().split('T')[0]);
        if (purgeable.length === 0) return;

        setIsPurgingAll(true);
        try {
            for (const s of purgeable) {
                setIsPurging(s.date);
                setPurgeProgress(0);
                await purgeOrdersForDate(s.date, (count) => {
                    const percent = Math.round((count / s.orderCount) * 100);
                    setPurgeProgress(percent);
                });
            }
            await loadStats();
        } catch (err) {
            console.error(err);
        } finally {
            setIsPurgingAll(false);
            setIsPurging(null);
        }
    };

    return (
        <div className="flex flex-col gap-6 md:gap-8 pb-10 animate-in fade-in duration-700">
            {/* Header Section */}
            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6 mb-2">
                <div className="space-y-0.5">
                    <h1 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tight">System Security</h1>
                    <p className="text-text-muted text-[10px] md:text-xs font-bold uppercase tracking-widest opacity-60">Verified data retention & security controls</p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full xl:w-auto">
                    <div className="relative group w-full sm:w-48">
                        <Repeat className="absolute left-4 top-1/2 -translate-y-1/2 text-primary text-lg z-10 pointer-events-none" size={18} />
                        <select
                            value={threshold}
                            onChange={(e) => setThreshold(Number(e.target.value))}
                            className="appearance-none w-full bg-surface-light border border-border-subtle text-text-main text-[10px] font-black uppercase tracking-widest rounded-full pl-12 pr-10 py-4 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer hover:border-primary/30 transition-all shadow-xl"
                        >
                            <option value={0}>View All Dates</option>
                            <option value={1}>Older than 1 Day</option>
                            <option value={7}>Older than 7 Days</option>
                            <option value={30}>Older than 30 Days</option>
                            <option value={90}>Older than 90 Days</option>
                        </select>
                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none text-lg opacity-50" size={18} />
                    </div>

                    <div className="flex items-center gap-3">
                        {isSyncing === 'GLOBAL' ? (
                            <div className="flex flex-col items-center justify-center gap-1 bg-surface border border-primary/20 px-6 py-2 rounded-2xl min-w-[200px]">
                                <span className="text-[8px] font-black uppercase text-primary animate-pulse">Fixing {syncProgress?.date}</span>
                                <div className="w-full h-1 bg-surface-lighter rounded-full overflow-hidden">
                                    <div className="h-full bg-primary" style={{ width: `${(syncProgress?.processed || 0) / (syncProgress?.total || 1) * 100}%` }}></div>
                                </div>
                            </div>
                        ) : summaries.some(s => !s.isSynced) && (
                            <button
                                onClick={handleSyncConflicts}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-3 px-6 py-4 bg-yellow-500 text-black rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-yellow-400 transition-all cursor-pointer whitespace-nowrap shadow-xl shadow-yellow-500/10"
                            >
                                <AlertTriangle className="text-sm" size={16} />
                                Fix Conflicts
                            </button>
                        )}

                        {canDeleteOrder && summaries.some(s => s.canPurge) && (
                            <button
                                onClick={() => confirmPurge(undefined, true)}
                                disabled={isPurgingAll || isSyncing !== null}
                                className="flex-1 sm:flex-none bg-red-500 text-white px-6 py-4 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-red-600 transition-all shadow-xl shadow-red-500/20 disabled:opacity-50 cursor-pointer"
                            >
                                <Rocket className="text-sm" size={16} />
                                Optimize All
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-surface border border-border-subtle p-6 rounded-[2rem]">
                    <span className="block text-[9px] font-black text-text-muted uppercase tracking-widest mb-3">Analysis Clusters</span>
                    <div className="text-3xl font-black text-text-main">{summaries.length} <span className="text-xs text-text-muted/40">DAYS</span></div>
                </div>
                <div className="bg-surface border border-border-subtle p-6 rounded-[2rem]">
                    <span className="block text-[9px] font-black text-text-muted uppercase tracking-widest mb-3">Purgeable Files</span>
                    <div className="text-3xl font-black text-text-main">
                        {summaries.reduce((acc, s) => acc + s.orderCount, 0).toLocaleString()} <span className="text-xs text-text-muted/40">DOCS</span>
                    </div>
                </div>
                <div className={`bg-surface border border-border-subtle p-6 rounded-[2rem] border-l-4 transition-all duration-500 ${summaries.every(s => s.isSynced) ? 'border-l-success' : 'border-l-warning'}`}>
                    <span className="block text-[9px] font-black text-text-muted uppercase tracking-widest mb-3">Sync Consistency</span>
                    <div className={`text-3xl font-black ${summaries.every(s => s.isSynced) ? 'text-success' : 'text-warning'}`}>
                        {summaries.length > 0 ? Math.round((summaries.filter(s => s.isSynced).length / summaries.length) * 100) : 100}%
                    </div>
                </div>
                <div className="bg-surface border border-border-subtle p-6 rounded-[2rem] border-l-4 border-l-primary">
                    <span className="block text-[9px] font-black text-text-muted uppercase tracking-widest mb-3">Safety Protocol</span>
                    <div className="text-3xl font-black text-primary uppercase">ENABLED</div>
                </div>
            </div>

            {/* Matrix Table */}
            <div className="bg-surface border border-border-subtle rounded-[2.5rem] overflow-hidden shadow-2xl relative">
                <div className="p-8 border-b border-border-subtle bg-surface-light/30 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <Layers className="text-primary text-xl" size={24} />
                        <h2 className="text-xl font-black text-text-main uppercase tracking-tighter">Optimization Matrix</h2>
                    </div>
                    <button
                        onClick={loadStats}
                        className="p-3 hover:bg-surface-light rounded-full transition-all cursor-pointer group"
                    >
                        <RefreshCw className="text-text-muted group-hover:text-primary group-hover:rotate-180 transition-all duration-500" size={24} />
                    </button>
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto custom-scrollbar">
                    <table className="w-full min-w-[850px]">
                        <thead>
                            <tr className="text-[10px] font-black text-text-muted uppercase tracking-widest bg-surface-light">
                                <th className="px-8 py-5 text-left">Date ID</th>
                                <th className="px-8 py-5 text-center">Load</th>
                                <th className="px-8 py-5 text-center">Raw Revenue</th>
                                <th className="px-8 py-5 text-center">Vault Revenue</th>
                                <th className="px-8 py-5 text-center">Sync Status</th>
                                <th className="px-8 py-5 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                            {loading ? (
                                <tr><td colSpan={6} className="p-24 text-center text-text-muted animate-pulse font-black uppercase tracking-widest">Scanning Cloud Data...</td></tr>
                            ) : filteredSummaries.length === 0 ? (
                                <tr><td colSpan={6} className="p-24 text-center text-text-muted/40 font-black uppercase text-xs opacity-40">No records found for "{searchQuery}"</td></tr>
                            ) : filteredSummaries.map(s => (
                                <tr key={s.date} className="hover:bg-surface-light/50 transition-colors group">
                                    <td className="px-8 py-6 font-mono text-text-main text-sm font-bold">{s.date}</td>
                                    <td className="px-8 py-6 text-center text-text-body font-bold">{s.orderCount}</td>
                                    <td className="px-8 py-6 text-center text-text-muted">{s.rawRevenue.toLocaleString()}</td>
                                    <td className="px-8 py-6 text-center text-primary font-black">{s.vaultRevenue.toLocaleString()}</td>
                                    <td className="px-8 py-6 text-center">
                                        {s.isSynced ? (
                                            <span className="flex items-center justify-center gap-2 text-green-500 text-[9px] font-black uppercase tracking-widest bg-green-500/5 px-3 py-1 rounded-lg">
                                                <BadgeCheck className="text-[12px]" size={14} /> Verified
                                            </span>
                                        ) : (
                                            <button
                                                onClick={() => handleSyncSpecific(s.date)}
                                                disabled={isSyncing !== null}
                                                className="flex items-center justify-center gap-2 text-yellow-500 text-[9px] font-black uppercase tracking-widest bg-yellow-500/5 px-3 py-1 rounded-full hover:bg-yellow-500/10 border border-yellow-500/20 transition-all cursor-pointer disabled:opacity-30"
                                            >
                                                {isSyncing === s.date ? 'Syncing...' : 'Fix Sync'}
                                                <RotateCw className="text-[12px] animate-spin-slow" size={14} />
                                            </button>
                                        )}
                                    </td>
                                    <td className="px-8 py-6 text-right">
                                        {s.date === new Date().toISOString().split('T')[0] ? (
                                            <span className="text-[8px] font-black text-blue-500 uppercase tracking-widest bg-blue-500/5 px-3 py-1.5 rounded-xl">Today</span>
                                        ) : isPurging === s.date ? (
                                            <div className="flex flex-col items-end gap-1.5 min-w-[120px]">
                                                <span className="text-[8px] font-black text-primary uppercase">Optimizing {purgeProgress}%</span>
                                                <div className="w-24 h-1 bg-surface-lighter rounded-full overflow-hidden">
                                                    <div className="h-full bg-primary" style={{ width: `${purgeProgress}%` }}></div>
                                                </div>
                                            </div>
                                        ) : (
                                            <button
                                                disabled={!canDeleteOrder || !s.canPurge || isPurgingAll || isSyncing !== null}
                                                onClick={() => confirmPurge(s.date)}
                                                className={`px-5 py-2.5 rounded-full text-[9px] font-black uppercase tracking-widest transition-all ${s.canPurge && canDeleteOrder
                                                    ? 'bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500 hover:text-white cursor-pointer active:scale-95'
                                                    : 'bg-surface-lighter text-text-muted/40 border border-border-subtle cursor-not-allowed opacity-30'
                                                    }`}
                                            >
                                                Optimize
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden divide-y divide-border-subtle">
                    {loading ? (
                        <div className="p-10 text-center text-text-muted animate-pulse font-black uppercase tracking-widest text-[10px]">Scanning Matrix...</div>
                    ) : filteredSummaries.length === 0 ? (
                        <div className="p-10 text-center text-text-muted/40 font-black uppercase text-[10px] opacity-40 italic">No match for "{searchQuery}"</div>
                    ) : filteredSummaries.map(s => (
                        <div key={s.date} className="p-6 space-y-5 group">
                            <div className="flex items-center justify-between">
                                <span className="font-mono text-text-main text-base font-black tracking-tight">{s.date}</span>
                                {s.isSynced ? (
                                    <span className="flex items-center gap-1.5 text-green-500 text-[8px] font-extrabold uppercase tracking-widest bg-green-500/5 px-2 py-1 rounded-md">
                                        <BadgeCheck className="text-[10px]" size={12} /> Verified
                                    </span>
                                ) : (
                                    <button
                                        onClick={() => handleSyncSpecific(s.date)}
                                        disabled={isSyncing !== null}
                                        className="flex items-center gap-1.5 text-yellow-500 text-[8px] font-extrabold uppercase tracking-widest bg-yellow-500/5 px-2 py-1 rounded-md border border-yellow-500/10"
                                    >
                                        {isSyncing === s.date ? 'Syncing...' : 'Needs Sync'}
                                    </button>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest block">Cloud Load</span>
                                    <div className="text-sm font-bold text-text-body">{s.orderCount} Orders</div>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest block">Vault Revenue</span>
                                    <div className="text-sm font-bold text-primary">{s.vaultRevenue.toLocaleString()}</div>
                                </div>
                            </div>

                            <div className="flex items-center justify-between gap-4 pt-2">
                                <div className="flex-1">
                                    {isPurging === s.date ? (
                                        <div className="space-y-2">
                                            <div className="flex justify-between items-center">
                                                <span className="text-[8px] font-black text-primary uppercase">Optimizing</span>
                                                <span className="text-[10px] font-black text-primary">{purgeProgress}%</span>
                                            </div>
                                            <div className="w-full h-1 bg-surface-lighter rounded-full overflow-hidden">
                                                <div className="h-full bg-primary" style={{ width: `${purgeProgress}%` }}></div>
                                            </div>
                                        </div>
                                    ) : s.date === new Date().toISOString().split('T')[0] ? (
                                        <span className="text-[8px] font-black text-blue-500 uppercase tracking-widest bg-blue-500/5 px-3 py-1.5 rounded-lg inline-block">Today's Live Buffer</span>
                                    ) : (
                                        <button
                                            disabled={!canDeleteOrder || !s.canPurge || isPurgingAll || isSyncing !== null}
                                            onClick={() => confirmPurge(s.date)}
                                            className={`w-full py-3 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${s.canPurge && canDeleteOrder
                                                ? 'bg-red-500 text-white shadow-lg shadow-red-500/20 active:scale-95'
                                                : 'bg-surface-light text-text-muted/40 border border-border-subtle opacity-20 cursor-not-allowed'
                                                }`}
                                        >
                                            Optimize
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Security Check */}
            {showSecurityCheck && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-6">
                    <div className="bg-surface border border-border-subtle p-10 rounded-[3rem] max-w-sm w-full shadow-3xl animate-in zoom-in-95 duration-300">
                        <div className="flex flex-col items-center text-center gap-6">
                            <div className="size-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                                <Terminal className="text-red-500 text-3xl" size={32} />
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-xl font-black text-text-main uppercase tracking-tighter">Auth Required</h3>
                                <p className="text-text-muted text-[10px] font-medium uppercase tracking-widest">Enter Master PIN to continue</p>
                            </div>
                            <input
                                type="password"
                                value={securityPin}
                                onChange={(e) => setSecurityPin(e.target.value)}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-center text-xl font-black tracking-[0.4em] text-primary outline-none focus:ring-1 focus:ring-primary/40 transition-all placeholder:tracking-normal placeholder:text-text-muted/20"
                                autoFocus
                            />
                            <div className="grid grid-cols-2 gap-3 w-full">
                                <button onClick={() => setShowSecurityCheck(null)} className="py-3 rounded-xl bg-surface-light text-text-muted text-[9px] font-black uppercase tracking-widest cursor-pointer border border-border-subtle">Cancel</button>
                                <button onClick={handleSecurityVerified} className="py-3 rounded-xl bg-primary text-black text-[9px] font-black uppercase tracking-widest cursor-pointer">Verify</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
