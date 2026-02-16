const parseAt = (at: any): number => {
    if (!at) return 0;
    if (at.seconds) return at.seconds * 1000; // Firebase Timestamp
    const date = new Date(at);
    return isNaN(date.getTime()) ? 0 : date.getTime();
};

import { useState, useMemo } from 'react';
import {
    Users,
    ShoppingCart,
    CreditCard,
    CheckCircle2,
    Search,
    Clock,
    ArrowRightCircle,
    HandCoins,
    Filter,
    ArrowUpDown
} from 'lucide-react';
import { format } from 'date-fns';

interface OrderAnalyticsProps {
    orders: any[];
    onOrderClick?: (order: any) => void;
}

type SortField = 'at' | 'total' | 'action' | 'orderId';
type SortOrder = 'asc' | 'desc';

export default function OrderAnalytics({ orders, onOrderClick }: OrderAnalyticsProps) {
    const [selectedStaff, setSelectedStaff] = useState('All Staff');
    const [staffSearch, setStaffSearch] = useState('');

    // Advanced Filtering States
    const [sortField, setSortField] = useState<SortField>('at');
    const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
    const [actionFilter, setActionFilter] = useState('all');
    const [logSearch, setLogSearch] = useState('');

    // 1. Process all activities from orders' timelines
    const staffData = useMemo(() => {
        const stats: Record<string, {
            placed: number;
            paid: number;
            completed: number;
            cashCollected: number;
            totalActions: number;
            activities: any[];
        }> = {};

        orders.forEach(order => {
            const timeline = order.timeline || [];

            timeline.forEach((entry: any, index: number) => {
                const staffName = entry.user?.name || entry.staff?.name || 'System';
                if (!stats[staffName]) {
                    stats[staffName] = {
                        placed: 0,
                        paid: 0,
                        completed: 0,
                        cashCollected: 0,
                        totalActions: 0,
                        activities: []
                    };
                }

                stats[staffName].totalActions++;

                const action = entry.action || entry.status || 'unknown';
                const value = entry.value || entry.status || '';

                // Track Placed
                if (action === 'order_placed' || (index === 0 && (entry.status === 'pending' || action === 'created'))) {
                    stats[staffName].placed++;
                }

                // Track Paid
                if (action === 'payment_status_change' && value === 'paid') {
                    stats[staffName].paid++;
                    stats[staffName].cashCollected += Number(order.total || 0);
                }

                // Track Completed
                if (value === 'completed' || (action === 'status_change' && value === 'completed')) {
                    stats[staffName].completed++;
                }

                // Add to activities
                stats[staffName].activities.push({
                    orderId: order.orderNumber || order.id.slice(-6),
                    action,
                    value,
                    at: entry.at,
                    total: order.total,
                    staffName,
                    note: entry.note || '',
                    originalOrder: order
                });
            });
        });

        return stats;
    }, [orders]);

    const staffList = useMemo(() => {
        return ['All Staff', ...Object.keys(staffData).sort((a, b) => staffData[b].totalActions - staffData[a].totalActions)];
    }, [staffData]);

    const filteredStaffList = useMemo(() => {
        if (!staffSearch) return staffList;
        return staffList.filter(s => s.toLowerCase().includes(staffSearch.toLowerCase()));
    }, [staffList, staffSearch]);

    // Current metrics
    const currentStats = useMemo(() => {
        if (selectedStaff === 'All Staff') {
            return Object.values(staffData).reduce((acc, curr) => ({
                placed: acc.placed + curr.placed,
                paid: acc.paid + curr.paid,
                completed: acc.completed + curr.completed,
                cashCollected: acc.cashCollected + curr.cashCollected,
                totalActions: acc.totalActions + curr.totalActions,
            }), { placed: 0, paid: 0, completed: 0, cashCollected: 0, totalActions: 0 });
        }
        return staffData[selectedStaff] || { placed: 0, paid: 0, completed: 0, cashCollected: 0, totalActions: 0 };
    }, [staffData, selectedStaff]);

    // Logs for Audit Trail
    const rawLogs = useMemo(() => {
        if (selectedStaff === 'All Staff') {
            return Object.values(staffData).flatMap(s => s.activities);
        }
        return staffData[selectedStaff]?.activities || [];
    }, [staffData, selectedStaff]);

    // Processed Audit Trail (Search + Filter + Sort)
    const processedLogs = useMemo(() => {
        let filtered = rawLogs.filter(log => {
            const matchesSearch = !logSearch ||
                log.orderId.toLowerCase().includes(logSearch.toLowerCase()) ||
                log.action.toLowerCase().includes(logSearch.toLowerCase()) ||
                log.staffName.toLowerCase().includes(logSearch.toLowerCase());

            const matchesAction = actionFilter === 'all' || log.action === actionFilter;

            return matchesSearch && matchesAction;
        });

        return filtered.sort((a, b) => {
            let valA: any = a[sortField];
            let valB: any = b[sortField];

            // Safely parse date for sorting
            if (sortField === 'at') {
                valA = parseAt(valA);
                valB = parseAt(valB);
            }

            if (valA === valB) return 0;
            if (sortOrder === 'asc') return valA > valB ? 1 : -1;
            return valA < valB ? 1 : -1;
        });
    }, [rawLogs, logSearch, actionFilter, sortField, sortOrder]);

    const toggleSort = (field: SortField) => {
        if (sortField === field) {
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortOrder('desc');
        }
    };

    const actionOptions = useMemo(() => {
        const actions = Array.from(new Set(rawLogs.map(l => l.action)));
        return ['all', ...actions];
    }, [rawLogs]);

    return (
        <div className="flex flex-col gap-6 animate-in fade-in duration-500 overflow-x-hidden w-full max-w-full min-w-0">
            {/* Staff Selector Bar */}
            <div className="bg-surface border border-border-subtle rounded-3xl p-4 md:p-6 shadow-xl text-left">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                            <Users size={20} />
                        </div>
                        <div>
                            <h2 className="text-sm font-black text-text-main uppercase tracking-widest">Team Performance</h2>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-tighter italic">Live analysis of staff actions in current view</p>
                        </div>
                    </div>

                    <div className="relative group w-full md:w-[280px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted transition-colors group-focus-within:text-primary" size={14} />
                        <input
                            type="text"
                            placeholder="Locate staff member..."
                            value={staffSearch}
                            onChange={(e) => setStaffSearch(e.target.value)}
                            className="w-full bg-surface-light border border-border-subtle rounded-xl py-3 pl-10 pr-4 text-[10px] font-black uppercase tracking-widest focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all"
                        />
                    </div>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-4 pt-2 px-1 touch-pan-x">
                    {filteredStaffList.map(staff => (
                        <button
                            key={staff}
                            onClick={() => setSelectedStaff(staff)}
                            className={`px-5 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest whitespace-nowrap transition-all border shadow-sm cursor-pointer shrink-0 ${selectedStaff === staff
                                ? 'bg-primary text-black border-primary scale-105 shadow-primary/20'
                                : 'bg-surface-light text-text-muted border-border-subtle hover:border-primary/40 hover:text-text-main'}`}
                        >
                            {staff}
                        </button>
                    ))}
                </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 px-1">
                <AnalyticsCard
                    title="Orders Placed"
                    value={currentStats.placed}
                    icon={<ShoppingCart size={24} />}
                    color="primary"
                    subtitle="Initial Entries"
                />
                <AnalyticsCard
                    title="Payments Processed"
                    value={currentStats.paid}
                    icon={<CreditCard size={24} />}
                    color="emerald"
                    subtitle="Billing Actions"
                />
                <AnalyticsCard
                    title="Cash Revenue"
                    value={`${currentStats.cashCollected.toLocaleString()}`}
                    icon={<HandCoins size={24} />}
                    color="amber"
                    subtitle="Collected Hand"
                />
                <AnalyticsCard
                    title="Orders Completed"
                    value={currentStats.completed}
                    icon={<CheckCircle2 size={24} />}
                    color="blue"
                    subtitle="Fulfillment Syncs"
                />
            </div>

            {/* Advanced Audit Trail Section */}
            <div className="bg-surface border border-border-subtle rounded-3xl md:rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col w-full max-w-full min-w-0">
                <div className="p-6 md:p-8 border-b border-border-subtle bg-surface-light flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex-1 min-w-0 flex items-center gap-4 text-left">
                        <div className="size-10 md:size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                            <Clock size={24} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base md:text-lg font-black text-text-main uppercase tracking-tighter truncate">Audit Logs</h3>
                            <p className="text-[9px] md:text-[10px] text-text-muted font-bold uppercase tracking-widest truncate">{selectedStaff === 'All Staff' ? 'Aggregate history for all users' : `Action history for ${selectedStaff}`}</p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        {/* Internal Log Search */}
                        <div className="relative group w-full sm:min-w-[200px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={12} />
                            <input
                                type="text"
                                placeholder="Logs search..."
                                value={logSearch}
                                onChange={(e) => setLogSearch(e.target.value)}
                                className="w-full bg-surface border border-border-subtle rounded-xl py-2 pl-9 pr-4 text-[9px] font-black uppercase tracking-widest outline-none focus:border-primary/50 transition-all"
                            />
                        </div>

                        {/* Action Filter */}
                        <div className="relative w-full sm:min-w-[140px]">
                            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={12} />
                            <select
                                value={actionFilter}
                                onChange={(e) => setActionFilter(e.target.value)}
                                className="w-full bg-surface border border-border-subtle rounded-xl py-2 pl-9 pr-4 text-[9px] font-black uppercase tracking-widest outline-none appearance-none focus:border-primary/50 cursor-pointer"
                            >
                                <option value="all">Actions</option>
                                {actionOptions.filter(a => a !== 'all').map(opt => (
                                    <option key={opt} value={opt}>{opt.replace('_', ' ')}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                <div className="w-full overflow-x-auto custom-scrollbar-horizontal scrollbar-thin">
                    <table className="w-full text-left border-collapse min-w-[800px]">
                        <thead className="bg-surface-light/50 text-[9px] font-black text-text-muted uppercase tracking-[0.2em] border-b border-border-subtle">
                            <tr>
                                <th onClick={() => toggleSort('action')} className="px-4 md:px-8 py-5 cursor-pointer hover:text-primary transition-colors group whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                        Action Type
                                        <ArrowUpDown size={10} className={`${sortField === 'action' ? 'text-primary' : 'opacity-20 group-hover:opacity-100'}`} />
                                    </div>
                                </th>
                                {selectedStaff === 'All Staff' && (
                                    <th className="px-4 md:px-8 py-5 whitespace-nowrap">Subject</th>
                                )}
                                <th onClick={() => toggleSort('orderId')} className="px-4 md:px-8 py-5 cursor-pointer hover:text-primary transition-colors group whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                        Ref #
                                        <ArrowUpDown size={10} className={`${sortField === 'orderId' ? 'text-primary' : 'opacity-20 group-hover:opacity-100'}`} />
                                    </div>
                                </th>
                                <th onClick={() => toggleSort('at')} className="px-4 md:px-8 py-5 cursor-pointer hover:text-primary transition-colors group whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                        Timestamp
                                        <ArrowUpDown size={10} className={`${sortField === 'at' ? 'text-primary' : 'opacity-20 group-hover:opacity-100'}`} />
                                    </div>
                                </th>
                                <th onClick={() => toggleSort('total')} className="px-4 md:px-8 py-5 text-right cursor-pointer hover:text-primary transition-colors group whitespace-nowrap">
                                    <div className="flex items-center justify-end gap-2">
                                        Valuation
                                        <ArrowUpDown size={10} className={`${sortField === 'total' ? 'text-primary' : 'opacity-20 group-hover:opacity-100'}`} />
                                    </div>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle/50">
                            {processedLogs.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-8 py-20 text-center">
                                        <div className="flex flex-col items-center gap-2 text-text-muted">
                                            <Search size={32} className="opacity-20" />
                                            <span className="text-xs font-black uppercase tracking-widest">No matching activities found</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                processedLogs.map((act, i) => {
                                    const getActionLabel = () => {
                                        switch (act.action) {
                                            case 'order_placed': return 'Order Punched';
                                            case 'order_updated': return 'Items Modified';
                                            case 'status_change': return `Stage: ${act.value.replace('_', ' ')}`;
                                            case 'payment_status_change': return act.note === 'Paid at Counter' ? 'Billed: Counter' : `Billed: ${act.value}`;
                                            default: return act.action.replace('_', ' ');
                                        }
                                    };

                                    const timeMs = parseAt(act.at);

                                    return (
                                        <tr key={i} className="group hover:bg-primary/[0.03] transition-all">
                                            <td className="px-4 md:px-8 py-5">
                                                <div className="flex flex-col">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <ArrowRightCircle size={12} className="text-primary group-hover:translate-x-1 transition-transform" />
                                                        <span className="text-[10px] md:text-[11px] font-black text-text-main uppercase tracking-tight">
                                                            {getActionLabel()}
                                                        </span>
                                                    </div>
                                                    {act.note && (
                                                        <span className="text-[8px] font-bold text-text-muted bg-surface-light px-1.5 py-0.5 rounded w-fit uppercase">
                                                            {act.note}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            {selectedStaff === 'All Staff' && (
                                                <td className="px-4 md:px-8 py-5">
                                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest">{act.staffName}</span>
                                                </td>
                                            )}
                                            <td className="px-4 md:px-8 py-5">
                                                <button
                                                    onClick={() => onOrderClick?.(act.originalOrder)}
                                                    className="text-[10px] font-bold text-text-muted hover:text-primary transition-colors cursor-pointer lowercase tracking-tighter"
                                                >
                                                    #{act.orderId}
                                                </button>
                                            </td>
                                            <td className="px-4 md:px-8 py-5">
                                                <div className="flex flex-col">
                                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest">
                                                        {timeMs > 0 ? format(new Date(timeMs), 'HH:mm:ss') : 'N/A'}
                                                    </span>
                                                    <span className="text-[8px] font-bold text-text-muted uppercase">
                                                        {timeMs > 0 ? format(new Date(timeMs), 'MMM dd') : ''}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-4 md:px-8 py-5 text-right">
                                                <span className="text-[10px] md:text-[11px] font-black text-primary px-3 py-1 rounded-lg bg-primary/5 border border-primary/10 whitespace-nowrap">
                                                    {act.total ? `${Number(act.total).toLocaleString()}` : '-'}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="p-6 bg-surface-light/30 border-t border-border-subtle flex items-center justify-between">
                    <span className="text-[9px] font-black text-text-muted uppercase tracking-[0.2em]">Showing {processedLogs.length} activity records</span>
                    <button
                        onClick={() => {
                            setLogSearch('');
                            setActionFilter('all');
                            setSortField('at');
                            setSortOrder('desc');
                        }}
                        className="text-[9px] font-black text-primary uppercase tracking-widest hover:underline cursor-pointer"
                    >
                        Clear All Filters
                    </button>
                </div>
            </div>
        </div>
    );
}

function AnalyticsCard({ title, value, icon, color, subtitle }: any) {
    const colors: any = {
        primary: 'text-primary bg-primary/10 border-primary/20',
        emerald: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
        amber: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
        blue: 'text-blue-500 bg-blue-500/10 border-blue-500/20'
    };

    return (
        <div className="bg-surface border border-border-subtle rounded-3xl p-6 relative overflow-hidden group hover:border-primary/30 transition-all shadow-lg text-left">
            <div className="flex justify-between items-start mb-4">
                <div className={`p-4 rounded-2xl border ${colors[color]} group-hover:scale-110 transition-transform`}>
                    {icon}
                </div>
                <div className="bg-surface-light border border-border-subtle px-2.5 py-1.5 rounded-lg text-[8px] font-black text-text-muted uppercase tracking-[0.2em]">
                    {subtitle}
                </div>
            </div>
            <div>
                <h4 className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-1.5">{title}</h4>
                <div className="text-2xl md:text-3xl lg:text-4xl font-black text-text-main tracking-tighter leading-none">{value}</div>
            </div>
            <div className={`absolute bottom-0 left-0 w-full h-1.5 opacity-20 transition-all ${color === 'primary' ? 'bg-primary' : color === 'emerald' ? 'bg-emerald-500' : color === 'amber' ? 'bg-amber-500' : 'bg-blue-500'} group-hover:opacity-100`}></div>
        </div>
    );
}
