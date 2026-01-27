import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Keyboard, ChevronDown, ChevronUp } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { GLOBAL_SHORTCUTS } from '../../config/shortcuts';
import { useConfig } from '../../context/ConfigContext';

interface ShortcutsHelpModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export const ShortcutsHelpModal: React.FC<ShortcutsHelpModalProps> = ({ isOpen, onClose }) => {
    const location = useLocation();
    const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
    const { branding } = useConfig();

    // Determine current page context
    const getCurrentPage = () => {
        const path = location.pathname;
        if (path.includes('order-taker') || path.includes('pos')) return 'Order Taker';
        if (path.includes('orders')) return 'Orders';
        if (path.includes('dispatch')) return 'Dispatch';
        return 'System';
    };

    useEffect(() => {
        if (isOpen) {
            const currentPage = getCurrentPage();
            setExpandedSections({ [currentPage]: true });
        }
    }, [isOpen, location.pathname]);

    if (!isOpen) return null;

    const toggleSection = (section: string) => {
        setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
    };

    const currentPage = getCurrentPage();
    // Sort sections so current page is always first
    const sections = Object.keys(GLOBAL_SHORTCUTS).sort((a, b) => {
        if (a === currentPage) return -1;
        if (b === currentPage) return 1;
        return 0;
    });

    return createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-md animate-in fade-in duration-300" onClick={onClose} />

            <div className="relative bg-surface border border-border-subtle w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col max-h-[85vh]">
                {/* Header */}
                <div className="p-8 border-b border-border-subtle flex justify-between items-center bg-surface-lighter/50">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <Keyboard size={24} />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tight leading-none">Shortcut Guide</h2>
                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest mt-1 opacity-50">Operational Protocol Dictionary</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-xl hover:bg-surface-light flex items-center justify-center text-text-muted hover:text-text-main transition-all cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-8 space-y-4 no-scrollbar">
                    {sections.map((section) => {
                        const shortcuts = GLOBAL_SHORTCUTS[section];
                        const isExpanded = expandedSections[section];
                        const isCurrent = section === currentPage;

                        return (
                            <div key={section} className={`rounded-3xl border transition-all duration-300 ${isExpanded ? 'bg-dark/40 border-white/10' : 'bg-surface-light/50 border-transparent hover:border-white/5'}`}>
                                <button
                                    onClick={() => toggleSection(section)}
                                    className="w-full px-6 py-4 flex items-center justify-between group cursor-pointer"
                                >
                                    <h3 className={`text-[10px] font-black uppercase tracking-[0.2em] flex items-center gap-3 transition-colors ${isCurrent ? 'text-primary' : 'text-text-muted group-hover:text-text-main'}`}>
                                        <span className={`size-1.5 rounded-full ${isCurrent ? 'bg-primary animate-pulse' : 'bg-text-muted/30'}`} />
                                        {section} {isCurrent && <span className="text-[8px] font-bold opacity-30 italic">(Active Page)</span>}
                                    </h3>
                                    {isExpanded ? <ChevronUp size={16} className="text-text-muted" /> : <ChevronDown size={16} className="text-text-muted" />}
                                </button>

                                {isExpanded && (
                                    <div className="px-6 pb-6 pt-2 space-y-2.5 animate-in slide-in-from-top-2 duration-300">
                                        {shortcuts.map((s, idx) => (
                                            <div key={idx} className="flex items-center justify-between p-3 rounded-2xl bg-surface/50 border border-white/5 group/row hover:border-white/10 transition-all">
                                                <span className="text-[10px] font-bold text-text-muted group-hover/row:text-text-main transition-colors">{s.description}</span>
                                                <div className="flex items-center gap-1">
                                                    {s.ctrl && <kbd className="px-1.5 py-0.5 bg-surface-light border border-border-subtle rounded-md text-[8px] font-black text-text-main shadow-inner">CTRL</kbd>}
                                                    {s.alt && <kbd className="px-1.5 py-0.5 bg-surface-light border border-border-subtle rounded-md text-[8px] font-black text-text-main shadow-inner">ALT</kbd>}
                                                    {s.shift && <kbd className="px-1.5 py-0.5 bg-surface-light border border-border-subtle rounded-md text-[8px] font-black text-text-main shadow-inner">SHIFT</kbd>}
                                                    <kbd className={`px-2 py-0.5 rounded-md text-[8px] font-black shadow-lg ${isCurrent ? 'bg-primary text-black shadow-primary/20' : 'bg-surface-light text-text-main border border-border-subtle'}`}>
                                                        {s.key.toUpperCase() === '/' ? 'FORWARD SLASH' :
                                                            s.key.toUpperCase() === 'ARROWUP' ? '↑' :
                                                                s.key.toUpperCase() === 'ARROWDOWN' ? '↓' :
                                                                    s.key.toUpperCase()}
                                                    </kbd>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                {/* Footer */}
                <div className="p-6 bg-dark/40 border-t border-border-subtle text-center">
                    <p className="text-[8px] text-text-muted font-black uppercase tracking-widest opacity-30 italic">{branding.restaurantName} POS Operations — Efficiency First</p>
                </div>
            </div>
        </div>,
        document.body
    );
};
