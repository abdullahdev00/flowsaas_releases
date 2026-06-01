import { type FC, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, Eye, EyeOff } from 'lucide-react';

interface PrintSummaryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onPrint: (config: PrintConfig) => void;
    initialConfig?: PrintConfig;
}

export interface PrintConfig {
    showBranding: boolean;
    showFinancialStats: boolean;
    showPaymentsBreakdown: boolean;
    showOrderTypeBreakdown: boolean;
    showCategoryRevenue: boolean;
    showTopItems: boolean;
}

const PrintSummaryModal: FC<PrintSummaryModalProps> = ({
    isOpen,
    onClose,
    onPrint,
    initialConfig
}) => {
    const [mounted, setMounted] = useState(false);
    const [config, setConfig] = useState<PrintConfig>({
        showBranding: true,
        showFinancialStats: true,
        showPaymentsBreakdown: true,
        showOrderTypeBreakdown: true,
        showCategoryRevenue: true,
        showTopItems: true,
    });

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
            if (initialConfig) {
                setConfig(initialConfig);
            }
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen, initialConfig]);

    if (!mounted || !isOpen) return null;

    const toggleOption = (key: keyof PrintConfig) => {
        setConfig(prev => ({
            ...prev,
            [key]: !prev[key]
        }));
    };

    const optionsList: { key: keyof PrintConfig; label: string; desc: string }[] = [
        {
            key: 'showBranding',
            label: 'Restaurant Branding',
            desc: 'Include restaurant name, address, and header info'
        },
        {
            key: 'showFinancialStats',
            label: 'Financial Stats',
            desc: 'Include revenue, profits, discounts, and paid/unpaid amounts'
        },
        {
            key: 'showPaymentsBreakdown',
            label: 'Payments Breakdown',
            desc: 'Include breakdown of cash, online card, and ledger transactions'
        },
        {
            key: 'showOrderTypeBreakdown',
            label: 'Order Type Breakdown',
            desc: 'Include summary of Dine-in, Takeaway, Kiosk, and Delivery'
        },
        {
            key: 'showCategoryRevenue',
            label: 'Category Revenue',
            desc: 'Include breakdown of sales revenue per category'
        },
        {
            key: 'showTopItems',
            label: 'Top Items Sold',
            desc: 'Include listing of the top 10 best-selling items'
        }
    ];

    return createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-surface border border-border-subtle w-full max-w-lg rounded-[2rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300 max-h-[90vh]">
                
                {/* Header */}
                <div className="p-6 border-b border-border-subtle bg-primary/5 shrink-0 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                            <Printer className="size-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-text-main uppercase tracking-tight">Print Layout</h2>
                            <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest mt-0.5">
                                Customize Daily Sales Summary Report
                            </p>
                        </div>
                    </div>
                    <button 
                        onClick={onClose}
                        className="text-text-muted hover:text-text-main transition-colors p-2 hover:bg-surface-lighter rounded-xl cursor-pointer"
                        title="Close Customizer"
                    >
                        <X className="size-5" />
                    </button>
                </div>

                {/* Option Toggles */}
                <div className="overflow-y-auto p-6 space-y-3 flex-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-text-muted mb-2 px-1">
                        Select sections to include in receipt
                    </p>
                    
                    <div className="space-y-2">
                        {optionsList.map(opt => {
                            const isActive = config[opt.key];
                            return (
                                <div 
                                    key={opt.key}
                                    onClick={() => toggleOption(opt.key)}
                                    className={`flex items-center justify-between p-4 rounded-2xl border transition-all duration-200 cursor-pointer select-none ${
                                        isActive 
                                            ? 'bg-primary/5 border-primary/30 text-text-main hover:bg-primary/10' 
                                            : 'bg-surface-lighter/30 border-border-subtle/50 text-text-muted hover:bg-surface-lighter/50'
                                    }`}
                                >
                                    <div className="flex-1 pr-4">
                                        <h4 className={`text-xs font-black uppercase tracking-wide transition-colors ${
                                            isActive ? 'text-primary' : 'text-text-muted'
                                        }`}>
                                            {opt.label}
                                        </h4>
                                        <p className="text-[9px] font-medium text-text-muted/80 mt-1 uppercase tracking-wider leading-relaxed">
                                            {opt.desc}
                                        </p>
                                    </div>
                                    <div className={`size-8 rounded-xl flex items-center justify-center transition-all ${
                                        isActive 
                                            ? 'bg-primary text-black' 
                                            : 'bg-surface border border-border-subtle text-text-muted/40'
                                    }`}>
                                        {isActive ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Footer Buttons */}
                <div className="p-6 bg-surface-light border-t border-border-subtle flex gap-4 shrink-0">
                    <button
                        onClick={onClose}
                        className="flex-1 px-4 py-3 rounded-2xl bg-surface-lighter border border-border-subtle text-text-main font-black uppercase text-[10px] tracking-widest hover:bg-surface hover:text-white transition-all cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => onPrint(config)}
                        className="flex-[2] px-4 py-3 rounded-2xl bg-primary text-black font-black uppercase text-[10px] tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/20 flex items-center justify-center gap-2 cursor-pointer"
                    >
                        <Printer className="size-4" />
                        Print Document
                    </button>
                </div>

            </div>
        </div>,
        document.body
    );
};

export default PrintSummaryModal;
