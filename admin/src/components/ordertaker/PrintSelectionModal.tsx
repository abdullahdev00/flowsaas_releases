import React from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, FileText, Receipt, Layers, Ban, ChevronRight } from 'lucide-react';
import { useConfig } from '../../context/ConfigContext';
import { usePlan } from '../../context/PlanContext';

interface PrintSelectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (choice: 'customer' | 'kot' | 'all' | 'none') => void;
}

export const PrintSelectionModal: React.FC<PrintSelectionModalProps> = ({ isOpen, onClose, onSelect }) => {
    const { branding } = useConfig();
    const { plan } = usePlan();
    const isRestaurant = !plan?.businessType || plan?.businessType.toLowerCase() === 'restaurant';

    if (!isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-md animate-in fade-in duration-300" onClick={onClose} />

            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-[0_24px_50px_-12px_rgba(0,0,0,0.8)] animate-in zoom-in-95 duration-300 flex flex-col">
                
                {/* Visual Top Glow Accent */}
                <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

                {/* Header */}
                <div className="p-8 border-b border-border-subtle flex justify-between items-center bg-surface-light/20">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-[0_0_20px_rgba(var(--primary-rgb),0.15)]">
                            <Printer size={24} className="animate-pulse" />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-text-main uppercase tracking-tight leading-none">Print Dispatcher</h2>
                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest mt-1.5 opacity-55">Select Destination Protocol</p>
                        </div>
                    </div>
                    <button 
                        onClick={onClose} 
                        className="size-10 rounded-xl hover:bg-surface-light flex items-center justify-center text-text-muted hover:text-text-main transition-all cursor-pointer border border-transparent hover:border-border-subtle active:scale-95"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="p-8 space-y-4">
                    {/* Option 1: Print Both (Primary Action - Restaurant Only) */}
                    {isRestaurant && (
                        <button 
                            onClick={() => onSelect('all')}
                            className="w-full flex items-center justify-between p-5 rounded-[2rem] bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-primary/30 hover:border-primary/60 text-text-main transition-all duration-300 shadow-[0_8px_32px_rgba(212,175,55,0.05)] hover:shadow-[0_8px_32px_rgba(212,175,55,0.12)] hover:scale-[1.02] active:scale-[0.98] group cursor-pointer"
                        >
                            <div className="flex items-center gap-4 text-left">
                                <div className="size-11 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary group-hover:scale-110 transition-transform duration-300">
                                    <Layers size={20} />
                                </div>
                                <div>
                                    <span className="text-[13px] font-black uppercase tracking-wider block text-primary">Print Both Slips</span>
                                    <span className="text-[8px] text-text-muted uppercase font-bold tracking-widest mt-0.5 block">Receipt & Kitchen Ticket (KOT)</span>
                                </div>
                            </div>
                            <ChevronRight size={18} className="text-primary/70 group-hover:text-primary group-hover:translate-x-1 transition-all duration-300" />
                        </button>
                    )}

                    {/* Option 2 & 3: Receipt or KOT Only */}
                    <div className={isRestaurant ? "grid grid-cols-2 gap-4" : "grid grid-cols-1 gap-4"}>
                        <button 
                            onClick={() => onSelect('customer')}
                            className={`flex ${isRestaurant ? 'flex-col items-center justify-center p-6' : 'items-center justify-between p-5'} rounded-[2rem] bg-surface-light/30 hover:bg-surface-light/80 border border-border-subtle hover:border-emerald-500/40 text-text-main transition-all duration-300 hover:scale-[1.03] active:scale-[0.98] group cursor-pointer`}
                        >
                            {isRestaurant ? (
                                <>
                                    <div className="size-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300 shadow-lg shadow-emerald-500/5">
                                        <Receipt size={22} />
                                    </div>
                                    <span className="text-[11px] font-black uppercase tracking-wider text-center group-hover:text-emerald-400 transition-colors">Receipt Only</span>
                                    <span className="text-[7.5px] text-text-muted uppercase font-bold tracking-widest mt-1 text-center">Customer Bistro Slip</span>
                                </>
                            ) : (
                                <>
                                    <div className="flex items-center gap-4 text-left">
                                        <div className="size-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 group-hover:scale-110 transition-transform duration-300">
                                            <Receipt size={20} />
                                        </div>
                                        <div>
                                            <span className="text-[13px] font-black uppercase tracking-wider block text-emerald-400">Print Receipt</span>
                                            <span className="text-[8px] text-text-muted uppercase font-bold tracking-widest mt-0.5 block">Customer Receipt Slip</span>
                                        </div>
                                    </div>
                                    <ChevronRight size={18} className="text-emerald-500/70 group-hover:text-emerald-400 group-hover:translate-x-1 transition-all duration-300" />
                                </>
                            )}
                        </button>

                        {isRestaurant && (
                            <button 
                                onClick={() => onSelect('kot')}
                                className="flex flex-col items-center justify-center p-6 rounded-[2rem] bg-surface-light/30 hover:bg-surface-light/80 border border-border-subtle hover:border-orange-500/40 text-text-main transition-all duration-300 hover:scale-[1.03] active:scale-[0.98] group cursor-pointer"
                            >
                                <div className="size-12 rounded-2xl bg-orange-500/10 border border-orange-500/20 text-orange-500 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300 shadow-lg shadow-orange-500/5">
                                    <FileText size={22} />
                                </div>
                                <span className="text-[11px] font-black uppercase tracking-wider text-center group-hover:text-orange-400 transition-colors">K.O.T Only</span>
                                <span className="text-[7.5px] text-text-muted uppercase font-bold tracking-widest mt-1 text-center">Kitchen Order Ticket</span>
                            </button>
                        )}
                    </div>

                    {/* Option 4: Do Not Print */}
                    <button 
                        onClick={() => onSelect('none')}
                        className="w-full flex items-center justify-between p-4 rounded-[1.75rem] bg-danger/5 hover:bg-danger/10 border border-danger/15 hover:border-danger/30 text-text-main transition-all duration-300 hover:scale-[1.01] active:scale-[0.98] group cursor-pointer"
                    >
                        <div className="flex items-center gap-3 text-left">
                            <div className="size-9 rounded-xl bg-danger/10 border border-danger/20 text-danger flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                                <Ban size={16} />
                            </div>
                            <div>
                                <span className="text-[11px] font-black uppercase tracking-wider block text-danger/80 group-hover:text-danger transition-colors">Do Not Print</span>
                                <span className="text-[8px] text-text-muted uppercase font-bold tracking-widest mt-0.5 block">Place order directly without physical printing</span>
                            </div>
                        </div>
                    </button>
                </div>

                {/* Footer */}
                <div className="p-6 bg-dark/40 border-t border-border-subtle text-center">
                    <p className="text-[8px] text-text-muted font-black uppercase tracking-widest opacity-30 italic">{branding.restaurantName} POS Routing Engine</p>
                </div>
            </div>
        </div>,
        document.body
    );
};
