import { useState, useMemo } from 'react';
import {
    X,
    ArrowRight,
    Zap,
    Banknote,
    Timer,
    TrendingDown,
    TrendingUp,
    CheckCircle2,
    MinusCircle,
    Settings2,
    AlertTriangle
} from 'lucide-react';
import type { Staff, AttendanceRecord, Shift } from './types';

interface CheckoutModalProps {
    isOpen: boolean;
    onClose: () => void;
    staff: Staff | null;
    record: AttendanceRecord | null;
    shift: Shift | null;
    onConfirm: (data: CheckoutResult) => void;
}

export interface CheckoutResult {
    workedHours: number;
    expectedHours: number;
    dailyRate: number;
    hourlyRate: number;
    earnedAmount: number;
    // Early leave
    isEarlyLeave: boolean;
    earlyLeaveHours: number;
    earlyLeaveDeduction: number;
    earlyLeaveApplied: boolean;
    // Overtime
    isOvertime: boolean;
    overtimeHours: number;
    overtimeAmount: number;
    overtimeApplied: boolean;
}

export default function CheckoutModal({ isOpen, onClose, staff, record, shift, onConfirm }: CheckoutModalProps) {
    const [applyDeduction, setApplyDeduction] = useState(true);
    const [applyOvertime, setApplyOvertime] = useState(false);
    const [customFine, setCustomFine] = useState('');
    const [customOvertime, setCustomOvertime] = useState('');
    const [useCustomFine, setUseCustomFine] = useState(false);
    const [useCustomOvertime, setUseCustomOvertime] = useState(false);
    const [gracePeriod, setGracePeriod] = useState(15); // minutes, adjustable
    const [showGraceSettings, setShowGraceSettings] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const calculations = useMemo(() => {
        if (!staff || !record || !record.checkInTime) return null;

        const now = new Date();
        const checkIn = record.checkInTime?.toDate ? record.checkInTime.toDate() : new Date(record.checkInTime);

        // Determine if a real shift exists
        const hasShift = !!(shift?.startTime && shift?.endTime) || !!(staff.shiftStart && staff.shiftEnd);

        // Get shift times — if no shift defined, use check-in time + 8h default
        let shiftStartStr: string;
        let shiftEndStr: string;

        if (shift?.startTime && shift?.endTime) {
            shiftStartStr = shift.startTime;
            shiftEndStr = shift.endTime;
        } else if (staff.shiftStart && staff.shiftEnd) {
            shiftStartStr = staff.shiftStart;
            shiftEndStr = staff.shiftEnd;
        } else {
            // No shift defined — use check-in time as start, +8h as end
            const checkInH = checkIn.getHours().toString().padStart(2, '0');
            const checkInM = checkIn.getMinutes().toString().padStart(2, '0');
            shiftStartStr = `${checkInH}:${checkInM}`;

            const defaultEnd = new Date(checkIn.getTime() + 8 * 60 * 60 * 1000);
            const endH2 = defaultEnd.getHours().toString().padStart(2, '0');
            const endM2 = defaultEnd.getMinutes().toString().padStart(2, '0');
            shiftEndStr = `${endH2}:${endM2}`;
        }

        const [endH, endM] = shiftEndStr.split(':').map(Number);
        const [startH, startM] = shiftStartStr.split(':').map(Number);

        const shiftEnd = new Date(now);
        shiftEnd.setHours(endH, endM, 0, 0);

        // Expected hours from shift definition
        let expectedHours = ((endH * 60 + endM) - (startH * 60 + startM)) / 60;
        if (expectedHours <= 0) expectedHours = 8; // Fallback for overnight shifts

        // Actual worked hours
        const workedMs = now.getTime() - checkIn.getTime();
        const workedHours = Math.max(0, workedMs / (1000 * 60 * 60));

        // Salary calculations
        const salaryAmount = staff.salary?.amount || 0;
        const frequency = staff.salary?.frequency || 'monthly';

        let dailyRate = 0;
        if (frequency === 'monthly') {
            dailyRate = salaryAmount / 30;
        } else {
            dailyRate = salaryAmount;
        }
        const hourlyRate = expectedHours > 0 ? dailyRate / expectedHours : 0;

        // Grace period in hours
        const graceHours = gracePeriod / 60;

        // Early leave detection (uses adjustable grace period)
        const isEarlyLeave = now < shiftEnd && workedHours < (expectedHours - graceHours);
        const earlyLeaveHours = isEarlyLeave ? Math.max(0, expectedHours - workedHours) : 0;
        const autoDeduction = earlyLeaveHours * hourlyRate;

        // Overtime detection (uses adjustable grace period)
        const isOvertime = now > shiftEnd && workedHours > (expectedHours + graceHours);
        const overtimeHours = isOvertime ? Math.max(0, workedHours - expectedHours) : 0;
        // Default 1x rate (same hourly rate, no multiplier)
        const autoOvertimeAmount = overtimeHours * hourlyRate;

        // Determine actual deduction/overtime amounts
        const earlyLeaveDeduction = useCustomFine && customFine ? Number(customFine) : autoDeduction;
        const overtimeAmount = useCustomOvertime && customOvertime ? Number(customOvertime) : autoOvertimeAmount;

        // Final earnings
        let earnedAmount = dailyRate;
        if (isEarlyLeave && applyDeduction) {
            earnedAmount = Math.max(0, dailyRate - earlyLeaveDeduction);
        }
        if (isOvertime && applyOvertime) {
            earnedAmount = dailyRate + overtimeAmount;
        }

        return {
            workedHours,
            expectedHours,
            dailyRate,
            hourlyRate,
            earnedAmount,
            isEarlyLeave,
            earlyLeaveHours,
            earlyLeaveDeduction,
            autoDeduction,
            isOvertime,
            overtimeHours,
            overtimeAmount,
            autoOvertimeAmount,
            hasShift,
            shiftStartStr,
            shiftEndStr,
            checkInFormatted: checkIn.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            nowFormatted: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        };
    }, [staff, record, shift, applyDeduction, applyOvertime, customFine, customOvertime, useCustomFine, useCustomOvertime, gracePeriod]);

    if (!isOpen || !staff || !record || !calculations) return null;

    const handleConfirm = async () => {
        setSubmitting(true);
        try {
            const result: CheckoutResult = {
                workedHours: calculations.workedHours,
                expectedHours: calculations.expectedHours,
                dailyRate: calculations.dailyRate,
                hourlyRate: calculations.hourlyRate,
                earnedAmount: calculations.earnedAmount,
                isEarlyLeave: calculations.isEarlyLeave,
                earlyLeaveHours: calculations.earlyLeaveHours,
                earlyLeaveDeduction: calculations.isEarlyLeave && applyDeduction ? calculations.earlyLeaveDeduction : 0,
                earlyLeaveApplied: calculations.isEarlyLeave && applyDeduction,
                isOvertime: calculations.isOvertime,
                overtimeHours: calculations.overtimeHours,
                overtimeAmount: calculations.isOvertime && applyOvertime ? calculations.overtimeAmount : 0,
                overtimeApplied: calculations.isOvertime && applyOvertime,
            };
            await onConfirm(result);
        } finally {
            setSubmitting(false);
        }
    };

    const isNormalCheckout = !calculations.isEarlyLeave && !calculations.isOvertime;

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-xl" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-lg rounded-[2rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 max-h-[90vh] flex flex-col">

                {/* Header */}
                <div className={`p-6 border-b border-border-subtle flex items-center justify-between shrink-0 ${
                    calculations.isEarlyLeave ? 'bg-gradient-to-r from-yellow-500/10 to-surface' :
                    calculations.isOvertime ? 'bg-gradient-to-r from-emerald-500/10 to-surface' :
                    'bg-gradient-to-r from-primary/10 to-surface'
                }`}>
                    <div className="flex items-center gap-4">
                        <div className={`size-12 rounded-2xl flex items-center justify-center border ${
                            calculations.isEarlyLeave ? 'bg-yellow-500/15 text-yellow-500 border-yellow-500/20' :
                            calculations.isOvertime ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/20' :
                            'bg-primary/15 text-primary border-primary/20'
                        }`}>
                            {calculations.isEarlyLeave ? <AlertTriangle size={24} /> :
                             calculations.isOvertime ? <Zap size={24} /> :
                             <CheckCircle2 size={24} />}
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-text-main uppercase tracking-tight">
                                {calculations.isEarlyLeave ? 'Early Checkout' :
                                 calculations.isOvertime ? 'Overtime Detected' :
                                 'Normal Checkout'}
                            </h2>
                            <p className="text-xs text-text-muted font-bold">{staff.displayName}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {/* Grace Period Settings Toggle */}
                        <button
                            onClick={() => setShowGraceSettings(!showGraceSettings)}
                            className={`size-9 rounded-xl border flex items-center justify-center cursor-pointer transition-all ${
                                showGraceSettings
                                    ? 'bg-primary/15 border-primary/30 text-primary'
                                    : 'border-border-subtle hover:bg-dark/20 text-text-muted hover:text-text-main'
                            }`}
                            title="Grace Period Settings"
                        >
                            <Settings2 size={16} />
                        </button>
                        <button onClick={onClose} className="size-9 rounded-xl border border-border-subtle hover:bg-dark/20 text-text-muted hover:text-text-main flex items-center justify-center cursor-pointer transition-all">
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Scrollable Content */}
                <div className="p-6 space-y-5 overflow-y-auto flex-1 scrollbar-thin scrollbar-thumb-border-subtle">

                    {/* Grace Period Settings (collapsible) */}
                    {showGraceSettings && (
                        <div className="bg-surface-light border border-primary/20 rounded-2xl p-4 space-y-3 animate-in slide-in-from-top-2 duration-200">
                            <div className="flex items-center gap-2">
                                <Settings2 size={14} className="text-primary" />
                                <span className="text-[10px] font-black text-primary uppercase tracking-widest">Grace Period Settings</span>
                            </div>
                            <p className="text-[9px] text-text-muted font-bold opacity-70">
                                Staff within this grace period of shift end will count as normal checkout (no early leave / no overtime)
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    type="number"
                                    value={gracePeriod}
                                    onChange={(e) => setGracePeriod(Math.max(0, Number(e.target.value)))}
                                    min={0}
                                    max={120}
                                    className="w-16 bg-dark/30 border border-border-subtle rounded-xl px-2 py-2 text-sm font-black text-text-main focus:outline-none focus:border-primary/50 text-center shrink-0"
                                />
                                <span className="text-xs font-bold text-text-muted shrink-0">minutes</span>
                                <div className="flex gap-1 flex-wrap ml-auto">
                                    {[0, 5, 10, 15, 30].map(v => (
                                        <button
                                            key={v}
                                            onClick={() => setGracePeriod(v)}
                                            className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all border ${
                                                gracePeriod === v
                                                    ? 'bg-primary text-black border-primary'
                                                    : 'bg-dark/20 text-text-muted border-border-subtle hover:border-primary/30'
                                            }`}
                                        >
                                            {v}m
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Time Summary */}
                    <div className="bg-surface-light border border-border-subtle rounded-2xl p-4">
                        <div className="grid grid-cols-3 gap-3 text-center">
                            <div>
                                <span className="text-[8px] font-black text-emerald-500 uppercase tracking-widest block mb-1">Check In</span>
                                <span className="text-sm font-black text-text-main">{calculations.checkInFormatted}</span>
                            </div>
                            <div className="flex flex-col items-center justify-center">
                                <ArrowRight size={16} className="text-text-muted mb-1" />
                                <span className="text-[10px] font-black text-text-main bg-primary/10 text-primary px-2 py-0.5 rounded">
                                    {calculations.workedHours.toFixed(1)}h worked
                                </span>
                            </div>
                            <div>
                                <span className="text-[8px] font-black text-orange-500 uppercase tracking-widest block mb-1">Now</span>
                                <span className="text-sm font-black text-text-main">{calculations.nowFormatted}</span>
                            </div>
                        </div>

                        <div className="mt-3 pt-3 border-t border-border-subtle flex justify-between items-center flex-wrap gap-1">
                            <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">
                                Shift: {shift?.name || (calculations.hasShift ? 'Custom' : 'No Shift')}
                            </span>
                            <span className="text-[9px] font-bold text-text-muted">
                                Expected: {calculations.expectedHours.toFixed(1)}h ({calculations.shiftStartStr} → {calculations.shiftEndStr})
                            </span>
                        </div>
                    </div>

                    {/* No Shift Warning */}
                    {!calculations.hasShift && (
                        <div className="bg-orange-500/8 border border-orange-500/20 rounded-xl p-3 flex items-center gap-3">
                            <AlertTriangle size={16} className="text-orange-500 shrink-0" />
                            <p className="text-[9px] font-bold text-text-muted">
                                <span className="text-orange-400 font-black">No shift assigned.</span> Using check-in + 8h as default. Assign a shift for accurate tracking.
                            </p>
                        </div>
                    )}

                    {/* ─── EARLY LEAVE SECTION ─── */}
                    {calculations.isEarlyLeave && (
                        <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-2xl p-5 space-y-4">
                            <div className="flex items-center gap-3">
                                <TrendingDown size={18} className="text-yellow-500" />
                                <div>
                                    <span className="text-xs font-black text-yellow-500 uppercase tracking-widest">Early Leave Detected</span>
                                    <p className="text-[10px] text-text-muted font-bold">
                                        Staff is leaving <span className="text-yellow-400">{calculations.earlyLeaveHours.toFixed(1)} hours</span> before shift ends
                                    </p>
                                </div>
                            </div>

                            {/* Toggle: Apply deduction */}
                            <div className="flex items-center justify-between bg-dark/20 rounded-xl p-3 border border-border-subtle">
                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={() => setApplyDeduction(!applyDeduction)}
                                        className={`size-5 rounded-md border-2 flex items-center justify-center cursor-pointer transition-all ${
                                            applyDeduction ? 'bg-yellow-500 border-yellow-500' : 'border-border-subtle hover:border-yellow-500/50'
                                        }`}
                                    >
                                        {applyDeduction && <CheckCircle2 size={12} className="text-black" />}
                                    </button>
                                    <span className="text-xs font-black text-text-main uppercase tracking-tight">Apply Hourly Deduction?</span>
                                </div>
                                <span className="text-sm font-black text-yellow-500">
                                    - {Math.round(calculations.earlyLeaveDeduction).toLocaleString()}
                                </span>
                            </div>

                            {applyDeduction && (
                                <div className="space-y-3">
                                    {/* Auto / Custom Toggle */}
                                    <div className="flex bg-dark/20 rounded-lg p-1 border border-border-subtle">
                                        <button
                                            onClick={() => setUseCustomFine(false)}
                                            className={`flex-1 py-1.5 rounded-md text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all ${
                                                !useCustomFine ? 'bg-yellow-500 text-black' : 'text-text-muted hover:text-text-main'
                                            }`}
                                        >
                                            Auto ({Math.round(calculations.autoDeduction).toLocaleString()})
                                        </button>
                                        <button
                                            onClick={() => setUseCustomFine(true)}
                                            className={`flex-1 py-1.5 rounded-md text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all ${
                                                useCustomFine ? 'bg-yellow-500 text-black' : 'text-text-muted hover:text-text-main'
                                            }`}
                                        >
                                            Custom
                                        </button>
                                    </div>

                                    {useCustomFine ? (
                                        <input
                                            type="number"
                                            value={customFine}
                                            onChange={(e) => setCustomFine(e.target.value)}
                                            placeholder={`Enter deduction amount...`}
                                            className="w-full bg-dark/30 border border-border-subtle rounded-xl px-4 py-2.5 text-sm font-bold text-text-main placeholder:text-text-muted/40 focus:outline-none focus:border-yellow-500/50"
                                        />
                                    ) : (
                                        <p className="text-[8px] text-text-muted font-bold opacity-60">
                                            Hourly Rate: {Math.round(calculations.hourlyRate).toLocaleString()} × {calculations.earlyLeaveHours.toFixed(1)} hours missed = {Math.round(calculations.autoDeduction).toLocaleString()}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ─── OVERTIME SECTION ─── */}
                    {calculations.isOvertime && (
                        <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl p-5 space-y-4">
                            <div className="flex items-center gap-3">
                                <TrendingUp size={18} className="text-emerald-500" />
                                <div>
                                    <span className="text-xs font-black text-emerald-500 uppercase tracking-widest">Overtime Detected</span>
                                    <p className="text-[10px] text-text-muted font-bold">
                                        Staff worked <span className="text-emerald-400">{calculations.overtimeHours.toFixed(1)} extra hours</span> beyond shift
                                    </p>
                                </div>
                            </div>

                            {/* Toggle: Apply overtime */}
                            <div className="flex items-center justify-between bg-dark/20 rounded-xl p-3 border border-border-subtle">
                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={() => setApplyOvertime(!applyOvertime)}
                                        className={`size-5 rounded-md border-2 flex items-center justify-center cursor-pointer transition-all ${
                                            applyOvertime ? 'bg-emerald-500 border-emerald-500' : 'border-border-subtle hover:border-emerald-500/50'
                                        }`}
                                    >
                                        {applyOvertime && <CheckCircle2 size={12} className="text-black" />}
                                    </button>
                                    <span className="text-xs font-black text-text-main uppercase tracking-tight">Add Overtime Pay?</span>
                                </div>
                                <span className="text-sm font-black text-emerald-500">
                                    + {Math.round(calculations.overtimeAmount).toLocaleString()}
                                </span>
                            </div>

                            {applyOvertime && (
                                <div className="space-y-3">
                                    {/* Auto / Custom Toggle */}
                                    <div className="flex bg-dark/20 rounded-lg p-1 border border-border-subtle">
                                        <button
                                            onClick={() => setUseCustomOvertime(false)}
                                            className={`flex-1 py-1.5 rounded-md text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all ${
                                                !useCustomOvertime ? 'bg-emerald-500 text-black' : 'text-text-muted hover:text-text-main'
                                            }`}
                                        >
                                            Auto ({Math.round(calculations.autoOvertimeAmount).toLocaleString()})
                                        </button>
                                        <button
                                            onClick={() => setUseCustomOvertime(true)}
                                            className={`flex-1 py-1.5 rounded-md text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all ${
                                                useCustomOvertime ? 'bg-emerald-500 text-black' : 'text-text-muted hover:text-text-main'
                                            }`}
                                        >
                                            Custom
                                        </button>
                                    </div>

                                    {useCustomOvertime ? (
                                        <input
                                            type="number"
                                            value={customOvertime}
                                            onChange={(e) => setCustomOvertime(e.target.value)}
                                            placeholder="Enter overtime amount..."
                                            className="w-full bg-dark/30 border border-border-subtle rounded-xl px-4 py-2.5 text-sm font-bold text-text-main placeholder:text-text-muted/40 focus:outline-none focus:border-emerald-500/50"
                                        />
                                    ) : (
                                        <p className="text-[8px] text-text-muted font-bold opacity-60">
                                            Hourly Rate: {Math.round(calculations.hourlyRate).toLocaleString()} × {calculations.overtimeHours.toFixed(1)} extra hours = {Math.round(calculations.autoOvertimeAmount).toLocaleString()}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ─── NORMAL CHECKOUT ─── */}
                    {isNormalCheckout && (
                        <div className="bg-primary/5 border border-primary/20 rounded-2xl p-5 flex items-center gap-4">
                            <CheckCircle2 size={24} className="text-primary shrink-0" />
                            <div>
                                <span className="text-xs font-black text-primary uppercase tracking-widest">Full Day Completed</span>
                                <p className="text-[10px] text-text-muted font-bold mt-0.5">
                                    Staff has completed their shift. Full day salary will be recorded.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* ─── FINAL SUMMARY ─── */}
                    <div className="bg-surface-light border-2 border-border-subtle rounded-2xl p-5 space-y-3">
                        <div className="flex items-center gap-2 mb-2">
                            <Banknote size={16} className="text-primary" />
                            <span className="text-xs font-black text-text-main uppercase tracking-widest">Today's Salary Summary</span>
                        </div>

                        <div className="space-y-2">
                            <div className="flex justify-between text-[10px] font-bold text-text-muted">
                                <span>Base Daily Rate</span>
                                <span className="text-text-main">{Math.round(calculations.dailyRate).toLocaleString()}</span>
                            </div>
                            {calculations.isEarlyLeave && applyDeduction && (
                                <div className="flex justify-between text-[10px] font-bold text-yellow-500">
                                    <span>Early Leave Deduction ({calculations.earlyLeaveHours.toFixed(1)}h)</span>
                                    <span>- {Math.round(calculations.earlyLeaveDeduction).toLocaleString()}</span>
                                </div>
                            )}
                            {calculations.isOvertime && applyOvertime && (
                                <div className="flex justify-between text-[10px] font-bold text-emerald-500">
                                    <span>Overtime Bonus ({calculations.overtimeHours.toFixed(1)}h)</span>
                                    <span>+ {Math.round(calculations.overtimeAmount).toLocaleString()}</span>
                                </div>
                            )}
                            <div className="border-t border-border-subtle pt-2 mt-2 flex justify-between items-center">
                                <span className="text-xs font-black text-text-main uppercase tracking-widest">Final Earning</span>
                                <span className={`text-xl font-black tracking-tighter ${
                                    calculations.earnedAmount < calculations.dailyRate ? 'text-yellow-500' :
                                    calculations.earnedAmount > calculations.dailyRate ? 'text-emerald-400' :
                                    'text-primary'
                                }`}>
                                    {Math.round(calculations.earnedAmount).toLocaleString()}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-3">
                        <button
                            onClick={onClose}
                            className="flex-1 py-3.5 rounded-xl border border-border-subtle text-text-muted font-black text-xs uppercase tracking-widest hover:bg-dark/20 transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleConfirm}
                            disabled={submitting}
                            className={`flex-1 py-3.5 rounded-xl font-black text-xs uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 ${
                                calculations.isEarlyLeave
                                    ? 'bg-yellow-500 text-black shadow-lg shadow-yellow-500/20 hover:bg-yellow-400'
                                    : calculations.isOvertime
                                    ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20 hover:bg-emerald-400'
                                    : 'bg-primary text-black shadow-lg shadow-primary/20 hover:bg-primary/90'
                            }`}
                        >
                            {submitting ? (
                                <Timer size={16} className="animate-spin" />
                            ) : (
                                <>
                                    {calculations.isEarlyLeave ? <MinusCircle size={16} /> :
                                     calculations.isOvertime ? <TrendingUp size={16} /> :
                                     <CheckCircle2 size={16} />}
                                    Checkout
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
