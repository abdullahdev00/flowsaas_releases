import { type FC, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw, FileText, LayoutGrid, Clock, AlertTriangle, Hash } from 'lucide-react';

interface ResetCounterModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (params: { generateReport: boolean; resetCounter: boolean; sessionMode: 'update' | 'new' }) => void;
    onPreview: (params: { sessionMode: 'update' | 'new' }) => Promise<any>;
    isLoading: boolean;
    currentCount: number;
    sessionStart: Date | null;
    entryExists: boolean;
}

const ResetCounterModal: FC<ResetCounterModalProps> = ({
    isOpen, onClose, onConfirm, onPreview, isLoading, currentCount, sessionStart, entryExists
}) => {
    const [generateReport, setGenerateReport] = useState(true);
    const [resetCounter, setResetCounter] = useState(true);
    const [sessionMode, setSessionMode] = useState<'update' | 'new'>('update');
    const [previewData, setPreviewData] = useState<any>(null);
    const [isPreviewing, setIsPreviewing] = useState(false);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => { document.body.style.overflow = 'unset'; };
    }, [isOpen]);

    if (!mounted || !isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-dark/90 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-surface border border-border-subtle w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300">
                {/* Header */}
                <div className="p-8 border-b border-border-subtle bg-red-500/5">
                    <div className="flex flex-col items-center text-center gap-4">
                        <div className="size-16 rounded-3xl bg-red-500/10 flex items-center justify-center text-red-500 shadow-inner">
                            <RefreshCw className="size-8 animate-pulse" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-text-main uppercase tracking-tighter leading-none">Reset Order Sequence</h2>
                            {sessionStart && (
                                <p className="text-[9px] text-primary font-black uppercase tracking-[0.2em] mt-2">
                                    Session Syncing to: {sessionStart.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </p>
                            )}
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-2">
                                Current Active Count: <span className="text-red-500">{currentCount}</span>
                            </p>
                        </div>
                    </div>
                </div>

                {/* Body */}
                <div className="p-8 space-y-6">
                    {/* Reset Counter Toggle */}
                    <div
                        onClick={() => setResetCounter(!resetCounter)}
                        className={`p-5 rounded-3xl border transition-all cursor-pointer select-none group ${resetCounter ? 'bg-red-500/5 border-red-500/30' : 'bg-surface-light border-border-subtle opacity-60'}`}
                    >
                        <div className="flex items-center gap-4">
                            <div className={`size-12 rounded-2xl flex items-center justify-center transition-all ${resetCounter ? 'bg-red-500 text-white scale-110' : 'bg-surface-lighter text-text-muted'}`}>
                                <Hash size={20} />
                            </div>
                            <div className="flex-1">
                                <h3 className="text-xs font-black uppercase tracking-widest text-text-main">Reset Sequence</h3>
                                <p className="text-[9px] text-text-muted font-bold uppercase mt-1">
                                    Restarts order numbers from #001
                                </p>
                            </div>
                            <div className={`w-12 h-6 rounded-full relative transition-all ${resetCounter ? 'bg-red-500' : 'bg-surface-lighter'}`}>
                                <div className={`absolute top-1 size-4 rounded-full bg-white transition-all ${resetCounter ? 'right-1' : 'left-1'}`} />
                            </div>
                        </div>
                    </div>

                    {/* Report Toggle */}
                    <div
                        onClick={() => {
                            setGenerateReport(!generateReport);
                            if (generateReport) setPreviewData(null);
                        }}
                        className={`p-5 rounded-3xl border transition-all cursor-pointer select-none group ${generateReport ? 'bg-primary/5 border-primary/30' : 'bg-surface-light border-border-subtle opacity-60'}`}
                    >
                        <div className="flex items-center gap-4">
                            <div className={`size-12 rounded-2xl flex items-center justify-center transition-all ${generateReport ? 'bg-primary text-black scale-110' : 'bg-surface-lighter text-text-muted'}`}>
                                <FileText size={20} />
                            </div>
                            <div className="flex-1">
                                <h3 className="text-xs font-black uppercase tracking-widest text-text-main">Generate Shift Report</h3>
                                <p className="text-[9px] text-text-muted font-bold uppercase mt-1">
                                    {entryExists ? 'Existing report found for this date' : 'Creating initial report for this session'}
                                </p>
                            </div>
                            <div className={`w-12 h-6 rounded-full relative transition-all ${generateReport ? 'bg-primary' : 'bg-surface-lighter'}`}>
                                <div className={`absolute top-1 size-4 rounded-full bg-white transition-all ${generateReport ? 'right-1' : 'left-1'}`} />
                            </div>
                        </div>
                    </div>

                    {/* Preview Button & Data */}
                    {generateReport && (
                        <div className="animate-in fade-in slide-in-from-top-2 duration-300 space-y-4">
                            {!previewData ? (
                                <button
                                    onClick={async () => {
                                        setIsPreviewing(true);
                                        const data = await onPreview({ sessionMode });
                                        setPreviewData(data);
                                        setIsPreviewing(false);
                                    }}
                                    disabled={isPreviewing}
                                    className="w-full p-4 bg-primary/10 border border-primary/20 rounded-2xl text-primary text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-primary hover:text-black transition-all disabled:opacity-50 cursor-pointer"
                                >
                                    {isPreviewing ? <div className="size-3 border-2 border-primary/30 border-t-primary rounded-full animate-spin" /> : <FileText size={14} />}
                                    {isPreviewing ? 'Calculating Stats...' : 'Preview Report Stats'}
                                </button>
                            ) : (
                                <div className="space-y-3">
                                    <div className="grid grid-cols-2 gap-3 p-4 bg-primary/5 rounded-[1.5rem] border border-primary/20 border-dashed animate-in zoom-in-95 duration-300">
                                        <div className="flex flex-col items-center text-center p-2 bg-dark/20 rounded-xl border border-white/5">
                                            <span className="text-[7px] font-black text-text-muted uppercase tracking-widest mb-1">Attempted</span>
                                            <span className="text-sm font-black text-primary">{previewData.totals?.orderCount || 0}</span>
                                        </div>
                                        <div className="flex flex-col items-center text-center p-2 bg-dark/20 rounded-xl border border-white/5">
                                            <span className="text-[7px] font-black text-text-muted uppercase tracking-widest mb-1">Successful</span>
                                            <span className="text-sm font-black text-emerald-500">{previewData.breakdowns?.status?.completed || 0}</span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 p-4 bg-primary/5 rounded-[1.5rem] border border-primary/20 border-dashed animate-in zoom-in-95 duration-300">
                                        <div className="flex flex-col items-center text-center border-r border-primary/10 px-2">
                                            <span className="text-[7px] font-black text-text-muted uppercase tracking-widest mb-1">Total Revenue</span>
                                            <span className="text-xs font-black text-primary">Rs. {previewData.totals?.revenue?.toLocaleString() || 0}</span>
                                        </div>
                                        <div className="flex flex-col items-center text-center">
                                            <span className="text-[7px] font-black text-text-muted uppercase tracking-widest mb-1">Est. Profit</span>
                                            <span className="text-xs font-black text-green-500">Rs. {Math.round(previewData.totals?.profit || 0).toLocaleString()}</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Session Mode Selector (Only if report enabled AND entry exists) */}
                    {generateReport && entryExists && (
                        <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted ml-1">Archive Strategy</span>
                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    onClick={() => { setSessionMode('update'); setPreviewData(null); }}
                                    className={`p-4 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${sessionMode === 'update' ? 'bg-primary/10 border-primary text-primary' : 'bg-surface-light border-border-subtle text-text-muted'}`}
                                >
                                    <LayoutGrid size={18} />
                                    <span className="text-[9px] font-black uppercase tracking-widest">Update Today</span>
                                </button>
                                <button
                                    onClick={() => { setSessionMode('new'); setPreviewData(null); }}
                                    className={`p-4 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${sessionMode === 'new' ? 'bg-primary/10 border-primary text-primary' : 'bg-surface-light border-border-subtle text-text-muted'}`}
                                >
                                    <Clock size={18} />
                                    <span className="text-[9px] font-black uppercase tracking-widest">New Session</span>
                                </button>
                            </div>
                            <p className="text-[8px] text-text-muted font-medium italic text-center px-2">
                                {sessionMode === 'update'
                                    ? "Merges this shift's data into the existing report for today."
                                    : "Creates a separate dated entry for this specific shift session."}
                            </p>
                        </div>
                    )}

                    {resetCounter && (
                        <div className="p-4 bg-orange-500/5 rounded-2xl border border-orange-500/20 border-dashed flex items-start gap-3 animate-in zoom-in-95 duration-300">
                            <AlertTriangle className="size-4 text-orange-400 shrink-0 mt-0.5" />
                            <p className="text-[9px] text-orange-400/80 font-black uppercase tracking-widest leading-relaxed">
                                Warning: Order numbers will restart from #001 across all terminals.
                            </p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-8 bg-surface-light/50 border-t border-border-subtle flex gap-4">
                    <button
                        onClick={onClose}
                        disabled={isLoading}
                        className="flex-1 px-4 py-4 rounded-2xl border border-border-subtle text-text-muted font-bold uppercase text-[10px] tracking-widest hover:bg-surface-lighter transition-all cursor-pointer disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => onConfirm({ generateReport, resetCounter, sessionMode })}
                        disabled={isLoading || (!generateReport && !resetCounter)}
                        className={`flex-[2] px-4 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${resetCounter ? 'bg-red-500 text-white shadow-red-500/20' : 'bg-primary text-black shadow-primary/20'
                            }`}
                    >
                        {isLoading ? (
                            <div className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            resetCounter ? <RefreshCw size={14} /> : <FileText size={14} />
                        )}
                        {isLoading ? 'Processing...' : (resetCounter ? 'Reset & Sync' : 'Sync Report Only')}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ResetCounterModal;
