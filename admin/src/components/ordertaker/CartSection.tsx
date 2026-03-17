import { useState, memo, type FC } from 'react';
import {
    Edit,
    Trash2,
    Settings,
    Utensils,
    ShoppingBag,
    Bike,
    ScrollText,
    BookOpen,
    CreditCard,
    DollarSign,
    ChevronDown,
    Check,
    Tag,
    Building2,
    X
} from 'lucide-react';
import type { CartItem, OrderType, Customer, Variant, Flavor } from './types';
import type { FinanceAccount } from '../../types/finance';
import PartialPaymentModal from './PartialPaymentModal';

interface CartSectionProps {
    cart: CartItem[];
    onClearCart: () => void;
    updateQuantity: (cartItemKey: string, delta: number) => void;
    addToCart: (item: any, variant?: Variant, flavor?: Flavor) => void;
    orderType: OrderType;
    tableNumber: string;
    subtotal: number;
    tax: number;
    taxPercentage: number;
    deliveryFee: number;
    packagingCharges: number;
    total: number;
    handlePlaceOrder: (confirmedStaff?: any, skipShopCheck?: boolean) => Promise<void>;
    isPlacing: boolean;
    orderSuccess: boolean;
    isPaid: boolean;
    setIsPaid: (val: boolean) => void;
    paymentMethod: 'cash' | 'card' | 'ledger';
    setPaymentMethod: (method: 'cash' | 'card' | 'ledger') => void;
    selectedCustomer: Customer | null;
    isEditing?: boolean;
    onOpenPrintSettings: () => void;
    stationConfig?: any;
    assignToMe: boolean;
    setAssignToMe: (val: boolean) => void;
    pendingStaffAssignment?: any | null;
    onChangeStaff?: () => void;
    onOpenAdjustments: () => void;
    isManualTax?: boolean;
    isManualDelivery?: boolean;
    isManualPackaging?: boolean;
    discount: number;
    discountAmount: number | null;
    discountType: 'percentage' | 'fixed';
    isPartial: boolean;
    setIsPartial: (val: boolean) => void;
    partialAmounts: { cash: number, card: number, ledger: number };
    setPartialAmounts: (val: { cash: number, card: number, ledger: number }) => void;
    financeAccounts: FinanceAccount[];
    onlineAccountId: string;
    setOnlineAccountId: (id: string) => void;
    canProcessOnlinePayments?: boolean;
    originalOrderStatus?: string;
    onUpdateOrderStatus?: (newStatus: string) => void;
    canUpdateOrderStatus?: boolean;
    onCancelEdit?: () => void;
    allowedStatusUpdates?: string[];
    allowedQuantityReductionStatuses?: string[];
    originalOrderItems?: any[];
}

