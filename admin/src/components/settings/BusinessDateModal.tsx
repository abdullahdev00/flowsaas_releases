import { type FC, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useNotificationStore } from '../../store/useNotificationStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface BusinessDateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (targetNextDate: string) => void;
    onGenerateOnly?: () => void;
    isLoading: boolean;
    currentDate: string;
    branchId?: string;
    branchName?: string;
}

const BusinessDateModal: FC<BusinessDateModalProps> = ({
    isOpen, onClose, onConfirm, onGenerateOnly, isLoading, currentDate, branchId, branchName = 'Global'
}) => {
    const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore();
    const [mounted, setMounted] = useState(false);
    const [targetDate, setTargetDate] = useState('');
    const [alreadyExists, setAlreadyExists] = useState(false);
    const [checking, setChecking] = useState(false);

    useEffect(() => {
        setMounted(true);
        if (isOpen) {
            document.body.style.overflow = 'hidden';
            // Default to local today's date
            const now = new Date();
            const year = now.getFullYear();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            setTargetDate(`${year}-${month}-${day}`);
        } else {
            document.body.style.overflow = 'unset';
            setAlreadyExists(false);
        }
        return () => { document.body.style.overflow = 'unset'; };
    }, [isOpen, currentDate]);

    // Check if target date already has a vault record
    useEffect(() => {
        if (!targetDate || !isOpen) return;

        const checkVault = async () => {
            setChecking(true);
            try {
                // Key format: YYYY-MM-DD_branchId or just YYYY-MM-DD for global
                const vaultId = branchId ? `${targetDate}_${branchId}` : targetDate;
                if (isMongoLocalEnabled) {
                    const res = await fetch(`${localServerUrl}/api/analytics_vault/${vaultId}`);
                    if (res.ok) {
                        const result = await res.json();
                        setAlreadyExists(!!result.data);
                    } else if (res.status === 404) {
                        setAlreadyExists(false);
                    } else {
                        throw new Error('Local server returned error status');
                    }
                } else {
                    const docSnap = await getDoc(doc(db, 'analytics_vault', vaultId));
                    setAlreadyExists(docSnap.exists());
                }
            } catch (err) {
                useNotificationStore.getState().addNotification({
                    type: 'error',
                    title: 'System Check Failure',
                    message: 'Could not verify existing shift data. Please check your connection.'
                });
            } finally {
                setChecking(false);
            }
        };

        const timer = setTimeout(checkVault, 500);
        return () => clearTimeout(timer);
    }, [targetDate, isOpen, branchId]);

    useEffect(() => {
        // We still check vault existence but don't need fetchLocalCounter anymore
    }, [isOpen, branchId]);

    if (!mounted || !isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-surface border border-border-subtle w-full max-w-xl rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300 max-h-[90vh]">
                {/* Header */}
                <div className="p-5 border-b border-border-subtle bg-primary/5 shrink-0">
                    <div className="flex flex-col items-center text-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                            <Calendar className="size-5" />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tight">Shift Management</h2>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-1">
                                Branch: <span className="text-primary">{branchName}</span> | Current: <span className="text-primary">{currentDate}</span>
                            </p>
                        </div>
                    </div>
                </div>

                <div className="overflow-y-auto p-5 space-y-5 flex-1 text-center">
                    <div className="p-4 bg-surface-lighter rounded-2xl border border-border-subtle">
                        <h3 className="text-[10px] font-black uppercase tracking-widest text-text-muted mb-3">Next Business Date</h3>
                        <div className="relative group max-w-xs mx-auto">
                            <input
                                type="date"
                                value={targetDate || ''}
                                onChange={(e) => setTargetDate(e.target.value)}
                                className="w-full bg-surface-base border border-border-subtle rounded-xl p-3 text-center font-black text-lg text-text-main focus:border-primary transition-all outline-none"
                            />
                        </div>

                        {alreadyExists && (
                            <div className="mt-3 p-3 bg-orange-500/10 border border-orange-500/20 rounded-xl flex items-center gap-3">
                                <AlertTriangle className="size-4 text-orange-500 shrink-0" />
                                <p className="text-[9px] text-orange-500 font-bold uppercase tracking-wider text-left">
                                    A shift report already exists for this date.
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="space-y-3">
                        <div className="p-4 bg-surface-lighter border border-border-subtle rounded-xl flex items-center gap-3">
                            <RefreshCw className="size-4 text-primary shrink-0" />
                            <div className="text-left">
                                <h4 className="text-[10px] font-black text-text-main uppercase">Recalculate Shift</h4>
                                <p className="text-[8px] text-text-muted font-bold uppercase mt-0.5">Generate report for {currentDate}</p>
                            </div>
                        </div>

                        <div className="p-4 bg-surface-lighter border border-border-subtle rounded-xl flex items-center gap-3">
                            <CheckCircle2 className="size-4 text-green-500 shrink-0" />
                            <div className="text-left">
                                <h4 className="text-[10px] font-black text-text-main uppercase">Start Session</h4>
                                <p className="text-[8px] text-text-muted font-bold uppercase mt-0.5">New orders will use {targetDate}</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-5 bg-surface-light border-t border-border-subtle flex flex-col gap-3 shrink-0">
                    <div className="flex gap-4">
                        <button
                            onClick={onClose}
                            disabled={isLoading}
                            className="flex-1 px-4 py-3 rounded-2xl bg-surface-lighter border border-border-subtle text-black font-black uppercase text-[10px] tracking-widest hover:bg-surface transition-all cursor-pointer disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={() => onConfirm(targetDate)}
                            disabled={isLoading || !targetDate || checking}
                            className={`flex-[2] px-4 py-3 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${alreadyExists ? 'bg-orange-600 text-white shadow-orange-500/20' : 'bg-primary text-black shadow-primary/20'}`}
                        >
                            {isLoading ? (
                                <div className="size-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                            ) : (
                                <Calendar size={14} />
                            )}
                            {isLoading ? 'Processing...' : alreadyExists ? 'Merge with Existing Session' : 'Close Day & Start New Session'}
                        </button>
                    </div>

                    {onGenerateOnly && (
                        <button
                            onClick={onGenerateOnly}
                            disabled={isLoading}
                            className="w-full py-2.5 rounded-xl border border-primary/20 text-primary font-black uppercase text-[9px] tracking-[0.2em] hover:bg-primary/5 transition-all cursor-pointer disabled:opacity-50"
                        >
                            Update Current Shift Report Only
                        </button>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

export default BusinessDateModal;
