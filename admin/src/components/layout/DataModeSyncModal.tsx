
import ConfirmationModal from '../ui/ConfirmationModal';
import { Cloud, Store } from 'lucide-react';

interface DataModeSyncModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    pendingLocalFirst: boolean;
    isSyncInProgress: boolean;
    cloudCounter: number | null;
    localCounter: number | null;
    isLoadingCounters: boolean;
    shouldSyncOnSwitch: boolean;
    setShouldSyncOnSwitch: (val: boolean) => void;
}

export default function DataModeSyncModal({
    isOpen,
    onClose,
    onConfirm,
    pendingLocalFirst,
    isSyncInProgress,
    cloudCounter,
    localCounter,
    isLoadingCounters,
    shouldSyncOnSwitch,
    setShouldSyncOnSwitch
}: DataModeSyncModalProps) {
    return (
        <ConfirmationModal
            isOpen={isOpen}
            onClose={onClose}
            onConfirm={onConfirm}
            title={pendingLocalFirst ? "Switch to Local Mode" : "Switch to Cloud Mode"}
            message={pendingLocalFirst
                ? "Kya aap Firebase se is branch ka data local server ke sath sync karna chahte hain?"
                : "Internet connect ho gaya hai. Kya aap local counter ko Firebase pe sync (update) karna chahte hain?"
            }
            confirmText={isSyncInProgress ? "Syncing..." : "Switch"}
            cancelText="Cancel"
            variant="primary"
            isLoading={isSyncInProgress}
        >
            <div className="mt-6 space-y-4">
                {/* Counter Visualizer */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="p-4 rounded-2xl bg-surface-dark/50 border border-border-subtle/50 flex flex-col items-center gap-2 group/cloud transition-all hover:bg-surface-dark hover:border-primary/20">
                        <div className="size-8 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 group-hover/cloud:scale-110 transition-transform">
                            <Cloud size={16} />
                        </div>
                        <div className="text-center">
                            <span className="text-[8px] font-black uppercase tracking-widest text-text-muted block mb-0.5">Cloud Counter</span>
                            <div className="text-xl font-mono font-black text-text-main tabular-nums">
                                {isLoadingCounters ? (
                                    <div className="h-6 w-12 bg-surface-light animate-pulse rounded mx-auto" />
                                ) : cloudCounter ?? '---'}
                            </div>
                        </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface-dark/50 border border-border-subtle/50 flex flex-col items-center gap-2 group/local transition-all hover:bg-surface-dark hover:border-primary/20">
                        <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover/local:scale-110 transition-transform">
                            <Store size={16} />
                        </div>
                        <div className="text-center">
                            <span className="text-[8px] font-black uppercase tracking-widest text-text-muted block mb-0.5">Local Counter</span>
                            <div className="text-xl font-mono font-black text-text-main tabular-nums">
                                {isLoadingCounters ? (
                                    <div className="h-6 w-12 bg-surface-light animate-pulse rounded mx-auto" />
                                ) : localCounter ?? '---'}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sync Toggle */}
                <div className="flex items-center justify-between p-4 bg-primary/5 rounded-2xl border border-primary/20 shadow-sm transition-all hover:bg-primary/10">
                    <div className="flex flex-col items-start gap-1 text-left">
                        <div className="flex items-center gap-2">
                            <div className="size-2 rounded-full bg-primary animate-pulse" />
                            <span className="text-xs font-black uppercase text-text-main tracking-wider">
                                {pendingLocalFirst ? "Pull From Cloud" : "Push To Cloud"}
                            </span>
                        </div>
                        <span className="text-[10px] text-text-muted font-medium">Automatic number alignment between Cloud & Local</span>
                    </div>
                    <button
                        onClick={() => setShouldSyncOnSwitch(!shouldSyncOnSwitch)}
                        disabled={isSyncInProgress}
                        className={`relative w-12 h-6 rounded-full transition-all duration-500 p-1 cursor-pointer ${shouldSyncOnSwitch ? 'bg-primary shadow-lg shadow-primary/20' : 'bg-surface-dark border border-border-subtle'}`}
                    >
                        <div className={`size-4 rounded-full transition-all duration-500 shadow-xl ${shouldSyncOnSwitch ? 'translate-x-6 bg-black' : 'translate-x-0 bg-text-muted'}`} />
                    </button>
                </div>
            </div>
        </ConfirmationModal>
    );
}
