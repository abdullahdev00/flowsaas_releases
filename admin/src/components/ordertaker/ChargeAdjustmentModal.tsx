import { useState, useEffect, type FC } from 'react';
import { X, Percent, Package, Truck, RotateCcw } from 'lucide-react';

interface ChargeAdjustmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentAdjustments: {
        tax: number | null,
        deliveryFee: number | null,
        packagingCharges: number | null
    };
    calculatedValues: {
        subtotal: number;
        tax: number;
        deliveryFee: number;
        packagingCharges: number;
        taxPercentage: number;
    };
    onSave: (adjustments: {
        tax: number | null,
        deliveryFee: number | null,
        packagingCharges: number | null
    }) => void;
    isPersistent: boolean;
    setIsPersistent: (val: boolean) => void;
    orderType: string;
}

export const ChargeAdjustmentModal: FC<ChargeAdjustmentModalProps> = ({
    isOpen,
    onClose,
    currentAdjustments,
    calculatedValues,
    onSave,
    isPersistent,
    setIsPersistent,
    orderType
}) => {
    const [tax, setTax] = useState<string>('');
    const [delivery, setDelivery] = useState<string>('');
    const [packaging, setPackaging] = useState<string>('');

    useEffect(() => {
        if (isOpen) {
            setTax(currentAdjustments.tax?.toString() || '');
            setDelivery(currentAdjustments.deliveryFee?.toString() || '');
            setPackaging(currentAdjustments.packagingCharges?.toString() || '');
        }
    }, [isOpen, currentAdjustments]);

    if (!isOpen) return null;

    const handleReset = () => {
        setTax('');
        setDelivery('');
        setPackaging('');
    };

    const handleApply = () => {
        onSave({
            tax: tax === '' ? null : parseFloat(tax),
            deliveryFee: delivery === '' ? null : parseFloat(delivery),
            packagingCharges: packaging === '' ? null : parseFloat(packaging)
        });
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-xl animate-in fade-in duration-300 cursor-pointer" onClick={onClose} />

            <div className="w-full max-w-md bg-surface border border-border-subtle rounded-[2.5rem] overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-300">
                <div className="p-6 border-b border-border-subtle flex items-center justify-between">
                    <div>
                        <h3 className="text-xl font-black text-text-main uppercase tracking-tight">Adjust Charges</h3>
                        <p className="text-xs text-text-muted font-bold uppercase tracking-widest mt-1">Manual Overrides</p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center transition-all cursor-pointer">
                        <X size={20} className="text-text-muted" />
                    </button>
                </div>

                <div className="px-8 pt-6">
                    <div className="p-1.5 bg-dark/20 rounded-2xl flex gap-1">
                        <button
                            onClick={() => setIsPersistent(false)}
                            className={`flex-1 py-3 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-2 ${!isPersistent
                                    ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                    : 'text-text-muted hover:text-text-main'
                                }`}
                        >
                            <RotateCcw size={12} className={!isPersistent ? 'animate-spin-slow' : ''} />
                            One-Time
                        </button>
                        <button
                            onClick={() => setIsPersistent(true)}
                            className={`flex-1 py-3 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-2 ${isPersistent
                                    ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                    : 'text-text-muted hover:text-text-main'
                                }`}
                        >
                            <Truck size={12} />
                            Persistent
                        </button>
                    </div>
                </div>

                <div className="p-8 space-y-6">
                    {/* Tax Adjustment */}
                    <div className="space-y-2">
                        <label className="flex items-center gap-2 text-[10px] font-black text-text-muted uppercase tracking-[0.2em] ml-1">
                            <Percent size={12} />
                            Tax Amount (Auto: {calculatedValues.tax.toFixed(0)})
                        </label>
                        <div className="relative group">
                            <input
                                type="number"
                                value={tax}
                                onChange={(e) => setTax(e.target.value)}
                                placeholder="Auto calculated..."
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main font-bold outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all"
                            />
                        </div>
                    </div>

                    {/* Delivery Fee Adjustment */}
                    {orderType === 'delivery' && (
                        <div className="space-y-2">
                            <label className="flex items-center gap-2 text-[10px] font-black text-text-muted uppercase tracking-[0.2em] ml-1">
                                <Truck size={12} />
                                Delivery Fee (Auto: {calculatedValues.deliveryFee.toFixed(0)})
                            </label>
                            <div className="relative group">
                                <input
                                    type="number"
                                    value={delivery}
                                    onChange={(e) => setDelivery(e.target.value)}
                                    placeholder="Auto calculated..."
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main font-bold outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all"
                                />
                            </div>
                        </div>
                    )}

                    {/* Packaging Adjustment */}
                    <div className="space-y-2">
                        <label className="flex items-center gap-2 text-[10px] font-black text-text-muted uppercase tracking-[0.2em] ml-1">
                            <Package size={12} />
                            Packaging (Auto: {calculatedValues.packagingCharges.toFixed(0)})
                        </label>
                        <div className="relative group">
                            <input
                                type="number"
                                value={packaging}
                                onChange={(e) => setPackaging(e.target.value)}
                                placeholder="Auto calculated..."
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main font-bold outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all"
                            />
                        </div>
                    </div>
                </div>

                <div className="p-6 bg-dark/40 border-t border-border-subtle flex gap-3">
                    <button
                        onClick={handleReset}
                        className="flex-1 py-4 border border-border-subtle text-text-muted font-black uppercase text-xs tracking-[0.2em] rounded-2xl hover:bg-surface-light transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                        <RotateCcw size={14} />
                        Reset
                    </button>
                    <button
                        onClick={handleApply}
                        className="flex-[2] py-4 bg-primary text-black font-black uppercase text-xs tracking-[0.2em] rounded-2xl hover:bg-primary-dark transition-all shadow-xl shadow-primary/20 cursor-pointer"
                    >
                        Apply
                    </button>
                </div>
            </div>
        </div>
    );
};
