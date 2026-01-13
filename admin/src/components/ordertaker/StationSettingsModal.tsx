import type { FC } from 'react';
import { X, LayoutGrid, Monitor, CheckCircle2, Circle } from 'lucide-react';

interface StationSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    config: {
        requireTableForDineIn: boolean;
    };
    onSave: (config: any) => void;
}

const StationSettingsModal: FC<StationSettingsModalProps> = ({ isOpen, onClose, config, onSave }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
            <div
                className="bg-[#1a1a1a] border border-white/10 w-full max-w-md rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-white/5 flex justify-between items-center bg-surface">
                    <h2 className="text-xl font-black text-white uppercase tracking-tighter flex items-center gap-2">
                        <Monitor className="text-primary w-6 h-6" />
                        Station Config
                    </h2>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-white/5 flex items-center justify-center text-gray-500 transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-[0.2em] mb-4">Local Interface Settings</p>

                    <button
                        onClick={() => onSave({ ...config, requireTableForDineIn: !config.requireTableForDineIn })}
                        className="w-full flex items-center gap-4 p-4 rounded-2xl bg-white/5 border border-white/5 hover:border-primary/30 transition-all group cursor-pointer"
                    >
                        <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${config.requireTableForDineIn ? 'bg-primary text-black' : 'bg-white/5 text-gray-500'}`}>
                            <LayoutGrid size={24} />
                        </div>
                        <div className="flex-1 text-left">
                            <h4 className="text-white font-bold text-sm uppercase">Table Selection</h4>
                            <p className="text-[10px] text-gray-500 uppercase tracking-wider">Required for Dine-in orders</p>
                        </div>
                        {config.requireTableForDineIn ? <CheckCircle2 className="text-primary" /> : <Circle className="text-gray-700" />}
                    </button>
                </div>

                <div className="p-6 bg-black/20 border-t border-white/5">
                    <button
                        onClick={onClose}
                        className="w-full py-4 bg-white/5 hover:bg-white/10 text-white font-black uppercase text-xs tracking-[0.2em] rounded-xl transition-all cursor-pointer"
                    >
                        Close Settings
                    </button>
                </div>
            </div>
        </div>
    );
};

export default StationSettingsModal;
