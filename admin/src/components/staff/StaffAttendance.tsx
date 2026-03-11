import { useState } from 'react';
import { ChevronLeft, ChevronRight, CheckCircle2, XCircle, AlertCircle, Clock, CreditCard, Briefcase, Loader2, DollarSign } from 'lucide-react';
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
    onTogglePaid
}: StaffAttendanceProps) {
    const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

    const handleCheckOutInternal = async (staff: Staff) => {
        setProcessingIds(prev => new Set(prev).add(staff.id));
        try {
            await onCheckOut(staff);
        } catch (error) {
            console.error("Check-out error:", error);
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
                    <div className="flex-1 md:flex-none flex items-center justify-center md:justify-start gap-3 px-4 py-3 rounded-2xl bg-orange-500/10 border border-orange-500/20 min-w-[100px]">
                        <div className="hidden md:flex size-8 rounded-full bg-orange-500 items-center justify-center text-black shadow-lg shadow-orange-500/40">
                            <AlertCircle className="size-4" />
                        </div>
                        <div className="flex flex-col items-center md:items-start text-center md:text-left">
                            <span className="text-[9px] font-black text-orange-500 uppercase tracking-widest">Leave</span>
                            <span className="text-lg font-black text-text-main leading-none">{attendanceStats.leave}</span>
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
                        return (
                            <div key={member.id} className="bg-surface border border-border-subtle rounded-3xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-5 transition-all hover:bg-surface-light/50 shadow-xl md:shadow-none">
                                {/* Staff Info (Mobile: Top, Desktop: Left) */}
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

                                        {/* Times - Visible if checked in */}
                                        <div className="mt-2 flex items-center flex-wrap gap-3">
                                            {record?.checkInTime && (
                                                <span className="flex items-center gap-1.5 text-[10px] text-text-muted font-bold bg-surface-light px-2 py-1 rounded-lg border border-border-subtle">
                                                    <Clock className="size-3 text-primary" />
                                                    {record.checkInTime.toDate ? format(record.checkInTime.toDate(), 'hh:mm a') : 'Now'}
                                                    {record.isLate && <span className="ml-1 text-red-500">• LATE</span>}
                                                </span>
                                            )}
                                            {record?.checkOutTime && (
                                                <span className="flex items-center gap-1.5 text-[10px] text-text-muted font-bold bg-surface-light px-2 py-1 rounded-lg border border-border-subtle">
                                                    <Clock className="size-3 text-orange-500" />
                                                    {record.checkOutTime.toDate ? format(record.checkOutTime.toDate(), 'hh:mm a') : 'Now'}
                                                </span>
                                            )}
                                            {record?.shiftName && (
                                                <span className="flex items-center gap-1.5 text-[10px] text-primary font-black bg-primary/10 px-2 py-1 rounded-lg border border-primary/20 uppercase tracking-widest">
                                                    {record.shiftName}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Divider for mobile */}
                                <div className="h-px bg-border-subtle w-full md:hidden"></div>

                                {/* Attendance Controls (Mobile: Grid, Desktop: Flexible Row) */}
                                <div className="w-full md:w-auto flex flex-col gap-3">

                                    {/* Action Buttons Grid */}
                                    {/* Action Buttons Grid */}
                                    <div className="flex flex-col md:flex-row md:items-center gap-3">
                                        <div className="grid grid-cols-2 md:flex md:items-center gap-2 md:gap-2 flex-1">

                                            {/* Present */}
                                            <button
                                                onClick={() => onMarkAttendance(member, 'present')}
                                                className={`cursor-pointer relative h-12 md:h-10 flex items-center justify-center gap-2 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border ${record?.status === 'present'
                                                    ? 'bg-green-500 text-black border-green-500 shadow-lg shadow-green-500/20 scale-[1.02]'
                                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-green-500/50 hover:text-green-500'
                                                    }`}
                                            >
                                                <CheckCircle2 className="size-4" />
                                                Present
                                            </button>

                                            {/* Half Day */}
                                            <button
                                                onClick={() => onMarkAttendance(member, 'half-day')}
                                                className={`cursor-pointer relative h-12 md:h-10 flex items-center justify-center gap-2 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border ${record?.status === 'half-day'
                                                    ? 'bg-yellow-500 text-black border-yellow-500 shadow-lg shadow-yellow-500/20 scale-[1.02]'
                                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-yellow-500/50 hover:text-yellow-500'
                                                    }`}
                                            >
                                                <Clock className="size-4" />
                                                Half Day
                                            </button>

                                            {/* Absent */}
                                            <button
                                                onClick={() => onMarkAttendance(member, 'absent')}
                                                className={`cursor-pointer relative h-12 md:h-10 flex items-center justify-center gap-2 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border ${record?.status === 'absent'
                                                    ? 'bg-red-500 text-white border-red-500 shadow-lg shadow-red-500/20 scale-[1.02]'
                                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-red-500/50 hover:text-red-500'
                                                    }`}
                                            >
                                                <XCircle className="size-4" />
                                                Absent
                                            </button>

                                            {/* Leave */}
                                            <button
                                                onClick={() => onMarkAttendance(member, 'leave')}
                                                className={`cursor-pointer relative h-12 md:h-10 flex items-center justify-center gap-2 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border ${record?.status === 'leave'
                                                    ? 'bg-orange-500 text-black border-orange-500 shadow-lg shadow-orange-500/20 scale-[1.02]'
                                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-orange-500/50 hover:text-orange-500'
                                                    }`}
                                            >
                                                <Briefcase className="size-4" />
                                                Leave
                                            </button>
                                        </div>

                                        {/* SMART SALARY SETTLEMENT */}
                                        {record && (record.status === 'present' || record.status === 'half-day') && (
                                            <div className="h-full border-l border-border-subtle pl-3 hidden md:block"></div>
                                        )}
                                        {record && (record.status === 'present' || record.status === 'half-day') && (
                                            <button
                                                onClick={() => onTogglePaid?.(member, record.date)}
                                                className={`cursor-pointer h-12 md:h-10 px-5 rounded-xl transition-all border group flex items-center justify-center gap-3 ${record.isPaid
                                                    ? 'bg-primary/20 border-primary text-primary shadow-inner opacity-100 hover:scale-95'
                                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/50 hover:text-primary animate-pulse'
                                                    }`}
                                                title={record.isPaid ? 'Salary Settled for today' : 'Mark as Salary Paid'}
                                            >
                                                <div className={`p-1 rounded-md transition-all ${record.isPaid ? 'bg-primary text-black' : 'bg-dark/40 text-text-muted group-hover:bg-primary/20 group-hover:text-primary'}`}>
                                                    <DollarSign size={14} className={record.isPaid ? 'scale-110' : 'opacity-40'} />
                                                </div>
                                                <div className="flex flex-col items-start min-w-[70px]">
                                                    <span className="text-[8px] font-black uppercase tracking-widest leading-none">Status</span>
                                                    <span className="text-[10px] font-black uppercase tracking-tight mt-0.5 whitespace-nowrap">
                                                        {record.isPaid ? 'SETTLED' : 'UNPAID'}
                                                    </span>
                                                </div>
                                            </button>
                                        )}
                                    </div>

                                    {/* Checkout Button - Full width on mobile if present */}
                                    {(record?.status === 'present' || record?.status === 'half-day') && !record.checkOutTime && (
                                        <button
                                            onClick={() => handleCheckOutInternal(member)}
                                            disabled={processingIds.has(member.id)}
                                            className="cursor-pointer w-full md:w-auto h-12 md:h-10 flex items-center justify-center gap-2 px-6 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all bg-orange-500 text-black shadow-lg shadow-orange-500/20 hover:bg-orange-600 animate-in zoom-in-95 disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {processingIds.has(member.id) ? (
                                                <Loader2 className="size-4 animate-spin" />
                                            ) : (
                                                <CreditCard className="size-4" />
                                            )}
                                            {processingIds.has(member.id) ? 'Processing...' : 'Check Out Now'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}
