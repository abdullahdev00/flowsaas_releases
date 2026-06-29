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
    History,
    AlertCircle,
    CalendarDays,
    Briefcase,
    Wallet,
    ArrowUpRight,
    ArrowDownRight,
    Banknote,
    BadgePercent,
    PieChart,
    Coffee,
    ChevronDown,
    ChevronUp
} from 'lucide-react';
import { db } from '../../firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { format, startOfWeek, endOfWeek, subMonths, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday, getDay } from 'date-fns';
import type { Staff, AttendanceRecord } from './types';
import ConfirmationModal from '../ui/ConfirmationModal';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface StaffAnalyticsProps {
    isOpen: boolean;
    onClose: () => void;
    staff: Staff | null;
    financeAccounts?: any[];
    onTogglePaid?: (staff: Staff, date: string) => Promise<void> | void;
    onPayAll?: (staff: Staff, records: AttendanceRecord[], amount: number, accountId?: string) => Promise<void> | void;
}

export default function StaffAnalytics({ isOpen, onClose, staff, financeAccounts, onTogglePaid, onPayAll }: StaffAnalyticsProps) {
    const { isSqliteLocalEnabled } = useLocalServerStore();
    const [, setLoading] = useState(true);
    const [timeRange, setTimeRange] = useState<'week' | 'month'>('month');
    const [currentDate, setCurrentDate] = useState(new Date());
    const [confirmPayAll, setConfirmPayAll] = useState(false);
    const [isPaying, setIsPaying] = useState(false);
    const [selectedAccountId, setSelectedAccountId] = useState('');
    const [showHistory, setShowHistory] = useState(false);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [records, setRecords] = useState<AttendanceRecord[]>([]);
    const [transactions, setTransactions] = useState<any[]>([]);

    useEffect(() => {
        if (isOpen && staff) {
            fetchAttendance();
            setShowHistory(false);
            setTransactions([]);
        }
    }, [isOpen, staff, timeRange, currentDate]);

    const fetchTransactions = async () => {
        if (!staff) return;
        setLoadingHistory(true);
        try {
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();

                const rows = await sqliteService.query('SELECT data FROM financetransactions');
                const list = rows.map(r => JSON.parse(r.data));
                const filteredDocs = list
                    .filter((doc: any) => doc.entityId?.toLowerCase() === staff.email?.toLowerCase() && doc.category === 'Salary')
                    .sort((a: any, b: any) => {
                        const dateA = new Date(a.date || 0).getTime();
                        const dateB = new Date(b.date || 0).getTime();
                        return dateB - dateA;
                    })
                    .slice(0, 10);
                setTransactions(filteredDocs);
            } else {
                const q = query(
                    collection(db, 'finance_transactions'),
                    where('entityId', '==', staff.email)
                );
                const snapshot = await getDocs(q);
                const filteredDocs = snapshot.docs
                    .map(doc => ({ id: doc.id, ...doc.data() }))
                    .filter((doc: any) => doc.category === 'Salary')
                    .sort((a: any, b: any) => {
                        const dateA = new Date(a.date?.toDate ? a.date.toDate() : a.date || 0).getTime();
                        const dateB = new Date(b.date?.toDate ? b.date.toDate() : b.date || 0).getTime();
                        return dateB - dateA;
                    })
                    .slice(0, 10);
                setTransactions(filteredDocs);
            }
        } catch (error) {
            console.error('Failed to fetch transactions', error);
        } finally {
            setLoadingHistory(false);
        }
    };

    const toggleHistory = () => {
        if (!showHistory && transactions.length === 0) {
            fetchTransactions();
        }
        setShowHistory(!showHistory);
    };

    const fetchAttendance = async () => {
        if (!staff) return;
        setLoading(true);
        try {
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();

                const rows = await sqliteService.query('SELECT data FROM staffattendances');
                const list = rows.map(r => JSON.parse(r.data)) as AttendanceRecord[];
                
                let targetMonths = [format(currentDate, 'yyyy-MM')];
                if (timeRange === 'week') {
                    const start = startOfWeek(currentDate, { weekStartsOn: 1 });
                    const end = endOfWeek(currentDate, { weekStartsOn: 1 });
                    const startMonth = format(start, 'yyyy-MM');
                    const endMonth = format(end, 'yyyy-MM');
                    if (startMonth !== endMonth) {
                        targetMonths = [startMonth, endMonth];
                    }
                }

                let allFetched = list.filter(r => 
                    r.staffEmail?.toLowerCase() === staff.email?.toLowerCase() &&
                    targetMonths.includes(r.month)
                );

                if (timeRange === 'week') {
                    const start = format(startOfWeek(currentDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
                    const end = format(endOfWeek(currentDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
                    allFetched = allFetched.filter(r => r.date >= start && r.date <= end);
                }

                allFetched.sort((a, b) => a.date.localeCompare(b.date));
                setRecords(allFetched);
            } else {
                let targetMonths = [format(currentDate, 'yyyy-MM')];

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

                if (timeRange === 'week') {
                    const start = format(startOfWeek(currentDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
                    const end = format(endOfWeek(currentDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
                    allFetched = allFetched.filter(r => r.date >= start && r.date <= end);
                }

                allFetched.sort((a, b) => a.date.localeCompare(b.date));
                setRecords(allFetched);
            }
        } catch (_error) {
            // Silently handle
        } finally {
            setLoading(false);
        }
    };

    // --- Calculations ---
    const stats = useMemo(() => {
        let present = 0;
        let absent = 0;
        let leave = 0;
        let halfDay = 0;
        let lates = 0;
        let totalDurationMs = 0;
        let paidDays = 0;
        let totalEarlyLeaveDeduction = 0;
        let totalOvertimeBonus = 0;
        let earlyLeaveDays = 0;
        let overtimeDays = 0;

        records.forEach(r => {
            if (r.status === 'present') present++;
            if (r.status === 'half-day') halfDay++;
            if (r.status === 'absent') absent++;
            if (r.status === 'leave') leave++;
            if (r.isLate) lates++;
            if (r.isPaid) paidDays++;

            if (r.isEarlyLeave && r.earlyLeaveApplied) {
                totalEarlyLeaveDeduction += (r.earlyLeaveDeduction || 0);
                earlyLeaveDays++;
            }
            if (r.isOvertime && r.overtimeApplied) {
                totalOvertimeBonus += (r.overtimeAmount || 0);
                overtimeDays++;
            }

            const checkIn = r.checkInTime?.toDate ? r.checkInTime.toDate() : null;
            const checkOut = r.checkOutTime?.toDate ? r.checkOutTime.toDate() : null;
            if (checkIn && checkOut) {
                totalDurationMs += (checkOut.getTime() - checkIn.getTime());
            }
        });

        // Salary calculations
        let totalSalary = staff?.salary?.amount || 0;
        let dailyRate = 0;

        if (staff?.salary?.frequency === 'monthly') {
            dailyRate = totalSalary / 30;
        } else if (staff?.salary?.frequency === 'daily') {
            dailyRate = totalSalary;
        }

        let earnedSalary = 0;
        let unpaidSalary = 0;

        records.forEach(r => {
            let rEarned = 0;
            if (r.earnedAmount !== undefined && r.earnedAmount !== null) {
                rEarned = r.earnedAmount;
            } else {
                // Fallback for older records
                if (r.status === 'present') rEarned = dailyRate;
                if (r.status === 'half-day') rEarned = dailyRate / 2;
                if (r.status === 'leave') rEarned = dailyRate;
            }
            earnedSalary += rEarned;
            if (!r.isPaid) {
                unpaidSalary += rEarned;
            }
        });

        const remainingDue = unpaidSalary;
        const paidInDateRange = Math.max(0, earnedSalary - remainingDue);

        const totalHours = Math.floor(totalDurationMs / (1000 * 60 * 60));
        const totalMinutes = Math.floor((totalDurationMs % (1000 * 60 * 60)) / (1000 * 60));

        const percentagePaid = earnedSalary > 0 ? (paidInDateRange / earnedSalary) * 100 : 0;
        const avgHoursPerDay = present > 0 ? (totalDurationMs / present) / (1000 * 60 * 60) : 0;

        return {
            present, absent, leave, halfDay, lates,
            totalHours, totalMinutes, earnedSalary,
            paidInDateRange, remainingDue, percentagePaid,
            paidDays, dailyRate, totalSalary, avgHoursPerDay,
            totalEarlyLeaveDeduction, totalOvertimeBonus,
            earlyLeaveDays, overtimeDays
        };
    }, [records, staff, transactions, currentDate, timeRange]);

    // Calendar heatmap data
    const calendarDays = useMemo(() => {
        const monthStart = startOfMonth(currentDate);
        const monthEnd = endOfMonth(currentDate);
        const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

        const recordMap: Record<string, AttendanceRecord> = {};
        records.forEach(r => { recordMap[r.date] = r; });

        return days.map(day => {
            const dateStr = format(day, 'yyyy-MM-dd');
            const record = recordMap[dateStr];
            return {
                date: day,
                dateStr,
                dayOfWeek: getDay(day),
                record,
                isCurrentMonth: isSameMonth(day, currentDate),
                isToday: isToday(day)
            };
        });
    }, [currentDate, records]);

    if (!isOpen || !staff) return null;

    const getRoleBadgeStyle = (role: string) => {
        switch (role) {
            case 'superadmin': return 'bg-red-500/15 text-red-400 border-red-500/25';
            case 'manager': return 'bg-blue-500/15 text-blue-400 border-blue-500/25';
            case 'cashier': return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25';
            case 'waiter': return 'bg-orange-500/15 text-orange-400 border-orange-500/25';
            case 'chef': return 'bg-purple-500/15 text-purple-400 border-purple-500/25';
            case 'rider': return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/25';
            default: return 'bg-gray-500/15 text-gray-400 border-gray-500/25';
        }
    };

    const getStatusDot = (status?: string) => {
        switch (status) {
            case 'present': return 'bg-emerald-500';
            case 'half-day': return 'bg-yellow-500';
            case 'absent': return 'bg-red-500';
            case 'leave': return 'bg-orange-500';
            default: return 'bg-dark/20';
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 md:p-4">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-xl transition-opacity" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-7xl h-[95vh] rounded-[2rem] md:rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300">

                {/* ═══════ HEADER ═══════ */}
                <div className="px-6 py-5 md:px-8 md:py-6 flex items-center justify-between border-b border-border-subtle bg-gradient-to-r from-surface via-surface to-surface-light z-10 shrink-0">
                    <div className="flex items-center gap-4 md:gap-5">
                        <div className="size-14 md:size-16 rounded-2xl md:rounded-3xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center text-primary font-black text-xl md:text-2xl border border-primary/20 shadow-lg shadow-primary/10">
                            {staff.displayName?.[0]?.toUpperCase() || '?'}
                        </div>
                        <div>
                            <h2 className="text-lg md:text-2xl font-black text-text-main uppercase tracking-tight leading-none mb-1.5">{staff.displayName}</h2>
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs text-text-muted font-medium hidden md:inline">{staff.email}</span>
                                <span className={`text-[9px] font-black uppercase tracking-[0.15em] px-2.5 py-0.5 rounded-lg border ${getRoleBadgeStyle(staff.role)}`}>{staff.role}</span>
                                {staff.salary && (
                                    <span className="text-[9px] font-bold text-text-muted bg-surface-light px-2 py-0.5 rounded-lg border border-border-subtle flex items-center gap-1">
                                        <Banknote size={10} className="text-primary" />
                                        {staff.salary.amount.toLocaleString()} / {staff.salary.frequency === 'monthly' ? 'mo' : 'day'}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={onClose}
                        className="size-10 md:size-11 rounded-xl border border-border-subtle hover:bg-red-500/10 hover:border-red-500/30 text-text-muted hover:text-red-400 flex items-center justify-center transition-all cursor-pointer"
                    >
                        <X className="size-5" />
                    </button>
                </div>

                {/* ═══════ CONTENT ═══════ */}
                <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 md:space-y-8 scrollbar-thin scrollbar-thumb-border-subtle scrollbar-track-transparent">

                    {/* ── TIME RANGE CONTROLS ── */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex bg-surface-light rounded-xl p-1 border border-border-subtle self-start">
                            <button
                                onClick={() => setTimeRange('week')}
                                className={`px-5 py-2 rounded-lg text-[10px] font-black uppercase tracking-[0.15em] transition-all cursor-pointer ${timeRange === 'week' ? 'bg-primary text-black shadow-lg shadow-primary/30' : 'text-text-muted hover:text-text-main'}`}
                            >
                                Weekly
                            </button>
                            <button
                                onClick={() => setTimeRange('month')}
                                className={`px-5 py-2 rounded-lg text-[10px] font-black uppercase tracking-[0.15em] transition-all cursor-pointer ${timeRange === 'month' ? 'bg-primary text-black shadow-lg shadow-primary/30' : 'text-text-muted hover:text-text-main'}`}
                            >
                                Monthly
                            </button>
                        </div>

                        <div className="flex items-center gap-2">
                            <button onClick={() => setCurrentDate(d => timeRange === 'week' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7) : subMonths(d, 1))} className="size-9 flex items-center justify-center hover:bg-surface-light rounded-xl text-text-muted hover:text-text-main cursor-pointer border border-transparent hover:border-border-subtle transition-all">
                                <ChevronLeft className="size-4" />
                            </button>
                            <span className="text-sm font-black text-text-main min-w-[140px] text-center uppercase tracking-wide">
                                {format(currentDate, timeRange === 'week' ? "'Week of' MMM d" : 'MMMM yyyy')}
                            </span>
                            <button onClick={() => setCurrentDate(d => timeRange === 'week' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7) : new Date(d.getFullYear(), d.getMonth() + 1, 1))} className="size-9 flex items-center justify-center hover:bg-surface-light rounded-xl text-text-muted hover:text-text-main cursor-pointer border border-transparent hover:border-border-subtle transition-all">
                                <ChevronRight className="size-4" />
                            </button>
                        </div>
                    </div>

                    {/* ── STATS GRID ── */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4">
                        {[
                            { icon: CheckCircle2, value: stats.present, label: 'Present', color: 'emerald', bg: 'from-emerald-500/15 to-emerald-500/5' },
                            { icon: Clock, value: stats.halfDay, label: 'Half Days', color: 'yellow', bg: 'from-yellow-500/15 to-yellow-500/5' },
                            { icon: XCircle, value: stats.absent, label: 'Absent', color: 'red', bg: 'from-red-500/15 to-red-500/5' },
                            { icon: Briefcase, value: stats.leave, label: 'Leave', color: 'orange', bg: 'from-orange-500/15 to-orange-500/5' },
                            { icon: Timer, value: `${stats.totalHours}h ${stats.totalMinutes}m`, label: 'Total Hours', color: 'primary', bg: 'from-primary/15 to-primary/5', span: true }
                        ].map((stat, i) => (
                            <div
                                key={i}
                                className={`bg-gradient-to-br ${stat.bg} border border-${stat.color}-500/20 rounded-2xl p-4 md:p-5 flex flex-col justify-between gap-3 ${stat.span ? 'col-span-2 md:col-span-1' : ''} hover:scale-[1.02] transition-transform`}
                            >
                                <stat.icon className={`size-5 md:size-6 text-${stat.color}-500`} />
                                <div>
                                    <div className="text-2xl md:text-3xl font-black text-text-main tracking-tighter leading-none">{stat.value}</div>
                                    <div className={`text-[9px] font-black uppercase tracking-[0.15em] text-${stat.color}-500 mt-0.5 opacity-80`}>{stat.label}</div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8">

                        {/* ═══════ LEFT: SALARY & PAYROLL ═══════ */}
                        <div className="lg:col-span-5 space-y-6">

                            {/* Salary Breakdown Card */}
                            <div className="bg-gradient-to-br from-surface-light via-surface to-dark-light border border-border-subtle rounded-[2rem] p-6 relative overflow-hidden">
                                <div className="absolute -top-6 -right-6 opacity-[0.03]">
                                    <Wallet size={150} />
                                </div>

                                <div className="relative z-10 space-y-5">
                                    <div className="flex items-center gap-3">
                                        <div className="size-10 rounded-xl bg-primary/15 flex items-center justify-center text-primary border border-primary/20">
                                            <Wallet size={20} />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-black text-text-main uppercase tracking-wide">Salary Breakdown</h3>
                                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest">{format(currentDate, 'MMMM yyyy')}</p>
                                        </div>
                                    </div>

                                    {/* Daily Rate */}
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="bg-dark/30 rounded-2xl p-4 border border-border-subtle">
                                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest block mb-1">Daily Rate</span>
                                            <span className="text-lg font-black text-primary tracking-tight">{Math.round(stats.dailyRate).toLocaleString()}</span>
                                        </div>
                                        <div className="bg-dark/30 rounded-2xl p-4 border border-border-subtle">
                                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest block mb-1">Base Salary</span>
                                            <span className="text-lg font-black text-text-main tracking-tight">{stats.totalSalary.toLocaleString()}</span>
                                            <span className="text-[8px] text-text-muted font-bold block">/{staff.salary?.frequency || 'N/A'}</span>
                                        </div>
                                    </div>

                                    {/* Earned */}
                                    <div className="bg-emerald-500/8 border border-emerald-500/20 rounded-2xl p-4 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="size-9 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                                                <ArrowUpRight size={18} className="text-emerald-500" />
                                            </div>
                                            <div>
                                                <span className="text-[8px] font-black text-emerald-500 uppercase tracking-widest block">Total Earned</span>
                                                <span className="text-[9px] text-text-muted font-bold">
                                                    ({stats.present} days present)
                                                </span>
                                            </div>
                                        </div>
                                        <span className="text-xl font-black text-emerald-400 tracking-tighter">{Math.round(stats.earnedSalary).toLocaleString()}</span>
                                    </div>

                                    {/* Early Leave Deductions */}
                                    {stats.earlyLeaveDays > 0 && (
                                        <div className="bg-yellow-500/8 border border-yellow-500/20 rounded-2xl p-4 flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="size-9 rounded-xl bg-yellow-500/15 flex items-center justify-center">
                                                    <ArrowDownRight size={18} className="text-yellow-500" />
                                                </div>
                                                <div>
                                                    <span className="text-[8px] font-black text-yellow-500 uppercase tracking-widest block">Early Leave Cuts</span>
                                                    <span className="text-[9px] text-text-muted font-bold">
                                                        {stats.earlyLeaveDays} day{stats.earlyLeaveDays > 1 ? 's' : ''} with deductions
                                                    </span>
                                                </div>
                                            </div>
                                            <span className="text-lg font-black text-yellow-400 tracking-tighter">- {Math.round(stats.totalEarlyLeaveDeduction).toLocaleString()}</span>
                                        </div>
                                    )}

                                    {/* Overtime Bonus */}
                                    {stats.overtimeDays > 0 && (
                                        <div className="bg-blue-500/8 border border-blue-500/20 rounded-2xl p-4 flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="size-9 rounded-xl bg-blue-500/15 flex items-center justify-center">
                                                    <ArrowUpRight size={18} className="text-blue-500" />
                                                </div>
                                                <div>
                                                    <span className="text-[8px] font-black text-blue-500 uppercase tracking-widest block">Overtime Bonus</span>
                                                    <span className="text-[9px] text-text-muted font-bold">
                                                        {stats.overtimeDays} day{stats.overtimeDays > 1 ? 's' : ''} with overtime pay
                                                    </span>
                                                </div>
                                            </div>
                                            <span className="text-lg font-black text-blue-400 tracking-tighter">+ {Math.round(stats.totalOvertimeBonus).toLocaleString()}</span>
                                        </div>
                                    )}

                                    {/* Paid vs Due */}
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="bg-primary/8 border border-primary/20 rounded-2xl p-4">
                                            <div className="flex items-center gap-2 mb-2">
                                                <ArrowDownRight size={14} className="text-primary" />
                                                <span className="text-[8px] font-black text-primary uppercase tracking-widest">Total Paid</span>
                                            </div>
                                            <span className="text-xl font-black text-primary tracking-tighter">{stats.paidInDateRange.toLocaleString()}</span>
                                        </div>
                                        <div className={`border rounded-2xl p-4 flex flex-col justify-between ${stats.remainingDue > 0 ? 'bg-red-500/8 border-red-500/20' : 'bg-emerald-500/8 border-emerald-500/20'}`}>
                                            <div className="flex items-start justify-between mb-2">
                                                <div className="flex items-center gap-2">
                                                    <Banknote size={14} className={stats.remainingDue > 0 ? 'text-red-400' : 'text-emerald-400'} />
                                                    <span className={`text-[8px] font-black uppercase tracking-widest ${stats.remainingDue > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                                                        {stats.remainingDue > 0 ? 'Due Amount' : 'All Clear'}
                                                    </span>
                                                </div>
                                                {stats.remainingDue > 0 && onPayAll && (
                                                    <div className="flex flex-col items-end gap-1.5 w-1/2">
                                                        <select
                                                            className="bg-dark/40 text-[9px] font-black tracking-widest text-text-main uppercase rounded p-1 border border-border-subtle focus:border-primary outline-none w-full appearance-none"
                                                            value={selectedAccountId}
                                                            onChange={e => setSelectedAccountId(e.target.value)}
                                                        >
                                                            <option value="" disabled>Account...</option>
                                                            {financeAccounts?.map(a => (
                                                                <option key={a.id} value={a.id}>{a.name}</option>
                                                            ))}
                                                        </select>
                                                        <button 
                                                            disabled={!selectedAccountId}
                                                            onClick={() => setConfirmPayAll(true)}
                                                            className="w-full px-2 py-1 bg-red-500/20 text-red-500 border border-red-500/30 rounded text-[9px] font-black tracking-widest uppercase hover:bg-red-500 hover:text-white transition-all active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                                        >
                                                            Pay All
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                            <span className={`text-xl font-black tracking-tighter ${stats.remainingDue > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                                                {Math.round(stats.remainingDue).toLocaleString()}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Progress Bar */}
                                    <div className="space-y-1.5">
                                        <div className="flex justify-between items-center">
                                            <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Payment Progress</span>
                                            <span className={`text-[10px] font-black tracking-tight ${stats.percentagePaid >= 100 ? 'text-emerald-400' : 'text-primary'}`}>
                                                {Math.min(100, stats.percentagePaid).toFixed(0)}%
                                            </span>
                                        </div>
                                        <div className="h-3 bg-dark/40 rounded-full border border-border-subtle overflow-hidden p-[2px]">
                                            <div
                                                className={`h-full rounded-full transition-all duration-1000 shadow-lg ${stats.percentagePaid >= 100
                                                    ? 'bg-gradient-to-r from-emerald-600 to-emerald-400 shadow-emerald-500/20'
                                                    : 'bg-gradient-to-r from-primary/60 to-primary shadow-primary/20'
                                                    }`}
                                                style={{ width: `${Math.min(100, stats.percentagePaid)}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Extra Stats */}
                            <div className="grid grid-cols-3 gap-3">
                                <div className="bg-surface-light border border-border-subtle rounded-2xl p-4 text-center">
                                    <BadgePercent size={18} className="text-primary mx-auto mb-2" />
                                    <span className="text-lg font-black text-text-main block tracking-tighter">{stats.lates}</span>
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Late Days</span>
                                </div>
                                <div className="bg-surface-light border border-border-subtle rounded-2xl p-4 text-center">
                                    <Coffee size={18} className="text-orange-400 mx-auto mb-2" />
                                    <span className="text-lg font-black text-text-main block tracking-tighter">{stats.avgHoursPerDay.toFixed(1)}h</span>
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Avg / Day</span>
                                </div>
                                <div className="bg-surface-light border border-border-subtle rounded-2xl p-4 text-center">
                                    <PieChart size={18} className="text-emerald-400 mx-auto mb-2" />
                                    <span className="text-lg font-black text-text-main block tracking-tighter">{stats.paidDays}</span>
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">Settled</span>
                                </div>
                            </div>

                            {/* Recent Payouts */}
                            <div className="bg-surface-light border border-border-subtle rounded-[2rem] p-5 md:p-6">
                                <button 
                                    onClick={toggleHistory}
                                    className="w-full flex items-center justify-between cursor-pointer group"
                                >
                                    <div className="flex items-center gap-3">
                                        <History className="size-4 text-text-muted transition-colors group-hover:text-primary" />
                                        <span className="text-xs font-black text-text-main uppercase tracking-widest group-hover:text-primary transition-colors">History & Payouts</span>
                                    </div>
                                    <div className="size-8 rounded-xl bg-dark/20 flex items-center justify-center border border-border-subtle group-hover:border-primary/30 transition-all">
                                        {showHistory ? <ChevronUp size={16} className="text-text-muted" /> : <ChevronDown size={16} className="text-text-muted" />}
                                    </div>
                                </button>

                                {showHistory && (
                                    <div className="mt-5 space-y-3 max-h-[240px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-border-subtle animate-in slide-in-from-top-2 fade-in duration-300">
                                        {loadingHistory ? (
                                            <div className="text-center py-6">
                                                <div className="size-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
                                                <div className="text-[10px] font-black uppercase tracking-widest text-text-muted mt-3">Loading history...</div>
                                            </div>
                                        ) : transactions.length === 0 ? (
                                            <div className="text-center py-8 opacity-20 flex flex-col items-center">
                                                <History size={36} className="mb-2" />
                                                <span className="text-[10px] font-black uppercase tracking-widest">No payout history</span>
                                            </div>
                                        ) : transactions.map(t => (
                                            <div key={t.id} className="flex items-center justify-between p-3 bg-dark/20 border border-border-subtle rounded-xl hover:border-primary/20 transition-all cursor-default group">
                                                <div className="flex items-center gap-3">
                                                    <div className="size-9 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-500 border border-emerald-500/20">
                                                        <DollarSign size={16} />
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-[10px] font-black text-text-main uppercase tracking-tight line-clamp-1">{t.reference || 'Salary Payout'}</span>
                                                        <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">
                                                            {t.date?.toDate ? format(t.date.toDate(), 'PPP') : String(t.date || 'No Date')}
                                                        </span>
                                                    </div>
                                                </div>
                                                <span className="text-sm font-black text-emerald-400 tracking-tighter">{Number(t.amount || 0).toLocaleString()}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* ═══════ RIGHT: ATTENDANCE LOGS + CALENDAR ═══════ */}
                        <div className="lg:col-span-7 space-y-6">

                            {/* Mini Calendar Heatmap (Month view only) */}
                            {timeRange === 'month' && (
                                <div className="bg-surface-light border border-border-subtle rounded-[2rem] p-5 md:p-6">
                                    <div className="flex items-center gap-2 mb-4">
                                        <CalendarDays className="size-4 text-text-muted" />
                                        <span className="text-xs font-black text-text-main uppercase tracking-widest">Attendance Calendar</span>
                                    </div>

                                    {/* Day headers */}
                                    <div className="grid grid-cols-7 gap-1 mb-2">
                                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
                                            <div key={d} className="text-center text-[8px] font-black text-text-muted uppercase tracking-widest py-1">{d}</div>
                                        ))}
                                    </div>

                                    {/* Calendar grid */}
                                    <div className="grid grid-cols-7 gap-1">
                                        {/* Empty cells for offset */}
                                        {Array.from({ length: (calendarDays[0]?.dayOfWeek + 6) % 7 }).map((_, i) => (
                                            <div key={`empty-${i}`} className="aspect-square" />
                                        ))}

                                        {calendarDays.map(day => (
                                            <div
                                                key={day.dateStr}
                                                className={`aspect-square rounded-lg flex flex-col items-center justify-center relative group cursor-default transition-all hover:scale-110 ${day.isToday ? 'ring-2 ring-primary ring-offset-1 ring-offset-surface-light' : ''
                                                    }`}
                                                title={day.record ? `${day.dateStr}: ${day.record.status}` : day.dateStr}
                                            >
                                                <span className={`text-[10px] font-bold ${day.record ? 'text-text-main' : 'text-text-muted opacity-40'}`}>
                                                    {format(day.date, 'd')}
                                                </span>
                                                <div className={`size-1.5 rounded-full mt-0.5 ${getStatusDot(day.record?.status)}`} />
                                            </div>
                                        ))}
                                    </div>

                                    {/* Legend */}
                                    <div className="flex items-center gap-4 mt-4 justify-center flex-wrap">
                                        {[
                                            { label: 'Present', color: 'bg-emerald-500' },
                                            { label: 'Half Day', color: 'bg-yellow-500' },
                                            { label: 'Absent', color: 'bg-red-500' },
                                            { label: 'Leave', color: 'bg-orange-500' },
                                        ].map(l => (
                                            <div key={l.label} className="flex items-center gap-1.5">
                                                <div className={`size-2 rounded-full ${l.color}`} />
                                                <span className="text-[8px] font-black text-text-muted uppercase tracking-widest">{l.label}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Detailed Attendance Logs */}
                            <div className="bg-surface-light border border-border-subtle rounded-[2rem] overflow-hidden">
                                <div className="p-4 md:p-5 border-b border-border-subtle flex items-center justify-between bg-dark/5">
                                    <div className="flex items-center gap-2">
                                        <History className="size-4 text-text-muted" />
                                        <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Attendance & Payout Logs</span>
                                    </div>
                                    <span className="text-[9px] font-bold text-text-muted bg-dark/20 px-2.5 py-1 rounded-lg">{records.length} records</span>
                                </div>

                                <div className="overflow-x-auto max-h-[500px] overflow-y-auto scrollbar-thin scrollbar-thumb-border-subtle">
                                    <table className="w-full text-left min-w-[700px]">
                                        <thead className="sticky top-0 z-10">
                                            <tr className="bg-surface-light text-[8px] font-black uppercase tracking-[0.15em] text-text-muted border-b border-border-subtle whitespace-nowrap">
                                                <th className="p-3 pl-5 min-w-[110px]">Date</th>
                                                <th className="p-3 min-w-[120px]">Status</th>
                                                <th className="p-3 min-w-[140px]">Check-in / Out</th>
                                                <th className="p-3 min-w-[70px]">Hours</th>
                                                <th className="p-3 min-w-[80px]">Earned</th>
                                                <th className="p-3 pr-5 min-w-[100px]">Settlement</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border-subtle/50">
                                            {records.length === 0 ? (
                                                <tr><td colSpan={6} className="p-12 text-center text-[10px] font-black uppercase tracking-widest text-text-muted opacity-30">No records for this period</td></tr>
                                            ) : records.map(record => {
                                                const checkIn = record.checkInTime?.toDate ? record.checkInTime.toDate() : null;
                                                const checkOut = record.checkOutTime?.toDate ? record.checkOutTime.toDate() : null;
                                                const durationMs = checkIn && checkOut ? checkOut.getTime() - checkIn.getTime() : 0;
                                                const durationH = Math.floor(durationMs / (1000 * 60 * 60));
                                                const durationM = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60));

                                                return (
                                                    <tr key={record.date} className="hover:bg-dark/5 transition-colors group">
                                                        <td className="p-3 pl-5">
                                                            <div className="flex flex-col">
                                                                <span className="text-xs font-black text-text-main">{format(new Date(record.date), 'EEE, MMM dd')}</span>
                                                                <span className="text-[8px] text-text-muted font-bold uppercase tracking-tighter opacity-60">{record.date}</span>
                                                            </div>
                                                        </td>
                                                        <td className="p-3">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <div className={`size-2 rounded-full ${getStatusDot(record.status)}`} />
                                                                <span className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest border ${record.status === 'present' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                                                                    record.status === 'absent' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                                                                        record.status === 'half-day' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' :
                                                                            'bg-orange-500/10 text-orange-400 border-orange-500/20'
                                                                    }`}>
                                                                    {record.status}
                                                                </span>
                                                                {record.isLate && <span className="text-[7px] font-black text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20">LATE</span>}
                                                                {record.isEarlyLeave && record.earlyLeaveApplied && (
                                                                    <span className="text-[7px] font-black text-yellow-400 bg-yellow-500/10 px-1.5 py-0.5 rounded border border-yellow-500/20">EARLY</span>
                                                                )}
                                                                {record.isOvertime && record.overtimeApplied && (
                                                                    <span className="text-[7px] font-black text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">OT</span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="p-3 whitespace-nowrap">
                                                            <div className="flex items-center gap-2">
                                                                <div className="flex flex-col">
                                                                    <span className="text-[10px] font-black text-text-main">
                                                                        {checkIn ? format(checkIn, 'hh:mm a') : '—'}
                                                                    </span>
                                                                    <span className="text-[7px] text-emerald-500 font-black uppercase tracking-widest">In</span>
                                                                </div>
                                                                <div className="w-3 h-px bg-border-subtle"></div>
                                                                <div className="flex flex-col">
                                                                    <span className="text-[10px] font-black text-text-main">
                                                                        {checkOut ? format(checkOut, 'hh:mm a') : '—'}
                                                                    </span>
                                                                    <span className="text-[7px] text-orange-500 font-black uppercase tracking-widest">Out</span>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="p-3 whitespace-nowrap">
                                                            {durationMs > 0 ? (
                                                                <span className="text-[10px] font-black text-text-main bg-primary/10 text-primary px-2 py-1 rounded-lg border border-primary/20">
                                                                    {durationH}h {durationM}m
                                                                </span>
                                                            ) : record.workedHours ? (
                                                                <span className="text-[10px] font-black text-text-main bg-primary/10 text-primary px-2 py-1 rounded-lg border border-primary/20">
                                                                    {record.workedHours.toFixed(1)}h
                                                                </span>
                                                            ) : (
                                                                <span className="text-[10px] text-text-muted opacity-30">—</span>
                                                            )}
                                                        </td>
                                                        <td className="p-3">
                                                            {record.earnedAmount !== undefined && record.earnedAmount !== null ? (
                                                                <div className="flex flex-col">
                                                                    <span className={`text-[10px] font-black tracking-tight ${
                                                                        record.isEarlyLeave && record.earlyLeaveApplied ? 'text-yellow-400' :
                                                                        record.isOvertime && record.overtimeApplied ? 'text-blue-400' :
                                                                        'text-emerald-400'
                                                                    }`}>
                                                                        {Math.round(record.earnedAmount).toLocaleString()}
                                                                    </span>
                                                                    {record.isEarlyLeave && record.earlyLeaveApplied && (
                                                                        <span className="text-[7px] text-yellow-500 font-bold">-{Math.round(record.earlyLeaveDeduction || 0)} cut</span>
                                                                    )}
                                                                    {record.isOvertime && record.overtimeApplied && (
                                                                        <span className="text-[7px] text-blue-500 font-bold">+{Math.round(record.overtimeAmount || 0)} OT</span>
                                                                    )}
                                                                </div>
                                                            ) : record.status === 'absent' ? (
                                                                <span className="text-[9px] text-red-400 font-black">0</span>
                                                            ) : (
                                                                <span className="text-[9px] text-text-muted opacity-30">—</span>
                                                            )}
                                                        </td>
                                                        <td className="p-3 pr-5">
                                                            {(record.status === 'present' || record.status === 'half-day') ? (
                                                                <button
                                                                    onClick={async () => {
                                                                        if (onTogglePaid) {
                                                                            await onTogglePaid(staff, record.date);
                                                                            fetchAttendance();
                                                                        }
                                                                    }}
                                                                    className={`cursor-pointer px-3 py-1.5 rounded-xl border text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-2 active:scale-95 ${record.isPaid
                                                                        ? 'bg-primary/20 border-primary text-primary hover:bg-primary/30'
                                                                        : 'bg-dark/20 border-border-subtle text-text-muted hover:border-primary/50 hover:text-primary'
                                                                        }`}
                                                                >
                                                                    <DollarSign size={10} className={record.isPaid ? 'fill-primary' : ''} />
                                                                    {record.isPaid ? 'Settled' : 'Unpaid'}
                                                                </button>
                                                            ) : (
                                                                <span className="text-[9px] text-text-muted italic opacity-30">—</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Manager Note */}
                            <div className="bg-orange-500/8 border border-orange-500/20 rounded-2xl p-4 flex items-start gap-3">
                                <AlertCircle className="size-5 text-orange-500 shrink-0 mt-0.5" />
                                <div>
                                    <span className="text-[9px] font-black text-orange-500 uppercase tracking-widest block mb-0.5">How Salary Works</span>
                                    <p className="text-[10px] font-bold text-text-muted leading-relaxed opacity-80">
                                        Base rate: <span className="text-orange-400">{staff.salary?.amount?.toLocaleString() || 0} / {staff.salary?.frequency || 'N/A'}</span>.
                                        When checkout happens, the system calculates hours worked vs shift hours.
                                        <span className="text-yellow-400"> Early leaves</span> can have hourly deductions and
                                        <span className="text-blue-400"> overtime</span> adds same hourly rate pay.
                                        Auto calculates or manager can set custom amounts at checkout.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <ConfirmationModal
                isOpen={confirmPayAll}
                onClose={() => setConfirmPayAll(false)}
                onConfirm={async () => {
                    const unpaidToSettle = records.filter(r => !r.isPaid && (r.status === 'present' || r.status === 'half-day' || r.status === 'leave'));
                    if (onPayAll) {
                        setIsPaying(true);
                        try {
                            await onPayAll(staff, unpaidToSettle, stats.remainingDue, selectedAccountId);
                            const promises: Promise<any>[] = [fetchAttendance()];
                            if (showHistory) {
                                promises.push(fetchTransactions());
                            }
                            await Promise.all(promises);
                            setSelectedAccountId('');
                        } catch (error) {
                            console.error("Payout failed:", error);
                        } finally {
                            setIsPaying(false);
                            setConfirmPayAll(false);
                        }
                    } else {
                        setConfirmPayAll(false);
                    }
                }}
                title="Settle Salary"
                message={`Mark ${records.filter(r => !r.isPaid && (r.status === 'present' || r.status === 'half-day' || r.status === 'leave')).length} days as paid? Total Amount: Rs. ${Math.round(stats.remainingDue).toLocaleString()}`}
                confirmText="Settle Salary"
                variant="primary"
                isLoading={isPaying}
            />
        </div>
    );
}
