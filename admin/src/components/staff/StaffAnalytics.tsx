import { useState, useEffect, useMemo } from 'react';
import {
    X,
    Calendar,
    Timer,
    Clock,
    CheckCircle2,
    XCircle,
    ChevronLeft,
    ChevronRight,
    Loader2
} from 'lucide-react';
import { db } from '../../firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { format, startOfWeek, endOfWeek, subMonths } from 'date-fns';
import type { Staff, AttendanceRecord } from './types';

interface StaffAnalyticsProps {
    isOpen: boolean;
    onClose: () => void;
    staff: Staff | null;
}

export default function StaffAnalytics({ isOpen, onClose, staff }: StaffAnalyticsProps) {
    const [loading, setLoading] = useState(true);
    const [timeRange, setTimeRange] = useState<'week' | 'month'>('month');
    const [currentDate, setCurrentDate] = useState(new Date());
    const [records, setRecords] = useState<AttendanceRecord[]>([]);

    useEffect(() => {
        if (isOpen && staff) {
            fetchAttendance();
        }
    }, [isOpen, staff, timeRange, currentDate]);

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
    const stats = useMemo(() => {
        let present = 0;
        let absent = 0;
        let leave = 0;
        let halfDay = 0;
        let lates = 0;
        let totalDurationMs = 0;

        records.forEach(r => {
            if (r.status === 'present') present++;
            if (r.status === 'half-day') halfDay++;
            if (r.status === 'absent') absent++;
            if (r.status === 'leave') leave++;
            if (r.isLate) lates++;

            const checkIn = r.checkInTime?.toDate ? r.checkInTime.toDate() : null;
            const checkOut = r.checkOutTime?.toDate ? r.checkOutTime.toDate() : null;
            if (checkIn && checkOut) {
                totalDurationMs += (checkOut.getTime() - checkIn.getTime());
            }
        });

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

        return { present, absent, leave, halfDay, lates, totalHours, totalMinutes, earnedSalary };
    }, [records, staff]);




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

                    {/* Controls & Summary */}
                    {/* Controls & Summary */}
                    <div className="space-y-6">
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
                            {loading ? (
                                // Loading Skeletons for Stats
                                Array(4).fill(0).map((_, i) => (
                                    <div key={i} className="bg-surface-light/30 border border-border-subtle/50 rounded-3xl p-5 aspect-[4/3] animate-pulse">
                                        <div className="size-8 bg-border-subtle/30 rounded-full mb-4"></div>
                                        <div className="h-8 w-16 bg-border-subtle/30 rounded mb-2"></div>
                                        <div className="h-3 w-24 bg-border-subtle/30 rounded"></div>
                                    </div>
                                ))
                            ) : (
                                <>
                                    <div className="bg-green-500/10 border border-green-500/20 rounded-3xl p-5 flex flex-col justify-between aspect-[4/2.5] hover:scale-[1.02] transition-transform">
                                        <CheckCircle2 className="size-7 text-green-500 mb-2" />
                                        <div>
                                            <div className="text-3xl md:text-4xl font-black text-text-main tracking-tighter">{stats.present}</div>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-green-500 opacity-80">Present Days</div>
                                        </div>
                                    </div>
                                    <div className="bg-red-500/10 border border-red-500/20 rounded-3xl p-5 flex flex-col justify-between aspect-[4/2.5] hover:scale-[1.02] transition-transform">
                                        <XCircle className="size-7 text-red-500 mb-2" />
                                        <div>
                                            <div className="text-3xl md:text-4xl font-black text-text-main tracking-tighter">{stats.absent}</div>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-red-500 opacity-80">Absent Days</div>
                                        </div>
                                    </div>
                                    <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-3xl p-5 flex flex-col justify-between aspect-[4/2.5] hover:scale-[1.02] transition-transform">
                                        <Clock className="size-7 text-yellow-500 mb-2" />
                                        <div>
                                            <div className="text-3xl md:text-4xl font-black text-text-main tracking-tighter">{stats.lates}</div>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-yellow-500 opacity-80">Late Arrivals</div>
                                        </div>
                                    </div>
                                    <div className="bg-primary/10 border border-primary/20 rounded-3xl p-5 flex flex-col justify-between aspect-[4/2.5] hover:scale-[1.02] transition-transform">
                                        <Timer className="size-7 text-primary mb-2" />
                                        <div>
                                            <div className="text-xl md:text-2xl font-black text-text-main tracking-tight whitespace-nowrap overflow-hidden text-ellipsis">
                                                {stats.totalHours}<span className="text-xs font-bold opacity-70">h</span> {stats.totalMinutes}<span className="text-xs font-bold opacity-70">m</span>
                                            </div>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-primary opacity-80">Total Hours</div>
                                        </div>
                                    </div>

                                </>
                            )}
                        </div>
                    </div>

                    {/* Detailed History Table */}
                    <div className="bg-surface-light border border-border-subtle rounded-3xl overflow-hidden min-h-[200px]">
                        <div className="p-4 border-b border-border-subtle flex items-center gap-2 bg-dark/5">
                            <Calendar className="size-4 text-text-muted" />
                            <span className="text-xs font-black text-text-muted uppercase tracking-widest">Detailed History</span>
                        </div>

                        {loading ? (
                            <div className="p-10 flex flex-col items-center justify-center gap-3 text-text-muted">
                                <Loader2 className="size-6 animate-spin" />
                                <span className="text-xs font-bold uppercase tracking-widest">Loading Records...</span>
                            </div>
                        ) : (
                            <div className="w-full overflow-x-auto">
                                <table className="w-full min-w-[700px] text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-border-subtle text-[10px] font-black text-text-muted uppercase tracking-widest">
                                            <th className="p-4 pl-6">Date</th>
                                            <th className="p-4">Status</th>
                                            <th className="p-4">Check In</th>
                                            <th className="p-4">Check Out</th>
                                            <th className="p-4">Work Hours</th>

                                        </tr>
                                    </thead>
                                    <tbody>
                                        {records.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} className="p-10 text-center text-text-muted text-xs uppercase tracking-widest font-bold">No records found for this period</td>
                                            </tr>
                                        ) : (
                                            records.map((record) => {
                                                const checkIn = record.checkInTime?.toDate ? record.checkInTime.toDate() : null;
                                                const checkOut = record.checkOutTime?.toDate ? record.checkOutTime.toDate() : null;

                                                let duration = '-';
                                                if (checkIn && checkOut) {
                                                    const diff = checkOut.getTime() - checkIn.getTime();
                                                    const hours = Math.floor(diff / (1000 * 60 * 60));
                                                    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

                                                    if (hours === 0 && minutes === 0) {
                                                        duration = '< 1m';
                                                    } else {
                                                        duration = `${hours}h ${minutes}m`;
                                                    }
                                                }

                                                return (
                                                    <tr key={record.id} className="border-b border-border-subtle last:border-0 hover:bg-surface transition-colors group">
                                                        <td className="p-4 pl-6 font-bold text-text-main text-sm">
                                                            {format(new Date(record.date), 'MMM dd, yyyy')}
                                                            <span className="block text-[10px] text-text-muted uppercase font-medium">{format(new Date(record.date), 'EEEE')}</span>
                                                        </td>
                                                        <td className="p-4">
                                                            <span className={`px-2 py-1 rounded text-[10px] font-black uppercase tracking-widest border ${record.status === 'present' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                                                record.status === 'absent' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                                                    record.status === 'leave' ? 'bg-orange-500/10 text-orange-500 border-orange-500/20' :
                                                                        'bg-yellow-500/10 text-yellow-500 border-yellow-500/20'
                                                                }`}>
                                                                {record.status}
                                                            </span>
                                                            {record.isLate && <span className="ml-2 text-[10px] font-bold text-red-500 uppercase tracking-widest">• Late</span>}
                                                        </td>
                                                        <td className="p-4 text-sm font-medium text-text-muted">
                                                            {checkIn ? <div className="flex items-center gap-1"><Clock className="size-3" />{format(checkIn, 'hh:mm a')}</div> : '-'}
                                                        </td>
                                                        <td className="p-4 text-sm font-medium text-text-muted">
                                                            {checkOut ? format(checkOut, 'hh:mm a') : '-'}
                                                        </td>
                                                        <td className="p-4 text-sm font-bold text-text-main">
                                                            {duration}
                                                        </td>

                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
