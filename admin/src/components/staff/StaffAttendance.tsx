import { useState } from 'react';
import {
    ChevronLeft,
    ChevronRight,
    CheckCircle2,
    XCircle,
    Clock,
    Loader2,
    LogOut,
    Timer,
    Banknote
} from 'lucide-react';
import { format } from 'date-fns';
import type { Staff, AttendanceRecord } from './types';

interface StaffAttendanceProps {
    staffList: Staff[];
    loading: boolean;
    selectedDate: Date;
    setSelectedDate: (date: Date) => void;
    attendanceRecords: Record<string, AttendanceRecord>;
    attendanceStats: { present: number; absent: number; leave: number; total: number };
    onMarkAttendance: (staff: Staff, status: AttendanceRecord['status']) => void;
    onCheckOut: (staff: Staff) => void;
    onTogglePaid?: (staff: Staff, date: string) => void;
}

export default function StaffAttendance({
    staffList,
    loading,
    selectedDate,
    setSelectedDate,
    attendanceRecords,
    attendanceStats,
    onMarkAttendance,
    onCheckOut,
}: StaffAttendanceProps) {
    const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

    const handleCheckOutInternal = async (staff: Staff) => {
        setProcessingIds(prev => new Set(prev).add(staff.id));
        try {
            await onCheckOut(staff);
        } catch (_error) {
            // Error handled by parent
        } finally {
            setProcessingIds(prev => {
                const next = new Set(prev);
                next.delete(staff.id);
                return next;
            });
        }
    };

    const getRoleBadgeColor = (role: string) => {
        switch (role) {
            case 'superadmin': return 'bg-red-500/10 text-red-500 border-red-500/20';
            case 'manager': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
            case 'cashier': return 'bg-green-500/10 text-green-500 border-green-500/20';
            case 'waiter': return 'bg-orange-500/10 text-orange-500 border-orange-500/20';
            case 'chef': return 'bg-purple-500/10 text-purple-500 border-purple-500/20';
            case 'rider': return 'bg-teal-500/10 text-teal-500 border-teal-500/20';
            case 'accountant': return 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20';
            default: return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
        }
    };

    const isToday = format(selectedDate, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd');

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Attendance Header & Stats */}
            <div className="bg-surface border border-border-subtle rounded-[2rem] p-4 md:p-6 flex flex-col md:flex-row items-center justify-between gap-4 md:gap-8">
                {/* Date Navigation */}
                <div className="flex items-center justify-between w-full md:w-auto gap-4 bg-surface-light rounded-2xl p-2 border border-border-subtle">
                    <button
                        onClick={() => {
                            const d = new Date(selectedDate);
                            d.setDate(d.getDate() - 1);
                            setSelectedDate(d);
                        }}
                        className="size-10 flex items-center justify-center rounded-xl hover:bg-dark/20 text-text-muted hover:text-text-main transition-colors cursor-pointer"
                    >
                        <ChevronLeft className="size-5" />
                    </button>
                    <div className="flex flex-col items-center min-w-[120px]">
                        <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Selected Date</span>
                        <span className="text-base md:text-lg font-black text-primary uppercase tracking-tight">
                            {format(selectedDate, 'MMM dd, yyyy')}
                        </span>
                        {isToday && (
                            <span className="text-[8px] font-black text-emerald-500 uppercase tracking-widest">Today</span>
                        )}
                    </div>
                    <button
                        onClick={() => {
                            const d = new Date(selectedDate);
                            d.setDate(d.getDate() + 1);
                            setSelectedDate(d);
                        }}
                        className="size-10 flex items-center justify-center rounded-xl hover:bg-dark/20 text-text-muted hover:text-text-main transition-colors cursor-pointer"
                    >
                        <ChevronRight className="size-5" />
                    </button>
                </div>

                {/* Stats Chips */}
                <div className="flex gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0 no-scrollbar">
                    <div className="flex-1 md:flex-none flex items-center justify-center md:justify-start gap-3 px-4 py-3 rounded-2xl bg-green-500/10 border border-green-500/20 min-w-[100px]">
                        <div className="hidden md:flex size-8 rounded-full bg-green-500 items-center justify-center text-black shadow-lg shadow-green-500/40">
                            <CheckCircle2 className="size-4" />
                        </div>
                        <div className="flex flex-col items-center md:items-start text-center md:text-left">
                            <span className="text-[9px] font-black text-green-500 uppercase tracking-widest">Present</span>
                            <span className="text-lg font-black text-text-main leading-none">{attendanceStats.present}</span>
                        </div>
                    </div>
                    <div className="flex-1 md:flex-none flex items-center justify-center md:justify-start gap-3 px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 min-w-[100px]">
                        <div className="hidden md:flex size-8 rounded-full bg-red-500 items-center justify-center text-white shadow-lg shadow-red-500/40">
                            <XCircle className="size-4" />
                        </div>
                        <div className="flex flex-col items-center md:items-start text-center md:text-left">
                            <span className="text-[9px] font-black text-red-500 uppercase tracking-widest">Absent</span>
                            <span className="text-lg font-black text-text-main leading-none">{attendanceStats.absent}</span>
                        </div>
                    </div>
                    <div className="flex-1 md:flex-none flex items-center justify-center md:justify-start gap-3 px-4 py-3 rounded-2xl bg-primary/10 border border-primary/20 min-w-[100px]">
                        <div className="hidden md:flex size-8 rounded-full bg-primary items-center justify-center text-black shadow-lg shadow-primary/40">
                            <Banknote className="size-4" />
                        </div>
                        <div className="flex flex-col items-center md:items-start text-center md:text-left">
                            <span className="text-[9px] font-black text-primary uppercase tracking-widest">Total</span>
                            <span className="text-lg font-black text-text-main leading-none">{attendanceStats.total}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Attendance List */}
            <div className="space-y-4">
                {loading ? (
                    <div className="p-20 text-center text-text-muted font-bold uppercase text-xs tracking-widest animate-pulse">Loading Attendance...</div>
                ) : staffList.length === 0 ? (
                    <div className="p-20 text-center text-text-muted font-bold uppercase text-xs tracking-widest">No Staff Found</div>
                ) : (
                    staffList.map(member => {
                        const record = attendanceRecords[member.email];
                        const isCheckedIn = record && (record.status === 'present' || record.status === 'half-day') && record.checkInTime;
                        const isCheckedOut = !!record?.checkOutTime;

                        // Earning info display
                        const earning = record?.earnedAmount;
                        const hasEarlyLeave = record?.isEarlyLeave && record?.earlyLeaveApplied;
                        const hasOvertime = record?.isOvertime && record?.overtimeApplied;

                        return (
                            <div key={member.id} className="bg-surface border border-border-subtle rounded-3xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-5 transition-all hover:bg-surface-light/50 shadow-xl md:shadow-none">
                                {/* Staff Info */}
                                <div className="flex items-start gap-4 w-full md:w-auto">
                                    <div className="size-14 md:size-12 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center text-primary font-black text-xl md:text-lg border border-primary/20 shadow-inner shrink-0">
                                        {member.displayName?.[0].toUpperCase() || '?'}
                                    </div>
                                    <div className="flex flex-col flex-1">
                                        <div className="flex items-center justify-between md:justify-start w-full gap-2">
                                            <span className="font-black text-text-main text-lg md:text-base uppercase tracking-tight">{member.displayName}</span>
                                            <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest border ${getRoleBadgeColor(member.role)} shrink-0`}>
                                                {member.role}
                                            </span>
                                        </div>

                                        {/* Status Info Row */}
                                        <div className="mt-2 flex items-center flex-wrap gap-2">
                                            {record?.checkInTime && (
                                                <span className="flex items-center gap-1.5 text-[10px] text-text-muted font-bold bg-surface-light px-2 py-1 rounded-lg border border-border-subtle">
                                                    <Clock className="size-3 text-emerald-500" />
                                                    {record.checkInTime.toDate ? format(record.checkInTime.toDate(), 'hh:mm a') : 'Now'}
                                                    {record.isLate && <span className="ml-1 text-red-500 font-black">• LATE</span>}
                                                </span>
                                            )}
                                            {record?.checkOutTime && (
                                                <span className="flex items-center gap-1.5 text-[10px] text-text-muted font-bold bg-surface-light px-2 py-1 rounded-lg border border-border-subtle">
                                                    <LogOut className="size-3 text-orange-500" />
                                                    {record.checkOutTime.toDate ? format(record.checkOutTime.toDate(), 'hh:mm a') : 'Done'}
                                                </span>
                                            )}
                                            {record?.shiftName && (
                                                <span className="flex items-center gap-1.5 text-[10px] text-primary font-black bg-primary/10 px-2 py-1 rounded-lg border border-primary/20 uppercase tracking-widest">
                                                    {record.shiftName}
                                                </span>
                                            )}
                                            {/* Earned amount badge */}
                                            {isCheckedOut && earning !== undefined && (
                                                <span className={`flex items-center gap-1.5 text-[10px] font-black px-2 py-1 rounded-lg border ${
                                                    hasEarlyLeave ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' :
                                                    hasOvertime ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                                                    'bg-primary/10 text-primary border-primary/20'
                                                }`}>
                                                    <Banknote className="size-3" />
                                                    {Math.round(earning).toLocaleString()}
                                                    {hasEarlyLeave && <span className="text-[7px] opacity-70 uppercase ml-1">(-{Math.round(record.earlyLeaveDeduction || 0)})</span>}
                                                    {hasOvertime && <span className="text-[7px] opacity-70 uppercase ml-1">(+OT)</span>}
                                                </span>
                                            )}
                                            {/* Worked hours */}
                                            {isCheckedOut && record?.workedHours !== undefined && (
                                                <span className="flex items-center gap-1 text-[9px] font-bold text-text-muted bg-dark/20 px-2 py-1 rounded-lg">
                                                    <Timer className="size-3" />
                                                    {record.workedHours.toFixed(1)}h
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Divider for mobile */}
                                <div className="h-px bg-border-subtle w-full md:hidden"></div>

                                {/* Attendance Controls */}
                                <div className="w-full md:w-auto flex flex-col gap-3">
                                    <div className="flex flex-col md:flex-row md:items-center gap-3">
                                        {/* Only Present and Absent buttons */}
                                        <div className="grid grid-cols-2 gap-2 flex-1">
                                            {/* Present */}
                                            <button
                                                onClick={() => onMarkAttendance(member, 'present')}
                                                disabled={isCheckedOut}
                                                className={`cursor-pointer relative h-12 md:h-10 flex items-center justify-center gap-2 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border disabled:opacity-40 disabled:cursor-not-allowed ${record?.status === 'present'
                                                    ? 'bg-green-500 text-black border-green-500 shadow-lg shadow-green-500/20 scale-[1.02]'
                                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-green-500/50 hover:text-green-500'
                                                    }`}
                                            >
                                                <CheckCircle2 className="size-4" />
                                                Present
                                            </button>

                                            {/* Absent */}
                                            <button
                                                onClick={() => onMarkAttendance(member, 'absent')}
                                                disabled={isCheckedOut}
                                                className={`cursor-pointer relative h-12 md:h-10 flex items-center justify-center gap-2 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border disabled:opacity-40 disabled:cursor-not-allowed ${record?.status === 'absent'
                                                    ? 'bg-red-500 text-white border-red-500 shadow-lg shadow-red-500/20 scale-[1.02]'
                                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-red-500/50 hover:text-red-500'
                                                    }`}
                                            >
                                                <XCircle className="size-4" />
                                                Absent
                                            </button>
                                        </div>

                                        {/* Checkout Button */}
                                        {isCheckedIn && !isCheckedOut && (
                                            <>
                                                <div className="h-full border-l border-border-subtle pl-3 hidden md:block"></div>
                                                <button
                                                    onClick={() => handleCheckOutInternal(member)}
                                                    disabled={processingIds.has(member.id)}
                                                    className="cursor-pointer h-12 md:h-10 px-5 rounded-xl transition-all border flex items-center justify-center gap-2 bg-orange-500 text-black font-black text-[10px] uppercase tracking-widest shadow-lg shadow-orange-500/20 hover:bg-orange-400 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed animate-in zoom-in-95"
                                                >
                                                    {processingIds.has(member.id) ? (
                                                        <Loader2 className="size-4 animate-spin" />
                                                    ) : (
                                                        <LogOut className="size-4" />
                                                    )}
                                                    {processingIds.has(member.id) ? 'Processing...' : 'Check Out'}
                                                </button>
                                            </>
                                        )}

                                        {/* Completed Badge */}
                                        {isCheckedOut && (
                                            <div className="h-12 md:h-10 px-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 flex items-center justify-center gap-2">
                                                <CheckCircle2 className="size-4 text-emerald-500" />
                                                <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest">Day Complete</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}
