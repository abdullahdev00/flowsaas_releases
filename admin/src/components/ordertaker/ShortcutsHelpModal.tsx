import React from 'react';
import { createPortal } from 'react-dom';
import { X, Keyboard } from 'lucide-react';
import { POS_SHORTCUTS } from '../../config/shortcuts';

interface ShortcutsHelpModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export const ShortcutsHelpModal: React.FC<ShortcutsHelpModalProps> = ({ isOpen, onClose }) => {
    if (!isOpen) return null;

    // Group shortcuts by category
    const grouped = POS_SHORTCUTS.reduce((acc, s) => {
        if (!acc[s.category]) acc[s.category] = [];
        acc[s.category].push(s);
        return acc;
    }, {} as Record<string, typeof POS_SHORTCUTS>);

    return createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-md animate-in fade-in duration-300" onClick={onClose} />

            <div className="relative bg-surface border border-border-subtle w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col max-h-[80vh]">
                {/* Header */}
                <div className="p-8 border-b border-border-subtle flex justify-between items-center bg-surface-lighter/50">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <Keyboard size={24} />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tight leading-none">Shortcut Guide</h2>
                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest mt-1 opacity-50">Keyboard Operational Protocols</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-xl hover:bg-surface-light flex items-center justify-center text-text-muted hover:text-text-main transition-all cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-8 space-y-8 no-scrollbar">
                    {Object.entries(grouped).map(([category, shortcuts]) => (
                        <div key={category} className="space-y-4">
                            <h3 className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-3">
                                <span className="size-1.5 bg-primary rounded-full" />
                                {category}
                            </h3>
                            <div className="grid gap-3">
                                {shortcuts.map((s, idx) => (
                                    <div key={idx} className="flex items-center justify-between p-4 rounded-2xl bg-dark/40 border border-white/5 hover:border-white/10 transition-all group">
                                        <span className="text-[11px] font-bold text-text-muted group-hover:text-text-main transition-colors">{s.description}</span>
                                        <div className="flex items-center gap-1">
                                            {s.ctrl && <kbd className="px-2 py-1 bg-surface-light border border-border-subtle rounded-md text-[9px] font-black text-text-main shadow-inner">CTRL</kbd>}
                                            {s.alt && <kbd className="px-2 py-1 bg-surface-light border border-border-subtle rounded-md text-[9px] font-black text-text-main shadow-inner">ALT</kbd>}
                                            {s.shift && <kbd className="px-2 py-1 bg-surface-light border border-border-subtle rounded-md text-[9px] font-black text-text-main shadow-inner">SHIFT</kbd>}
                                            <kbd className="px-2.5 py-1 bg-primary text-black rounded-md text-[9px] font-black shadow-lg shadow-primary/20">{s.key.toUpperCase() === '/' ? 'FORWARD SLASH' : s.key.toUpperCase()}</kbd>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Footer */}
                <div className="p-6 bg-dark/40 border-t border-border-subtle text-center">
                    <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest opacity-30 italic">Developed for Advanced Restaurant Operations</p>
                </div>
            </div>
        </div>,
        document.body
    );
};
