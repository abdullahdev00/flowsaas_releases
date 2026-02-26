import { useState, useEffect, useMemo } from 'react';
import {
    X,
    Timer,
    Clock,
    CheckCircle2,
    XCircle,
    ChevronLeft,
    ChevronRight,
    DollarSign,
    TrendingUp,
    History,
    AlertCircle,
    LayoutDashboard
} from 'lucide-react';
import { db } from '../../firebase';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { format, startOfWeek, endOfWeek, subMonths } from 'date-fns';
import type { Staff, AttendanceRecord } from './types';

interface StaffAnalyticsProps {
    isOpen: boolean;
    onClose: () => void;
    staff: Staff | null;
    onTogglePaid?: (staff: Staff, date: string) => void;
}

export default function StaffAnalytics({ isOpen, onClose, staff, onTogglePaid }: StaffAnalyticsProps) {
    const [, setLoading] = useState(true);
    const [timeRange, setTimeRange] = useState<'week' | 'month'>('month');
    const [currentDate, setCurrentDate] = useState(new Date());
    const [records, setRecords] = useState<AttendanceRecord[]>([]);
    const [transactions, setTransactions] = useState<any[]>([]);

    useEffect(() => {
        if (isOpen && staff) {
            Promise.all([fetchAttendance(), fetchTransactions()]);
        }
    }, [isOpen, staff, timeRange, currentDate]);

    const fetchTransactions = async () => {
        if (!staff) return;
        try {
            const q = query(
                collection(db, 'finance_transactions'),
                where('entityId', '==', staff.email),
                orderBy('date', 'desc')
            );
            const snapshot = await getDocs(q);
            setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        } catch (error) {
            console.error("Error fetching Transactions:", error);
        }
    };

    const fetchAttendance = async () => {
        if (!staff) return;
        setLoading(true);
        try {
            // We fetch by Month because it's an equality match (fast, no custom index needed)
            // 'month' field is stored as 'yyyy-MM'
            let targetMonths = [format(currentDate, 'yyyy-MM')];

            // If weekly view spans two months, add the other month
            if (timeRange === 'week') {
                const start = startOfWeek(currentDate, { weekStartsOn: 1 });
                const end = endOfWeek(currentDate, { weekStartsOn: 1 });
                const startMonth = format(start, 'yyyy-MM');
                const endMonth = format(end, 'yyyy-MM');
                if (startMonth !== endMonth) {
                    targetMonths = [startMonth, endMonth];
                }
            }

            let allFetched: AttendanceRecord[] = [];

            // Execute queries in parallel if multiple months
            await Promise.all(targetMonths.map(async (monthStr) => {
                const q = query(
                    collection(db, 'staff_attendance'),
                    where('staffEmail', '==', staff.email),
                    where('month', '==', monthStr)
                );
                const snapshot = await getDocs(q);
                const monthRecords = snapshot.docs.map(doc => doc.data() as AttendanceRecord);
                allFetched = [...allFetched, ...monthRecords];
            }));

            // Filter for Week view if needed
            if (timeRange === 'week') {
                const start = format(startOfWeek(currentDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
                const end = format(endOfWeek(currentDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
                allFetched = allFetched.filter(r => r.date >= start && r.date <= end);
            }

            // Sort by date ascending (in memory)
            allFetched.sort((a, b) => a.date.localeCompare(b.date));

            setRecords(allFetched);
        } catch (error) {
            console.error("Error fetching analytics:", error);
        } finally {
            setLoading(false);
        }
    };

    // --- Calculations ---
    // --- Calculations ---
    const stats = useMemo(() => {
        let present = 0;
        let absent = 0;
        let leave = 0;
        let halfDay = 0;
        let lates = 0;
        let totalDurationMs = 0;
        let paidDays = 0;

        records.forEach(r => {
            if (r.status === 'present') present++;
            if (r.status === 'half-day') halfDay++;
            if (r.status === 'absent') absent++;
            if (r.status === 'leave') leave++;
            if (r.isLate) lates++;
            if (r.isPaid) paidDays++;

            const checkIn = r.checkInTime?.toDate ? r.checkInTime.toDate() : null;
            const checkOut = r.checkOutTime?.toDate ? r.checkOutTime.toDate() : null;
            if (checkIn && checkOut) {
                totalDurationMs += (checkOut.getTime() - checkIn.getTime());
            }
        });

        // Real financial data
        const paidInDateRange = transactions
            .filter(t => {
                const tDate = String(t.date || '');
                if (timeRange === 'week') {
                    const start = format(startOfWeek(currentDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
                    const end = format(endOfWeek(currentDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
                    return tDate >= start && tDate <= end;
                } else {
                    const monthStr = format(currentDate, 'yyyy-MM');
                    return tDate.startsWith(monthStr);
                }
            })
            .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

        // Simple salary estimation
        let earnedSalary = 0;
        let totalSalary = staff?.salary?.amount || 0;

        if (staff?.salary?.frequency === 'monthly') {
            const daysInMonth = 30; // standardizing
            const dailyRate = totalSalary / daysInMonth;
            earnedSalary = (present * dailyRate) + (leave * dailyRate) + (halfDay * (dailyRate / 2));
        } else if (staff?.salary?.frequency === 'daily') {
            earnedSalary = (present * totalSalary) + (halfDay * (totalSalary / 2));
        }

        const totalHours = Math.floor(totalDurationMs / (1000 * 60 * 60));
        const totalMinutes = Math.floor((totalDurationMs % (1000 * 60 * 60)) / (1000 * 60));

        // Smart Indicators
        const percentagePaid = earnedSalary > 0 ? (paidInDateRange / earnedSalary) * 100 : 0;
        const remainingDue = Math.max(0, earnedSalary - paidInDateRange);

        return {
            present, absent, leave, halfDay, lates,
            totalHours, totalMinutes, earnedSalary,
            paidInDateRange, remainingDue, percentagePaid,
            paidDays
        };
    }, [records, staff, transactions, currentDate, timeRange]);




    if (!isOpen || !staff) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-sm transition-opacity" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-5xl h-[90vh] rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300">

                {/* Header */}
                <div className="p-6 md:p-8 flex items-center justify-between border-b border-border-subtle bg-surface z-10 shrink-0">
                    <div className="flex items-center gap-5">
                        <div className="size-16 rounded-3xl bg-primary/10 flex items-center justify-center text-primary font-black text-2xl border border-primary/20 shadow-inner">
                            {staff.displayName?.[0].toUpperCase()}
                        </div>
                        <div>
                            <h2 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tight leading-none mb-1">{staff.displayName}</h2>
                            <div className="flex flex-col md:flex-row md:items-center gap-1 md:gap-2">
                                <span className="text-sm text-text-muted font-medium">{staff.email}</span>
                                <span className="hidden md:inline text-border-subtle">•</span>
                                <span className="self-start md:self-auto text-[10px] font-black uppercase tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20">{staff.role}</span>
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={onClose}
                        className="size-10 rounded-full border border-border-subtle hover:bg-dark/20 text-text-muted hover:text-text-main flex items-center justify-center transition-all cursor-pointer"
                    >
                        <X className="size-6" />
                    </button>
                </div>

                {/* Content - Scrollable */}
                <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-8 scrollbar-thin scrollbar-thumb-border-subtle scrollbar-track-transparent">

                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
                        {/* LEFT: Controls & Attendance Stats */}
                        <div className="xl:col-span-2 space-y-6">
                            {/* Date Toggles */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-surface-light rounded-2xl p-2 border border-border-subtle w-full gap-4">
                                <div className="flex bg-dark/20 rounded-xl p-1 self-start sm:self-auto">
                                    <button
                                        onClick={() => setTimeRange('week')}
                                        className={`px-6 py-2 rounded-lg text-xs font-black uppercase tracking-widest transition-all cursor-pointer ${timeRange === 'week' ? 'bg-primary text-black shadow-lg' : 'text-text-muted hover:text-text-main'}`}
                                    >
                                        Weekly
                                    </button>
                                    <button
                                        onClick={() => setTimeRange('month')}
                                        className={`px-6 py-2 rounded-lg text-xs font-black uppercase tracking-widest transition-all cursor-pointer ${timeRange === 'month' ? 'bg-primary text-black shadow-lg' : 'text-text-muted hover:text-text-main'}`}
                                    >
                                        Monthly
                                    </button>
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-2 px-2 w-full sm:w-auto">
                                    <button onClick={() => setCurrentDate(d => timeRange === 'week' ? new Date(d.setDate(d.getDate() - 7)) : subMonths(d, 1))} className="p-2 hover:bg-dark/10 rounded-xl text-text-muted hover:text-text-main cursor-pointer border border-transparent hover:border-border-subtle transition-all"><ChevronLeft className="size-5" /></button>
                                    <span className="text-sm font-black text-text-main min-w-[120px] text-center uppercase tracking-wide">
                                        {format(currentDate, timeRange === 'week' ? "'Week of' MMM d" : 'MMMM yyyy')}
                                    </span>
                                    <button onClick={() => setCurrentDate(d => timeRange === 'week' ? new Date(d.setDate(d.getDate() + 7)) : new Date(d.setMonth(d.getMonth() + 1)))} className="p-2 hover:bg-dark/10 rounded-xl text-text-muted hover:text-text-main cursor-pointer border border-transparent hover:border-border-subtle transition-all"><ChevronRight className="size-5" /></button>
                                </div>
                            </div>

                            {/* Stats Grid */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                <div className="bg-green-500/10 border border-green-500/20 rounded-3xl p-5 flex flex-col justify-between aspect-[4/2.5]">
                                    <CheckCircle2 className="size-7 text-green-500 mb-2" />
                                    <div>
                                        <div className="text-3xl font-black text-text-main tracking-tighter">{stats.present}</div>
                                        <div className="text-[10px] font-black uppercase tracking-widest text-green-500 opacity-80">Present</div>
                                    </div>
                                </div>
                                <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-3xl p-5 flex flex-col justify-between aspect-[4/2.5]">
                                    <Clock className="size-7 text-yellow-500 mb-2" />
                                    <div>
                                        <div className="text-3xl font-black text-text-main tracking-tighter">{stats.halfDay}</div>
                                        <div className="text-[10px] font-black uppercase tracking-widest text-yellow-500 opacity-80">Half Days</div>
                                    </div>
                                </div>
                                <div className="bg-red-500/10 border border-red-500/20 rounded-3xl p-5 flex flex-col justify-between aspect-[4/2.5]">
                                    <XCircle className="size-7 text-red-500 mb-2" />
                                    <div>
                                        <div className="text-3xl font-black text-text-main tracking-tighter">{stats.absent}</div>
                                        <div className="text-[10px] font-black uppercase tracking-widest text-red-500 opacity-80">Absent</div>
                                    </div>
                                </div>
                                <div className="bg-primary/10 border border-primary/20 rounded-3xl p-5 flex flex-col justify-between aspect-[4/2.5]">
                                    <Timer className="size-7 text-primary mb-2" />
                                    <div>
                                        <div className="text-xl md:text-2xl font-black text-text-main tracking-tight">
                                            {stats.totalHours}<span className="text-xs font-bold opacity-70">h</span> {stats.totalMinutes}<span className="text-xs font-bold opacity-70">m</span>
                                        </div>
                                        <div className="text-[10px] font-black uppercase tracking-widest text-primary opacity-80">Total Time</div>
                                    </div>
                                </div>
                            </div>

                            {/* Detailed History Table */}
                            <div className="bg-surface-light border border-border-subtle rounded-3xl overflow-hidden shadow-xl">
                                <div className="p-4 border-b border-border-subtle flex items-center justify-between bg-dark/5">
                                    <div className="flex items-center gap-2">
                                        <History className="size-4 text-text-muted" />
                                        <span className="text-xs font-black text-text-muted uppercase tracking-widest">Attendance & Payout Logs</span>
                                    </div>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="bg-dark/10 text-[9px] font-black uppercase tracking-widest text-text-muted border-b border-border-subtle">
                                                <th className="p-4 pl-6">Date</th>
                                                <th className="p-4">Status</th>
                                                <th className="p-4">Check-in / Out</th>
                                                <th className="p-4">Staff Settlement</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y border-border-subtle">
                                            {records.length === 0 ? (
                                                <tr><td colSpan={4} className="p-10 text-center text-[10px] font-black uppercase tracking-widest text-text-muted opacity-40">No records for this period</td></tr>
                                            ) : records.map(record => (
                                                <tr key={record.date} className="hover:bg-dark/5 transition-colors group">
                                                    <td className="p-4 pl-6">
                                                        <div className="flex flex-col">
                                                            <span className="text-xs font-black text-text-main">{format(new Date(record.date), 'EEE, MMM dd')}</span>
                                                            <span className="text-[9px] text-text-muted font-bold uppercase tracking-tighter opacity-70">{record.date}</span>
                                                        </div>
                                                    </td>
                                                    <td className="p-4">
                                                        <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border ${record.status === 'present' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                                            record.status === 'absent' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                                                record.status === 'half-day' ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' :
                                                                    'bg-orange-500/10 text-orange-500 border-orange-500/20'
                                                            }`}>
                                                            {record.status}
                                                        </span>
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="flex items-center gap-3">
                                                            <div className="flex flex-col">
                                                                <span className="text-[10px] font-black text-text-main">
                                                                    {record.checkInTime?.toDate ? format(record.checkInTime.toDate(), 'hh:mm a') : '—'}
                                                                </span>
                                                                <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">In</span>
                                                            </div>
                                                            <div className="size-1 bg-border-subtle rounded-full"></div>
                                                            <div className="flex flex-col">
                                                                <span className="text-[10px] font-black text-text-main">
                                                                    {record.checkOutTime?.toDate ? format(record.checkOutTime.toDate(), 'hh:mm a') : '—'}
                                                                </span>
                                                                <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">Out</span>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="p-4">
                                                        {(record.status === 'present' || record.status === 'half-day') ? (
                                                            <button
                                                                onClick={() => onTogglePaid?.(staff, record.date)}
                                                                className={`cursor-pointer px-3 py-1.5 rounded-xl border text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${record.isPaid
                                                                    ? 'bg-primary/20 border-primary text-primary'
                                                                    : 'bg-dark/20 border-border-subtle text-text-muted hover:border-primary/50 hover:text-primary active:scale-95'
                                                                    }`}
                                                            >
                                                                <DollarSign size={10} className={record.isPaid ? 'fill-primary' : ''} />
                                                                {record.isPaid ? 'Settled' : 'Unpaid'}
                                                            </button>
                                                        ) : (
                                                            <span className="text-[9px] text-text-muted italic opacity-40">—</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>

                        {/* RIGHT: Smart Payroll Board */}
                        <div className="space-y-6">
                            {/* Payroll Health Card */}
                            <div className="bg-gradient-to-br from-dark-light to-surface border border-border-subtle rounded-[2.5rem] p-6 lg:p-8 shadow-2xl relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:scale-110 transition-transform duration-500">
                                    <LayoutDashboard size={120} />
                                </div>

                                <div className="relative z-10 space-y-6">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="size-10 rounded-2xl bg-primary flex items-center justify-center text-black">
                                                <TrendingUp size={20} />
                                            </div>
                                            <span className="text-sm font-black text-text-main uppercase tracking-widest italic">Payroll Health</span>
                                        </div>
                                        <div className="px-3 py-1 bg-primary/10 border border-primary/20 rounded-full text-[10px] font-black text-primary uppercase tracking-widest">
                                            {stats.percentagePaid.toFixed(0)}% Fulfilled
                                        </div>
                                    </div>

                                    {/* Progress Bar */}
                                    <div className="space-y-2">
                                        <div className="h-4 bg-dark/40 rounded-full border border-border-subtle overflow-hidden p-0.5">
                                            <div
                                                className="h-full bg-gradient-to-r from-primary/60 to-primary rounded-full transition-all duration-1000 shadow-lg shadow-primary/20"
                                                style={{ width: `${Math.min(100, stats.percentagePaid)}%` }}
                                            ></div>
                                        </div>
                                        <div className="flex justify-between px-1">
                                            <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Paid: {stats.paidInDateRange.toLocaleString()}</span>
                                            <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Earned: {stats.earnedSalary.toLocaleString()}</span>
                                        </div>
                                    </div>

                                    {/* Balanced Grid */}
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-surface-light rounded-3xl p-5 border border-border-subtle group-hover:border-primary/20 transition-colors">
                                            <span className="text-[9px] font-black text-text-muted uppercase tracking-widest block mb-1">Legacy Paid Days</span>
                                            <div className="flex items-end gap-1">
                                                <span className="text-2xl font-black text-primary tracking-tighter leading-none">{stats.paidDays}</span>
                                                <span className="text-[10px] font-bold text-text-muted mb-0.5">/ {stats.present + stats.halfDay}</span>
                                            </div>
                                        </div>
                                        <div className="bg-surface-light rounded-3xl p-5 border border-border-subtle group-hover:border-red-500/20 transition-colors">
                                            <span className="text-[9px] font-black text-text-muted uppercase tracking-widest block mb-1">Payable Now</span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-2xl font-black text-red-500 tracking-tighter leading-none">{stats.remainingDue.toLocaleString()}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-orange-500/10 border border-orange-500/20 rounded-3xl p-5 flex items-start gap-4" title="Calculation Note">
                                        <AlertCircle className="size-5 text-orange-500 shrink-0 mt-1" />
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black text-orange-500 uppercase tracking-widest mb-1">Manager Note</span>
                                            <p className="text-[10px] font-bold text-text-muted leading-relaxed uppercase opacity-80">
                                                Amounts are calculated based on {staff.salary?.frequency} rate. Paid amounts are fetched from global finance ledger.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Recent Payouts */}
                            <div className="bg-surface border border-border-subtle rounded-[2.5rem] p-6 lg:p-8 flex-1 overflow-hidden">
                                <div className="flex items-center gap-3 mb-6">
                                    <History className="size-5 text-text-muted" />
                                    <span className="text-xs font-black text-text-main uppercase tracking-widest">Recent Payments</span>
                                </div>

                                <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-border-subtle">
                                    {transactions.filter(t => t.category === 'Salary').length === 0 ? (
                                        <div className="text-center py-10 opacity-20 flex flex-col items-center">
                                            <History size={40} className="mb-2" />
                                            <span className="text-[10px] font-black uppercase tracking-widest">No payout history</span>
                                        </div>
                                    ) : transactions.filter(t => t.category === 'Salary').slice(0, 5).map(t => (
                                        <div key={t.id} className="flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl hover:bg-dark/20 transition-all cursor-default group">
                                            <div className="flex items-center gap-4">
                                                <div className="size-10 rounded-xl bg-green-500/10 flex items-center justify-center text-green-500 border border-green-500/20">
                                                    <DollarSign size={18} />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-[10px] font-black text-text-main uppercase tracking-tight line-clamp-1">{t.reference || 'Salary Payout'}</span>
                                                    <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">
                                                        {t.date?.toDate ? format(t.date.toDate(), 'PPP') : String(t.date || 'No Date')}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-sm font-black text-text-main tracking-tighter">{Number(t.amount || 0).toLocaleString()}</div>
                                                <div className="text-[8px] font-black text-green-500 uppercase tracking-widest opacity-60">Success</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