const CartSection: FC<CartSectionProps> = memo(({
    cart,
    onClearCart,
    updateQuantity,
    addToCart,
    orderType,
    tableNumber,
    subtotal,
    tax,
    taxPercentage,
    deliveryFee,
    packagingCharges,
    total,
    handlePlaceOrder,
    isPlacing,
    orderSuccess,
    isPaid,
    setIsPaid,
    paymentMethod,
    setPaymentMethod,
    selectedCustomer,
    isEditing,
    onOpenPrintSettings,
    stationConfig,
    assignToMe,
    setAssignToMe,
    pendingStaffAssignment,
    onChangeStaff,
    onOpenAdjustments,
    isManualTax,
    isManualDelivery,
    isManualPackaging,
    discount,
    discountAmount,
    discountType,
    isPartial,
    setIsPartial,
    partialAmounts,
    setPartialAmounts,
    financeAccounts,
    onlineAccountId,
    setOnlineAccountId,
    canProcessOnlinePayments = false,
    originalOrderStatus,
    onUpdateOrderStatus,
    canUpdateOrderStatus,
    onCancelEdit,
    allowedStatusUpdates = [],
    allowedQuantityReductionStatuses = [],
    originalOrderItems = []
}) => {
    const [isPaymentMenuOpen, setIsPaymentMenuOpen] = useState(false);
    const [isPartialModalOpen, setIsPartialModalOpen] = useState(false);
    const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);

    const statusOptions = [
        { id: 'waiting_payment', label: 'Waiting Payment', color: 'bg-indigo-500/20 text-indigo-500 border-indigo-500/30' },
        { id: 'on_hold', label: 'On Hold', color: 'bg-neutral-500/20 text-neutral-500 border-neutral-500/30' },
        { id: 'verifying', label: 'Verifying', color: 'bg-purple-500/20 text-purple-500 border-purple-500/30' },
        { id: 'pending', label: 'Pending', color: 'bg-amber-500/20 text-amber-500 border-amber-500/30' },
        { id: 'cooking', label: 'Cooking', color: 'bg-orange-500/20 text-orange-500 border-orange-500/30' },
        { id: 'ready', label: 'Ready', color: 'bg-emerald-500/20 text-emerald-500 border-emerald-500/30' },
        { id: 'out_for_delivery', label: 'Dispatch', color: 'bg-blue-500/20 text-blue-500 border-blue-500/30' },
        { id: 'completed', label: 'Completed', color: 'bg-green-500/20 text-green-500 border-green-500/30' },
        { id: 'returned', label: 'Returned', color: 'bg-rose-500/20 text-rose-500 border-rose-500/30' },
        { id: 'cancelled', label: 'Cancelled', color: 'bg-red-500/20 text-red-500 border-red-500/30' },
        { id: 'void', label: 'Void', color: 'bg-slate-700/20 text-slate-500 border-slate-700/30' },
        { id: 'refunded', label: 'Refunded', color: 'bg-pink-500/20 text-pink-500 border-pink-500/30' }
    ].filter(opt => {
        if (allowedStatusUpdates.length === 0) return true; // Fallback if not loaded yet
        return allowedStatusUpdates.includes(opt.id);
    });

    const currentStatusOption = statusOptions.find(opt => opt.id === originalOrderStatus) || statusOptions[0];

    const paymentMethods = [
        { id: 'cash', label: 'Cash', icon: DollarSign, color: 'text-green-500' },
        { id: 'card', label: 'Online', icon: CreditCard, color: 'text-orange-500' },
        { id: 'ledger', label: 'Ledger', icon: BookOpen, color: 'text-blue-500' }
    ].filter(m => {
        // Only show Khata if customer is selected and has it enabled
        if (m.id === 'ledger') return selectedCustomer?.isLedgerEnabled;

        // Restriction: Only show Online Payment if permission allowed
        if (m.id === 'card' && !canProcessOnlinePayments) return false;

        // Respect enabled methods from config if available
        if (stationConfig?.enabledPaymentMethods) {
            return stationConfig.enabledPaymentMethods.includes(m.id);
        }
        return true;
    });

    const activeMethod = paymentMethods.find(m => m.id === paymentMethod) || paymentMethods[0] || { id: 'cash', label: 'Cash Payment', icon: DollarSign, color: 'text-green-500' };

    return (
        <div className="flex flex-col h-full">
            <div className="p-2 lg:p-4 border-b border-border-subtle bg-gradient-to-b from-primary/5 to-transparent flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg lg:rounded-xl bg-primary/10 border border-primary/20 shrink-0 shadow-lg shadow-primary/5">
                        <span className="text-primary">
                            {orderType === 'dine_in' ? (
                                <Utensils className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                            ) : orderType === 'pickup' ? (
                                <ShoppingBag className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                            ) : (
                                <Bike className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
                            )}
                        </span>
                        <h3 className="text-primary font-black uppercase tracking-widest text-[9px] lg:text-xs truncate">
                            {orderType.replace('_', ' ')}
                            {orderType === 'dine_in' && tableNumber && (
                                <span className="text-text-main ml-1.5 pl-1.5 border-l border-primary/20">T-{tableNumber}</span>
                            )}
                        </h3>
                    </div>
                </div>

                <div className="flex items-center gap-2 lg:gap-3 shrink-0">
                    {cart.length > 0 && (
                        <button
                            onClick={onClearCart}
                            title="Clear Cart"
                            className="size-9 lg:size-11 rounded-2xl border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center cursor-pointer shadow-lg shadow-red-500/5 active:scale-95 bg-red-500/5 group/clear"
                        >
                            <Trash2 className="w-4 h-4 lg:w-5 lg:h-5" />
                        </button>
                    )}
                    <button
                        onClick={onOpenPrintSettings}
                        title="Print Settings"
                        className="size-9 lg:size-11 rounded-2xl border border-border-subtle text-text-muted hover:text-text-main hover:border-primary/40 transition-all flex items-center justify-center cursor-pointer shadow-lg shadow-black/5 active:scale-95 bg-surface-light"
                    >
                        <Settings className="w-4 h-4 lg:w-5 lg:h-5" />
                    </button>
                    {isEditing && onCancelEdit && (
                        <button
                            onClick={onCancelEdit}
                            title="Cancel Editing"
                            className="size-9 lg:size-11 rounded-2xl border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center cursor-pointer shadow-lg shadow-red-500/5 active:scale-95 bg-red-500/5"
                        >
                            <X className="w-4 h-4 lg:w-5 lg:h-5" />
                        </button>
                    )}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 lg:p-4 space-y-2 lg:space-y-3 custom-scrollbar text-text-main">
                {cart.length === 0 ? (
                    <div className="h-full min-h-[150px] lg:min-h-[250px] flex flex-col items-center justify-center text-text-muted space-y-2 opacity-50">
                        <ScrollText className="w-8 h-8 lg:w-12 lg:h-12 text-text-muted" />
                        <div className="text-center px-4">
                            <p className="text-[6px] lg:text-[8px] font-black uppercase tracking-[0.2em] text-text-muted">Ready to take order</p>
                        </div>
                    </div>
                ) : (
                    cart.map(item => {
                        const cartItemKey = `${item.id}-${item.selectedVariant?.id || 'base'}-${item.selectedFlavor?.id || 'base'}`;
                        const originalItem = originalOrderItems?.find((oi: any) =>
                            `${oi.id || oi.productId}-${oi.selectedVariant?.id || 'base'}-${oi.selectedFlavor?.id || 'base'}` === cartItemKey
                        );
                        const originalQty = originalItem?.quantity || 0;
                        const isStatusAllowed = !isEditing || !originalOrderStatus || allowedQuantityReductionStatuses.includes(originalOrderStatus);
                        const canDecrease = isStatusAllowed || item.quantity > originalQty;

                        return (
                            <div key={cartItemKey} className="group flex gap-1.5 lg:gap-4 items-center animate-in slide-in-from-right-4">
                                {stationConfig?.showCartImages !== false && (
                                    <div className="size-7 lg:size-12 rounded overflow-hidden border border-border-subtle shrink-0">
                                        <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                                    </div>
                                )}
                                <div className="flex-1 min-w-0">
                                    <h5 className="text-text-main font-bold text-[12px] lg:text-[15px] truncate uppercase leading-tight mb-1">
                                        {item.title}
                                        {item.selectedVariant && <span className="text-primary/70 text-[9px] lg:text-[11px]"> ({item.selectedVariant.label})</span>}
                                        {item.selectedFlavor && <span className="text-primary/50 text-[9px] lg:text-[10px] ml-1"> [{item.selectedFlavor.label}]</span>}
                                    </h5>
                                    <div className="flex items-center gap-2">
                                        <p className="text-text-muted/60 font-black text-[8px] lg:text-[10px]">{item.price.toFixed(0)}</p>
                                        {item.quantity > 1 && (
                                            <p className="text-primary font-black text-[9px] lg:text-[11px] border-l border-border-subtle pl-2">
                                                {(item.price * item.quantity).toFixed(0)}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center bg-surface-lighter p-1 lg:p-1.5 rounded-lg border border-border-subtle gap-1 lg:gap-2">
                                    <button
                                        onClick={() => {
                                            if (canDecrease) {
                                                updateQuantity(cartItemKey, -1);
                                            }
                                        }}
                                        disabled={Boolean(isPlacing || !canDecrease)}
                                        className={`size-6 rounded-lg flex items-center justify-center transition-all cursor-pointer ${!canDecrease ? 'opacity-30 cursor-not-allowed text-text-muted' : 'border border-border-subtle bg-surface hover:border-primary text-text-muted hover:text-primary'}`}
                                    >
                                        <span className="text-sm font-black">-</span>
                                    </button>
                                    <input
                                        type="number"
                                        value={item.quantity}
                                        onChange={(e) => {
                                            const val = parseInt(e.target.value);
                                            if (!isNaN(val)) {
                                                // If status restricted, don't allow setting value below original
                                                const finalVal = (!isStatusAllowed && val < originalQty) ? originalQty : val;
                                                updateQuantity(cartItemKey, finalVal - item.quantity);
                                            }
                                        }}
                                        className="text-[10px] lg:text-sm font-black text-text-main w-6 lg:w-12 text-center bg-transparent border-none outline-none focus:ring-1 focus:ring-primary/20 rounded font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        min={isStatusAllowed ? "1" : originalQty || "1"}
                                    />
                                    <button
                                        onClick={() => addToCart(item, item.selectedVariant, item.selectedFlavor)}
                                        className="size-5 lg:size-8 rounded-lg flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all text-xs lg:text-lg cursor-pointer font-black"
                                    >
                                        +
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            <div className="p-3 lg:p-5 bg-surface-lighter border-t border-border-subtle space-y-1.5 lg:space-y-3">
                <div className="space-y-0.5 lg:space-y-1.5">
                    <div className="flex justify-between text-[8px] lg:text-[11px] text-text-muted font-bold uppercase tracking-wider">
                        <span>Subtotal</span>
                        <span className="text-text-main font-mono">{subtotal.toFixed(0)}</span>
                    </div>
                    {tax > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-muted font-bold uppercase tracking-wider mt-1 items-center">
                            <span className="flex items-center gap-1.5">
                                Tax ({taxPercentage}%)
                                {isManualTax && <span className="size-1 bg-primary rounded-full" />}
                            </span>
                            <span className="text-text-main font-mono">{tax.toFixed(0)}</span>
                        </div>
                    )}
                    {deliveryFee > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-muted font-bold uppercase tracking-wider mt-1 items-center">
                            <span className="flex items-center gap-1.5">
                                Delivery Fee
                                {isManualDelivery && <span className="size-1 bg-primary rounded-full" />}
                            </span>
                            <span className="text-text-main font-mono">{deliveryFee.toFixed(0)}</span>
                        </div>
                    )}
                    {packagingCharges > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-muted font-bold uppercase tracking-wider items-center">
                            <span className="flex items-center gap-1.5">
                                Packaging
                                {isManualPackaging && <span className="size-1 bg-primary rounded-full" />}
                            </span>
                            <span className="text-text-main font-mono">{packagingCharges.toFixed(0)}</span>
                        </div>
                    )}
                    {discount > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-primary font-black uppercase tracking-wider mt-1 items-center bg-primary/5 py-1 px-1.5 rounded-lg border border-primary/10">
                            <span className="flex items-center gap-1.5">
                                <Tag size={10} className="lg:w-3 lg:h-3" />
                                Discount {discountAmount !== null && discountType === 'percentage' && `(${discountAmount}%)`}
                            </span>
                            <span className="font-mono">-{discount.toFixed(0)}</span>
                        </div>
                    )}


                    <div className="pt-1.5 lg:pt-2 space-y-1.5 lg:space-y-2">
                        <div className="flex gap-2">
                            <button
                                onClick={() => {
                                    const nextPaid = !isPaid;
                                    setIsPaid(nextPaid);
                                    if (nextPaid && paymentMethod === 'ledger') setPaymentMethod('cash');
                                }}
                                className={`flex-1 py-2.5 px-3 rounded-xl border transition-all font-black uppercase text-[9px] tracking-[0.15em] flex items-center justify-center gap-2 cursor-pointer shadow-sm ${isPaid
                                    ? 'bg-green-500/10 text-green-500 border-green-500/20 hover:bg-green-500/15'
                                    : 'bg-orange-500/10 text-orange-500 border-orange-500/20 hover:bg-orange-500/15'
                                    }`}
                            >
                                <div className={`size-1.5 rounded-full ${isPaid ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-orange-500'}`} />
                                {isPaid ? 'Paid' : 'Unpaid'}
                            </button>
                            <button
                                onClick={() => {
                                    if (isPartial) {
                                        setIsPartial(false);
                                        setIsPaid(stationConfig?.defaultPaymentPaid ?? false);
                                    } else {
                                        setIsPartialModalOpen(true);
                                    }
                                }}
                                className={`flex-1 py-2.5 px-3 rounded-xl border transition-all font-black uppercase text-[9px] tracking-[0.15em] flex items-center justify-center gap-2 cursor-pointer shadow-sm ${isPartial
                                    ? 'bg-primary text-black border-primary'
                                    : 'bg-surface-light text-text-muted border-border-subtle hover:border-primary/40'
                                    }`}
                            >
                                <div className={`size-1.5 rounded-full ${isPartial ? 'bg-black shadow-[0_0_8px_rgba(0,0,0,0.5)]' : 'bg-text-muted/30'}`} />
                                {isPartial ? 'Split' : 'Split'}
                            </button>
                            <button
                                onClick={onOpenAdjustments}
                                className="flex-1 bg-surface-light border border-border-subtle hover:border-primary/40 text-text-main hover:text-primary py-2.5 px-3 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm group/adj"
                            >
                                <Edit size={12} className="text-text-muted group-hover/adj:text-primary transition-colors" />
                                <span className="text-[9px] font-black uppercase tracking-widest">Adjust</span>
                            </button>
                        </div>

                        {!stationConfig?.hideAssignToMe && (
                            <div className="flex justify-between items-center py-2 px-3 bg-dark/20 rounded-xl border border-border-subtle/50">
                                <div className="flex flex-col">
                                    <span className="text-[7px] text-text-muted font-black uppercase tracking-widest leading-none mb-0.5">Order Assignment</span>
                                    <span className={`text-[9px] font-black uppercase tracking-tight leading-none ${assignToMe || pendingStaffAssignment ? 'text-primary' : 'text-text-muted'}`}>
                                        {assignToMe ? 'Assigned to Me' : (pendingStaffAssignment ? `Assigned: ${pendingStaffAssignment.displayName || pendingStaffAssignment.name}` : 'Unassigned')}
                                        {!assignToMe && onChangeStaff && (
                                            <button
                                                onClick={onChangeStaff}
                                                className="ml-2 text-[7px] text-text-muted hover:text-primary underline cursor-pointer"
                                            >
                                                Change
                                            </button>
                                        )}
                                    </span>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer group origin-right scale-95">
                                    <input
                                        type="checkbox"
                                        checked={assignToMe}
                                        onChange={(e) => setAssignToMe(e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-10 h-5 bg-surface-light rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary border border-border-subtle"></div>
                                </label>
                            </div>
                        )}

                        <div className="flex gap-2">
                            <div className="flex-1">
                                {isPartial ? (
                                    <button
                                        onClick={() => setIsPartialModalOpen(true)}
                                        className="w-full flex items-center justify-between p-[0.6rem] lg:p-2.5 h-full rounded-xl bg-primary/10 border border-primary/30 hover:bg-primary/15 transition-all group cursor-pointer"
                                    >
                                        <div className="flex items-center gap-2 lg:gap-3">
                                            <div className="size-7 lg:size-8 rounded-lg bg-primary text-black flex items-center justify-center shadow-lg shadow-primary/20">
                                                <Settings size={14} className="group-hover:rotate-180 transition-transform duration-500" />
                                            </div>
                                            <div className="text-left">
                                                <span className="text-[9px] lg:text-[10px] font-black text-primary uppercase tracking-widest block leading-none mb-0.5 lg:mb-1">Split Settlement</span>
                                                <div className="flex gap-1 lg:gap-2">
                                                    {partialAmounts.cash > 0 && <span className="text-[7px] lg:text-[8px] font-bold text-green-500 bg-green-500/10 px-1 py-0.5 rounded uppercase tracking-tighter">Cash: {partialAmounts.cash}</span>}
                                                    {partialAmounts.card > 0 && <span className="text-[7px] lg:text-[8px] font-bold text-orange-500 bg-orange-500/10 px-1 py-0.5 rounded uppercase tracking-tighter">Online: {partialAmounts.card}</span>}
                                                    {partialAmounts.ledger > 0 && <span className="text-[7px] lg:text-[8px] font-bold text-blue-500 bg-blue-500/10 px-1 py-0.5 rounded uppercase tracking-tighter">Khata: {partialAmounts.ledger}</span>}
                                                </div>
                                            </div>
                                        </div>
                                    </button>
                                ) : (
                                    /* Payment Method Dropdown Selector */
                                    <div className="relative">
                                        <button
                                            onClick={() => setIsPaymentMenuOpen(!isPaymentMenuOpen)}
                                            className={`w-full h-full flex items-center justify-between p-2 lg:p-2.5 rounded-xl border transition-all cursor-pointer ${isPaymentMenuOpen ? 'border-primary ring-2 ring-primary/10' : 'bg-dark/20 border-border-subtle hover:border-primary/30'}`}
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <div className={`size-7 rounded-lg flex items-center justify-center bg-surface-light border border-border-subtle shadow-sm ${activeMethod.color}`}>
                                                    <activeMethod.icon size={14} />
                                                </div>
                                                <span className="text-[10px] lg:text-[11px] font-black text-text-main uppercase tracking-tight truncate">{activeMethod.label}</span>
                                            </div>
                                            <ChevronDown size={14} className={`text-text-muted transition-transform duration-300 ml-1 ${isPaymentMenuOpen ? 'rotate-180' : ''}`} />
                                        </button>

                                        {isPaymentMenuOpen && (
                                            <div className="absolute bottom-full left-0 right-0 mb-2 bg-white dark:bg-black border border-border-subtle rounded-2xl shadow-2xl overflow-hidden z-[100] animate-in slide-in-from-bottom-2 duration-200">
                                                <div className="p-1.5 bg-surface-light/50 dark:bg-black backdrop-blur-md">
                                                    {paymentMethods.map((m) => (
                                                        <button
                                                            key={m.id}
                                                            onClick={() => {
                                                                setPaymentMethod(m.id as any);
                                                                if (m.id === 'ledger') setIsPaid(false);
                                                                else setIsPaid(true);
                                                                setIsPaymentMenuOpen(false);
                                                            }}
                                                            className={`w-full flex items-center justify-between p-3 rounded-xl transition-all mb-1 last:mb-0 group cursor-pointer ${paymentMethod === m.id ? 'bg-primary/10 text-primary border border-primary/20' : 'hover:bg-gray-100 dark:hover:bg-white/5 text-gray-700 dark:text-gray-300 border border-transparent'}`}
                                                        >
                                                            <div className="flex items-center gap-3">
                                                                <div className={`size-8 rounded-lg flex items-center justify-center transition-all ${paymentMethod === m.id ? 'bg-primary text-black' : 'bg-surface-light group-hover:bg-white text-text-muted'}`}>
                                                                    <m.icon size={16} />
                                                                </div>
                                                                <span className="text-[11px] font-black uppercase tracking-widest">{m.label}</span>
                                                            </div>
                                                            {paymentMethod === m.id && <Check size={16} className="text-primary" />}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {isEditing && originalOrderStatus && onUpdateOrderStatus && canUpdateOrderStatus && (
                                <div className="flex-1 relative">
                                    <button
                                        type="button"
                                        onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
                                        className={`w-full flex items-center justify-between px-3 py-2 lg:py-2.5 h-full rounded-xl border bg-dark/20 border-border-subtle hover:border-primary/30 text-[10px] lg:text-[11px] uppercase font-black transition-all cursor-pointer shadow-sm ${isStatusDropdownOpen ? 'ring-2 ring-primary/20 border-primary/50' : ''}`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-text-main truncate">{currentStatusOption.label}</span>
                                        </div>
                                        <ChevronDown size={12} className={`text-text-muted transition-transform duration-300 ${isStatusDropdownOpen ? 'rotate-180' : ''}`} />
                                    </button>

                                    {isStatusDropdownOpen && (
                                        <>
                                            <div className="fixed inset-0 z-[110]" onClick={() => setIsStatusDropdownOpen(false)} />
                                            <div className="absolute bottom-full left-0 right-0 mb-2 bg-white dark:bg-black border border-border-subtle rounded-2xl shadow-2xl overflow-hidden z-[120] animate-in slide-in-from-bottom-2 duration-200">
                                                <div className="p-1.5 bg-surface-light/50 dark:bg-black backdrop-blur-md max-h-[250px] overflow-y-auto no-scrollbar">
                                                    {statusOptions.map((opt) => (
                                                        <button
                                                            key={opt.id}
                                                            onClick={() => {
                                                                onUpdateOrderStatus(opt.id);
                                                                setIsStatusDropdownOpen(false);
                                                            }}
                                                            className={`w-full flex items-center justify-between p-3 rounded-xl transition-all mb-1 last:mb-0 group cursor-pointer ${originalOrderStatus === opt.id ? 'bg-primary/10 text-primary border border-primary/20' : 'hover:bg-gray-100 dark:hover:bg-white/5 text-gray-700 dark:text-gray-300 border border-transparent'}`}
                                                        >
                                                            <div className="flex items-center gap-3">
                                                                <div className={`px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-widest border ${opt.color}`}>
                                                                    {opt.label}
                                                                </div>
                                                            </div>
                                                            {originalOrderStatus === opt.id && <Check size={14} className="text-primary" strokeWidth={3} />}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Quick Account Selector for Single Online Payment */}
                    {paymentMethod === 'card' && !isPartial && (
                        <div className="mt-2 px-1 animate-in slide-in-from-top-1 duration-200">
                            <div className="flex items-center gap-2 mb-1">
                                <Building2 size={10} className="text-orange-500" />
                                <span className="text-[8px] font-black text-text-muted uppercase tracking-[0.2em]">Receiving Account</span>
                            </div>
                            <select
                                value={onlineAccountId}
                                onChange={(e) => setOnlineAccountId(e.target.value)}
                                className="w-full bg-white dark:bg-[#121212] border border-border-subtle rounded-xl px-2 py-1.5 text-[10px] font-bold text-text-main dark:text-white outline-none focus:border-orange-500/50 transition-all uppercase appearance-none"
                                style={{
                                    backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${encodeURIComponent('rgb(107, 114, 128)')}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
                                    backgroundRepeat: 'no-repeat',
                                    backgroundPosition: 'right 0.5rem center',
                                    backgroundSize: '1em'
                                }}
                            >
                                <option value="" className="bg-white text-black dark:bg-[#121212] dark:text-white">Choose Account...</option>
                                {financeAccounts
                                    .filter(acc => acc.type === 'bank' || acc.type === 'cash')
                                    .map(acc => (
                                        <option key={acc.id} value={acc.id} className="bg-white text-black dark:bg-[#121212] dark:text-white">{acc.name}</option>
                                    ))}
                            </select>
                        </div>
                    )}
                </div>

                <div className="h-px bg-border-subtle my-1"></div>
                <div className="flex justify-between items-center py-1.5">
                    <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Grand Total</span>
                    <span className="text-xl lg:text-2xl font-black text-primary font-mono tracking-tighter shadow-sm">{total.toFixed(0)}</span>
                </div>
                <button
                    onClick={() => handlePlaceOrder()}
                    disabled={cart.length === 0 || isPlacing || (paymentMethod === 'card' && !isPartial && !onlineAccountId)}
                    className={`w-full py-3 lg:py-4 rounded-xl lg:rounded-2xl font-black uppercase tracking-[0.2em] text-[11px] lg:text-sm transition-all flex flex-col items-center justify-center gap-0.5 relative overflow-hidden group/btn ${orderSuccess
                        ? 'bg-green-500 text-white shadow-[0_10px_20px_rgba(34,197,94,0.3)]'
                        : 'bg-primary text-black hover:scale-[1.02] shadow-[0_10px_30px_rgba(212,175,55,0.2)] active:scale-95'
                        } disabled:opacity-30 disabled:grayscale disabled:cursor-not-allowed cursor-pointer`}
                >
                    {isPlacing ? (
                        <div className="size-4 lg:size-6 border-3 border-black/30 border-t-black rounded-full animate-spin"></div>
                    ) : orderSuccess ? (
                        "ORDER PLACED"
                    ) : (
                        <span>{isEditing ? "SAVE UPDATED ORDER" : "PLACE & PRINT"}</span>
                    )}
                </button>
            </div>

            <PartialPaymentModal
                isOpen={isPartialModalOpen}
                onClose={() => setIsPartialModalOpen(false)}
                total={total}
                partialAmounts={partialAmounts}
                setPartialAmounts={setPartialAmounts}
                selectedCustomer={selectedCustomer}
                stationConfig={stationConfig}
                financeAccounts={financeAccounts}
                onlineAccountId={onlineAccountId}
                setOnlineAccountId={setOnlineAccountId}
                canProcessOnlinePayments={canProcessOnlinePayments}
                onConfirm={() => {
                    setIsPartial(true);
                    setIsPaid(false);
                    setIsPartialModalOpen(false);
                }}
            />
        </div>
    );
});

export default CartSection;
