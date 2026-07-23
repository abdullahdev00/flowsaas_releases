import { X, FilePlus, RefreshCw, Boxes, Sparkles, ChevronRight } from 'lucide-react';
import { useNotificationStore } from '../../store/useNotificationStore';

interface MoreActionsModalProps {
    isOpen: boolean;
    onClose: () => void;
    onNewData: () => void;
    onUpdateData?: () => void;
    onAddInventory?: () => void;
}

export default function MoreActionsModal({
    isOpen,
    onClose,
    onNewData,
    onUpdateData,
    onAddInventory
}: MoreActionsModalProps) {
    const { addNotification } = useNotificationStore();

    if (!isOpen) return null;

    const handleUpdateDataClick = () => {
        if (onUpdateData) {
            onUpdateData();
        } else {
            addNotification({
                type: 'info',
                title: 'Update Data',
                message: 'Update Data option selected. Further configuration will be added soon.'
            });
        }
        onClose();
    };

    const handleAddInventoryClick = () => {
        if (onAddInventory) {
            onAddInventory();
        } else {
            addNotification({
                type: 'info',
                title: 'Add Inventory',
                message: 'Inventory Add option selected. Stock management panel ready.'
            });
        }
        onClose();
    };

    const handleNewDataClick = () => {
        onNewData();
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
            {/* Backdrop with Blur */}
            <div 
                className="absolute inset-0 bg-black/60 backdrop-blur-md transition-opacity animate-in fade-in duration-200"
                onClick={onClose} 
            />

            {/* Modal Container */}
            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-2xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                {/* Decorative subtle background gradient glow */}
                <div className="absolute -top-24 -right-24 size-48 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

                {/* Header */}
                <div className="flex justify-between items-center pb-4 mb-4 border-b border-border-subtle/60">
                    <div className="flex items-center gap-2.5">
                        <div className="size-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <Sparkles className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-base sm:text-lg font-bold text-text-main tracking-tight leading-tight">
                                Quick Operations
                            </h2>
                            <p className="text-xs text-text-muted">
                                Select an action to manage menu & inventory
                            </p>
                        </div>
                    </div>

                    <button 
                        onClick={onClose}
                        type="button"
                        className="size-8 rounded-full bg-surface-lighter flex items-center justify-center text-text-muted hover:text-text-main transition-all cursor-pointer hover:bg-surface-light border border-border-subtle"
                        title="Close Modal"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Options List / Grid */}
                <div className="space-y-3">
                    {/* Option 1: New Data */}
                    <button
                        type="button"
                        onClick={handleNewDataClick}
                        className="w-full group text-left p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-surface-lighter border border-border-subtle hover:border-primary/50 hover:bg-surface-light transition-all duration-200 cursor-pointer flex items-center justify-between gap-3 shadow-sm hover:shadow-md"
                    >
                        <div className="flex items-center gap-3.5 min-w-0">
                            <div className="size-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary group-hover:scale-105 transition-transform shrink-0">
                                <FilePlus className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-sm font-bold text-text-main group-hover:text-primary transition-colors">
                                        New Data
                                    </h3>
                                    <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-[9px] font-black uppercase tracking-wider">
                                        Import
                                    </span>
                                </div>
                                <p className="text-xs text-text-muted truncate mt-0.5">
                                    Import new items from Excel / JSON file
                                </p>
                            </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-text-muted group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>

                    {/* Option 2: Update Data */}
                    <button
                        type="button"
                        onClick={handleUpdateDataClick}
                        className="w-full group text-left p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-surface-lighter border border-border-subtle hover:border-blue-500/50 hover:bg-surface-light transition-all duration-200 cursor-pointer flex items-center justify-between gap-3 shadow-sm hover:shadow-md"
                    >
                        <div className="flex items-center gap-3.5 min-w-0">
                            <div className="size-10 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 group-hover:scale-105 transition-transform shrink-0">
                                <RefreshCw className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-sm font-bold text-text-main group-hover:text-blue-400 transition-colors">
                                        Update Data
                                    </h3>
                                </div>
                                <p className="text-xs text-text-muted truncate mt-0.5">
                                    Bulk update prices and item details
                                </p>
                            </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-text-muted group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>

                    {/* Option 3: Inventory Add */}
                    <button
                        type="button"
                        onClick={handleAddInventoryClick}
                        className="w-full group text-left p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-surface-lighter border border-border-subtle hover:border-emerald-500/50 hover:bg-surface-light transition-all duration-200 cursor-pointer flex items-center justify-between gap-3 shadow-sm hover:shadow-md"
                    >
                        <div className="flex items-center gap-3.5 min-w-0">
                            <div className="size-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform shrink-0">
                                <Boxes className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-sm font-bold text-text-main group-hover:text-emerald-400 transition-colors">
                                        Inventory Add
                                    </h3>
                                </div>
                                <p className="text-xs text-text-muted truncate mt-0.5">
                                    Add stock and manage item inventory
                                </p>
                            </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-text-muted group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>
                </div>

                {/* Footer */}
                <div className="mt-5 pt-3 border-t border-border-subtle/50 flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2 rounded-xl bg-surface-lighter border border-border-subtle text-text-muted text-xs font-semibold hover:text-text-main hover:bg-surface-light transition-all cursor-pointer"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
}
