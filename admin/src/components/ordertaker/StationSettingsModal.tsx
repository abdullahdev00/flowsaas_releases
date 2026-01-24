import type { FC } from 'react';
import { X, LayoutGrid, Monitor, CheckCircle2, Circle, Wallet } from 'lucide-react';

interface StationSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    config: {
        requireTableForDineIn: boolean;
        defaultPaymentPaid: boolean;
    };
    onSave: (config: any) => void;
}

const StationSettingsModal: FC<StationSettingsModalProps> = ({ isOpen, onClose, config, onSave }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-dark/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
            <div
                className="bg-surface border border-border-subtle w-full max-w-md rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface">
                    <h2 className="text-xl font-black text-text-main uppercase tracking-tighter flex items-center gap-2">
                        <Monitor className="text-primary w-6 h-6" />
                        Station Config
                    </h2>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center text-text-muted transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] mb-4">Local Interface Settings</p>

                    <button
                        onClick={() => onSave({ ...config, requireTableForDineIn: !config.requireTableForDineIn })}
                        className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                    >
                        <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.requireTableForDineIn ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted'}`}>
                            <LayoutGrid size={24} />
                        </div>
                        <div className="flex-1 text-left">
                            <h4 className="text-text-main font-bold text-sm uppercase">Table Selection</h4>
                            <p className="text-[10px] text-text-muted uppercase tracking-wider">Required for Dine-in orders</p>
                        </div>
                        {config.requireTableForDineIn ? <CheckCircle2 className="text-primary" /> : <Circle className="text-text-muted" />}
                    </button>

                    <button
                        onClick={() => onSave({ ...config, defaultPaymentPaid: !config.defaultPaymentPaid })}
                        className="w-full flex items-center gap-4 p-4 rounded-2xl bg-surface-light border border-border-subtle hover:border-primary/30 transition-all group cursor-pointer"
                    >
                        <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.defaultPaymentPaid ? 'bg-green-500 text-white' : 'bg-surface-lighter text-text-muted'}`}>
                            <Wallet size={24} />
                        </div>
                        <div className="flex-1 text-left">
                            <h4 className="text-text-main font-bold text-sm uppercase">Default Payment</h4>
                            <p className="text-[10px] text-text-muted uppercase tracking-wider">New orders as {config.defaultPaymentPaid ? 'Paid' : 'Unpaid'}</p>
                        </div>
                        {config.defaultPaymentPaid ? <CheckCircle2 className="text-green-500" /> : <Circle className="text-text-muted" />}
                    </button>
                </div>

                <div className="p-6 bg-dark/20 border-t border-border-subtle">
                    <button
                        onClick={onClose}
                        className="w-full py-4 bg-surface-light hover:bg-surface-lighter text-text-main font-black uppercase text-xs tracking-[0.2em] rounded-xl transition-all cursor-pointer"
                    >
                        Close Settings
                    </button>
                </div>
            </div>
        </div>
    );
};

export default StationSettingsModal;
