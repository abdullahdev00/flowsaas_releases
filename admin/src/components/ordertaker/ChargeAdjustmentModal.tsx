import { useState, useEffect, type FC } from 'react';
import { X, Percent, Package, Truck, RotateCcw, Tag, Coins, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface ChargeAdjustmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentAdjustments: {
        tax: number | null,
        deliveryFee: number | null,
        packagingCharges: number | null,
        discountAmount: number | null,
        discountType: 'percentage' | 'fixed'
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
        packagingCharges: number | null,
        discountAmount: number | null,
        discountType: 'percentage' | 'fixed'
    }) => void;
    isPersistent: boolean;
    setIsPersistent: (val: boolean) => void;
    orderType: string;
    canAddDiscount?: boolean;
}

export const ChargeAdjustmentModal: FC<ChargeAdjustmentModalProps> = ({
    isOpen,
    onClose,
    currentAdjustments,
    calculatedValues,
    onSave,
    isPersistent,
    setIsPersistent,
    orderType,
    canAddDiscount: propCanAddDiscount = false
}) => {
    const { role, canAddDiscount: authCanAddDiscount } = useAuth();
    const canAddDiscount = authCanAddDiscount || role === 'superadmin' || propCanAddDiscount;
    const [activeTab, setActiveTab] = useState<'charges' | 'discount'>('charges');
    const [tax, setTax] = useState<string>('');
    const [delivery, setDelivery] = useState<string>('');
    const [packaging, setPackaging] = useState<string>('');

    const [discountAmount, setDiscountAmount] = useState<string>('');
    const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('fixed');

    useEffect(() => {
        if (isOpen) {
            setTax(currentAdjustments.tax?.toString() || '');
            setDelivery(currentAdjustments.deliveryFee?.toString() || '');
            setPackaging(currentAdjustments.packagingCharges?.toString() || '');
            setDiscountAmount(currentAdjustments.discountAmount?.toString() || '');
            setDiscountType(currentAdjustments.discountType || 'fixed');

            // If permission is lacking, ensure we aren't on the discount tab
            if (!canAddDiscount && activeTab === 'discount') {
                setActiveTab('charges');
            }
        }
    }, [isOpen, currentAdjustments, canAddDiscount]);

    // Ensure tab reset on close and immediate reaction to permission loss
    useEffect(() => {
        if (!isOpen) {
            setActiveTab('charges');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleReset = () => {
        if (activeTab === 'charges') {
            setTax('');
            setDelivery('');
            setPackaging('');
        } else {
            setDiscountAmount('');
            setDiscountType('fixed');
        }
    };

    const handleApply = () => {
        onSave({
            tax: tax === '' ? null : parseFloat(tax),
            deliveryFee: delivery === '' ? null : parseFloat(delivery),
            packagingCharges: packaging === '' ? null : parseFloat(packaging),
            discountAmount: discountAmount === '' ? null : parseFloat(discountAmount),
            discountType
        });
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-xl animate-in fade-in duration-300 cursor-pointer" onClick={onClose} />

            <div className="w-full max-w-md bg-surface border border-border-subtle rounded-[2.5rem] overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-300">
                <div className="p-6 border-b border-border-subtle flex items-center justify-between">
                    <div>
                        <h3 className="text-xl font-black text-text-main uppercase tracking-tight">Adjust Order</h3>
                        <p className="text-xs text-text-muted font-bold uppercase tracking-widest mt-1">Manual Overrides & Discounts</p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center transition-all cursor-pointer">
                        <X size={20} className="text-text-muted" />
                    </button>
                </div>

                {/* Main Tabs */}
                <div className="px-8 pt-6">
                    <div className="p-1.5 bg-dark/40 rounded-2xl flex gap-1 border border-border-subtle shadow-inner">
                        <button
                            onClick={() => setActiveTab('charges')}
                            className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-2 ${activeTab === 'charges'
                                ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                : 'text-text-muted hover:text-text-main'
                                }`}
                        >
                            <Coins size={14} />
                            Charges
                        </button>
                        <button
                            onClick={() => setActiveTab('discount')}
                            className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-2 ${activeTab === 'discount'
                                ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                : 'text-text-muted hover:text-text-main'
                                } ${!canAddDiscount ? 'opacity-30 grayscale cursor-not-allowed' : ''}`}
                            disabled={!canAddDiscount}
                        >
                            <Tag size={14} />
                            Discount
                        </button>
                    </div>
                </div>

                <div className="p-8 pb-10 min-h-[320px]">
                    {activeTab === 'charges' ? (
                        <div className="space-y-5 animate-in slide-in-from-left-4 duration-300">
                            {/* Persistent Toggle for Charges */}
                            <div className="flex items-center justify-between p-4 bg-dark/20 rounded-2xl border border-border-subtle mb-2">
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-xl ${isPersistent ? 'bg-primary/20 text-primary' : 'bg-surface-light text-text-muted'}`}>
                                        <Save size={16} />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-text-main uppercase tracking-widest">Persistent Mode</p>
                                        <p className="text-[8px] text-text-muted font-bold uppercase mt-0.5">Keep these values for next orders</p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setIsPersistent(!isPersistent)}
                                    className={`relative w-11 h-6 rounded-full transition-all duration-300 cursor-pointer ${isPersistent ? 'bg-primary' : 'bg-surface-lighter border border-border-subtle'}`}
                                >
                                    <div className={`absolute top-1 size-4 rounded-full transition-all duration-300 ${isPersistent ? 'right-1 bg-black' : 'left-1 bg-text-muted/40'}`} />
                                </button>
                            </div>

                            {/* Tax Adjustment */}
                            <div className="space-y-2">
                                <label className="flex items-center gap-2 text-[10px] font-black text-text-muted uppercase tracking-[0.2em] ml-1">
                                    <Percent size={12} />
                                    Tax Amount (Auto: {calculatedValues.tax.toFixed(0)})
                                </label>
                                <input
                                    type="number"
                                    value={tax}
                                    onChange={(e) => setTax(e.target.value)}
                                    placeholder="Enter manual tax..."
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main font-bold outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all text-sm"
                                />
                            </div>

                            {/* Delivery Fee Adjustment */}
                            {orderType === 'delivery' && (
                                <div className="space-y-2">
                                    <label className="flex items-center gap-2 text-[10px] font-black text-text-muted uppercase tracking-[0.2em] ml-1">
                                        <Truck size={12} />
                                        Delivery Fee (Auto: {calculatedValues.deliveryFee.toFixed(0)})
                                    </label>
                                    <input
                                        type="number"
                                        value={delivery}
                                        onChange={(e) => setDelivery(e.target.value)}
                                        placeholder="Enter manual fee..."
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main font-bold outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all text-sm"
                                    />
                                </div>
                            )}

                            {/* Packaging Adjustment */}
                            <div className="space-y-2">
                                <label className="flex items-center gap-2 text-[10px] font-black text-text-muted uppercase tracking-[0.2em] ml-1">
                                    <Package size={12} />
                                    Packaging (Auto: {calculatedValues.packagingCharges.toFixed(0)})
                                </label>
                                <input
                                    type="number"
                                    value={packaging}
                                    onChange={(e) => setPackaging(e.target.value)}
                                    placeholder="Enter manual charges..."
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main font-bold outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all text-sm"
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-8 animate-in slide-in-from-right-4 duration-300">
                            {/* Discount Type Selector */}
                            <div className="space-y-3">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] ml-1">Discount Type</label>
                                <div className="flex bg-dark/20 p-1 rounded-2xl border border-border-subtle gap-1">
                                    <button
                                        onClick={() => setDiscountType('fixed')}
                                        className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${discountType === 'fixed' ? 'bg-surface-light text-primary border border-primary/20 shadow-lg' : 'text-text-muted hover:text-text-main'}`}
                                    >
                                        Fixed Amount
                                    </button>
                                    <button
                                        onClick={() => setDiscountType('percentage')}
                                        className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${discountType === 'percentage' ? 'bg-surface-light text-primary border border-primary/20 shadow-lg' : 'text-text-muted hover:text-text-main'}`}
                                    >
                                        Percentage
                                    </button>
                                </div>
                            </div>

                            {/* Discount Value Input */}
                            <div className="space-y-3">
                                <label className="flex items-center gap-2 text-[10px] font-black text-text-muted uppercase tracking-[0.2em] ml-1">
                                    <Tag size={14} className="text-primary" />
                                    Discount {discountType === 'percentage' ? 'Percentage' : 'Amount'}
                                </label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        value={discountAmount}
                                        onChange={(e) => setDiscountAmount(e.target.value)}
                                        placeholder={discountType === 'percentage' ? "e.g. 10" : "e.g. 100"}
                                        className="w-full bg-surface-light border border-border-subtle rounded-3xl px-6 py-6 text-2xl text-text-main font-black outline-none focus:border-primary focus:ring-4 focus:ring-primary/5 transition-all placeholder:text-text-muted/20"
                                    />
                                    <div className="absolute right-6 top-1/2 -translate-y-1/2 text-2xl font-black text-primary/40 pointer-events-none">
                                        {discountType === 'percentage' ? '%' : '-'}
                                    </div>
                                </div>
                                <p className="text-[9px] text-text-muted font-bold uppercase px-2">
                                    {discountType === 'percentage'
                                        ? `Will subtract ${(parseFloat(discountAmount || '0') * calculatedValues.subtotal / 100).toFixed(0)} from total`
                                        : "Will subtract fixed amount from grand total"
                                    }
                                </p>
                            </div>
                            {!canAddDiscount && (
                                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl">
                                    <p className="text-[9px] text-red-500 font-black uppercase tracking-widest text-center">
                                        Access Denied: You do not have permission to add manual discounts.
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="p-6 bg-dark/40 border-t border-border-subtle flex gap-4">
                    <button
                        onClick={handleReset}
                        className="flex-1 py-4 border border-border-subtle text-text-muted font-black uppercase text-xs tracking-[0.2em] rounded-2xl hover:bg-surface-light transition-all flex items-center justify-center gap-2 cursor-pointer group"
                    >
                        <RotateCcw size={14} className="group-hover:rotate-[-45deg] transition-transform" />
                        Reset
                    </button>
                    <button
                        onClick={handleApply}
                        className="flex-[2] py-4 bg-primary text-black font-black uppercase text-xs tracking-[0.2em] rounded-2xl hover:bg-primary-dark transition-all shadow-xl shadow-primary/20 cursor-pointer active:scale-95"
                    >
                        Apply Adjustments
                    </button>
                </div>
            </div>
        </div>
    );
};

