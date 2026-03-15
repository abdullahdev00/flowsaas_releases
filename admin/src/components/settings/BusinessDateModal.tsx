import { type FC, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Save, ArrowRight, Info, AlertCircle, FileText, CheckCircle2 } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';

interface BusinessDateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (newDate: string) => void;
    onGenerateOnly: () => void;
    isLoading: boolean;
    currentDate: string;
}

const BusinessDateModal: FC<BusinessDateModalProps> = ({
    isOpen, onClose, onConfirm, onGenerateOnly, isLoading, currentDate
}) => {
    const today = new Date().toISOString().split('T')[0];
    const [selectedDate, setSelectedDate] = useState(currentDate || today);
    const [mounted, setMounted] = useState(false);
    const [reportExists, setReportExists] = useState<boolean | null>(null);

    useEffect(() => {
        setMounted(true);
        if (isOpen) {
            document.body.style.overflow = 'hidden';
            setSelectedDate(today); // Default Target to today for easier transitions
            checkReportExistence();
        } else {
            document.body.style.overflow = 'unset';
            setReportExists(null);
        }
        return () => { document.body.style.overflow = 'unset'; };
    }, [isOpen, today, currentDate]);

    const checkReportExistence = async () => {
        if (!currentDate) return;
        try {
            const vaultRef = doc(db, 'analytics_vault', currentDate);
            const snap = await getDoc(vaultRef);
            setReportExists(snap.exists());
        } catch (err) {
            console.error("Error checking report status:", err);
        }
    };

    if (!mounted || !isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-[#1a1b1e] border border-white/10 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="p-4 border-b border-white/5 flex items-center gap-3 bg-white/2">
                    <div className="p-2 bg-indigo-500/20 rounded-xl">
                        <Calendar className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-white uppercase tracking-tight">Business Protocol</h2>
                        <p className="text-[10px] text-zinc-500 font-medium uppercase tracking-widest leading-none">Daily Accounting Cycle</p>
                    </div>
                </div>

                <div className="p-5 space-y-4">
                    {/* Date Views */}
                    <div className="grid grid-cols-[1fr,auto,1fr] items-center gap-3">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider ml-1">Active</label>
                            <div className="px-3 py-2.5 bg-zinc-900/50 border border-white/5 rounded-xl text-center">
                                <span className="text-sm font-bold text-white tracking-tight">{currentDate}</span>
                            </div>
                        </div>

                        <div className="pt-5">
                            <div className="p-1.5 bg-zinc-800 rounded-lg">
                                <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider text-right block mr-1">Target</label>
                            <input
                                type="date"
                                value={selectedDate}
                                onChange={(e) => setSelectedDate(e.target.value)}
                                className="w-full px-3 py-2 bg-zinc-900 border border-indigo-500/30 rounded-xl text-sm font-bold text-white focus:outline-none focus:border-indigo-500 transition-colors text-center"
                            />
                        </div>
                    </div>

                    {/* Status Message */}
                    <div className="px-4 py-3 bg-zinc-900/80 rounded-xl border border-white/5 flex items-start gap-3">
                        <div className="mt-0.5">
                            <Info className="w-4 h-4 text-zinc-400" />
                        </div>
                        <div className="space-y-1">
                            <p className="text-xs font-bold text-zinc-200 uppercase tracking-tight">Reporting Scope</p>
                            <p className="text-[11px] text-zinc-500 leading-relaxed">
                                Shift reports will be generated for orders tagged with <span className="text-zinc-300 font-bold">{currentDate}</span>.
                            </p>
                        </div>
                    </div>

                    {/* Report Existence Badge */}
                    <div className={`px-4 py-2.5 rounded-xl border flex items-center gap-2 transition-colors ${
                        reportExists 
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' 
                            : 'bg-zinc-800/50 border-white/5 text-zinc-400'
                    }`}>
                        {reportExists ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-zinc-500" />
                        )}
                        <span className="text-[11px] font-bold uppercase tracking-wide">
                            {reportExists === null ? 'Checking Status...' : reportExists ? `Report for ${currentDate} exists (Updated)` : `No report found for ${currentDate}`}
                        </span>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-4 bg-black/20 border-t border-white/5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={onClose}
                            className="px-4 py-2.5 rounded-xl text-xs font-bold text-zinc-400 bg-transparent hover:bg-white/5 hover:text-white transition-all uppercase tracking-widest whitespace-nowrap"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={onGenerateOnly}
                            disabled={isLoading}
                            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-zinc-800 border border-white/10 hover:bg-zinc-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold uppercase tracking-widest transition-all whitespace-nowrap"
                        >
                            <FileText className="w-3.5 h-3.5 text-indigo-400" />
                            Only Report
                        </button>
                    </div>

                    <button
                        onClick={() => onConfirm(selectedDate)}
                        disabled={isLoading || selectedDate === currentDate}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800/50 disabled:text-zinc-600 disabled:border-transparent text-white rounded-xl text-xs font-black uppercase tracking-[0.15em] transition-all shadow-lg shadow-indigo-500/20 whitespace-nowrap border-b-2 border-indigo-700 active:border-b-0 active:translate-y-[1px]"
                    >
                        {isLoading ? (
                            <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                        ) : (
                            <>
                                <Save className="w-4 h-4" />
                                Sync & Change Date
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default BusinessDateModal;
