import { type FC, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw, AlertTriangle, Hash } from 'lucide-react';

interface ResetCounterModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (params: { resetCounter: boolean }) => void;
    isLoading: boolean;
    currentCount: number;
    branchName?: string;
}

const ResetCounterModal: FC<ResetCounterModalProps> = ({
    isOpen, onClose, onConfirm, isLoading, currentCount, branchName = 'Global'
}) => {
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
            <div className="bg-surface border border-border-subtle w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300 max-h-[90vh]">
                {/* Header */}
                <div className="p-8 border-b border-border-subtle bg-red-500/5 shrink-0">
                    <div className="flex flex-col items-center text-center gap-4">
                        <div className="size-16 rounded-3xl bg-red-500/10 flex items-center justify-center text-red-500 shadow-inner">
                            <RefreshCw className="size-8 animate-pulse" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-text-main uppercase tracking-tighter leading-none">Reset Order Sequence</h2>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-2 flex items-center justify-center gap-2">
                                <span>Branch:</span>
                                <span className="text-red-500 font-black">{branchName}</span>
                                <span className="text-text-muted/30">|</span>
                                <span>Current Count:</span>
                                <span className="text-red-500 font-black">{currentCount}</span>
                            </p>
                        </div>
                    </div>
                </div>

                {/* Body - Scrollable */}
                <div className="overflow-y-auto p-8 space-y-6 flex-1 text-center">
                    <div className="p-6 bg-red-500/5 rounded-3xl border border-red-500/20">
                        <Hash className="size-12 text-red-500 mx-auto mb-4" />
                        <h3 className="text-sm font-black uppercase tracking-widest text-text-main mb-2">Confirm Sequence Reset</h3>
                        <p className="text-[10px] text-text-muted font-bold uppercase tracking-wider leading-relaxed">
                            This will restart your order numbers from <span className="text-red-500">#001</span> across all sales terminals.
                        </p>
                    </div>

                    <div className="p-4 bg-orange-500/5 rounded-2xl border border-orange-500/20 border-dashed flex items-start gap-3 animate-in zoom-in-95 duration-300">
                        <AlertTriangle className="size-4 text-orange-400 shrink-0 mt-0.5" />
                        <p className="text-[9px] text-orange-400/80 font-black uppercase tracking-widest leading-relaxed text-left">
                            Warning: This action only resets the counter. For daily reports, please use the "Business Date" update tool below.
                        </p>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-8 bg-surface-light/50 border-t border-border-subtle flex gap-4 shrink-0">
                    <button
                        onClick={onClose}
                        disabled={isLoading}
                        className="flex-1 px-4 py-4 rounded-2xl border border-border-subtle text-text-muted font-bold uppercase text-[10px] tracking-widest hover:bg-surface-lighter transition-all cursor-pointer disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => onConfirm({ resetCounter: true })}
                        disabled={isLoading}
                        className="flex-[2] px-4 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 bg-red-500 text-white shadow-red-500/20"
                    >
                        {isLoading ? (
                            <div className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            <RefreshCw size={14} />
                        )}
                        {isLoading ? 'Processing...' : 'Reset Sequence Now'}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ResetCounterModal;
