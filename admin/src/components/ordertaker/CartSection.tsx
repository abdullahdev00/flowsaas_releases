import { useState, useEffect, memo, type FC } from 'react';
import { useConfig } from '../../context/ConfigContext';
import { usePlan } from '../../context/PlanContext';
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
import type { CartItem, OrderType, Customer } from './types';
import type { FinanceAccount } from '../../types/finance';
import PartialPaymentModal from './PartialPaymentModal';

interface CartSectionProps {
    cart: CartItem[];
    onClearCart: () => void;
    updateQuantity: (cartItemKey: string, delta: number) => void;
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
    customizingItem?: CartItem | null;
    onFinishCustomization?: () => void;
    onCancelCustomization?: () => void;
    onRemoveBuildingSubItem?: (index: number) => void;
    onEditBundle?: (cartItemKey: string) => void;
    onRemoveSubItem?: (cartItemKey: string, subItemIndex: number) => void;
    onEditDeal?: (cartItemKey: string) => void;
    onSwapItem?: (cartItemKey: string, itemIndex: number, originalProductTitle: string, originalPrice: number) => void;
    updateCartItemNote?: (cartItemKey: string, note: string) => void;
    generalNote: string;
    onChangeGeneralNote: (note: string) => void;
    onOpenItemDiscountModal?: (cartItemKey: string) => void;
    canAddDiscount?: boolean;
    globalPriceMode?: 'retail' | 'wholesale' | 'cost' | 'company';
    onApplyGlobalPriceMode?: (mode: 'retail' | 'wholesale' | 'cost' | 'company') => void;
    onUpdateItemPriceMode?: (cartItemKey: string, mode: 'retail' | 'wholesale' | 'cost' | 'company') => void;
}

const CartSection: FC<CartSectionProps> = memo(({
    cart,
    onClearCart,
    updateQuantity,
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
    originalOrderItems = [],
    customizingItem = null,
    onFinishCustomization,
    onCancelCustomization,
    onRemoveBuildingSubItem,
    onEditBundle,
    onRemoveSubItem,
    onEditDeal,
    onSwapItem,
    updateCartItemNote,
    generalNote,
    onChangeGeneralNote,
    onOpenItemDiscountModal,
    canAddDiscount,
    onUpdateItemPriceMode
}) => {
    const { features } = useConfig();
    const { plan } = usePlan();
    const [expandedBundles, setExpandedBundles] = useState<Record<string, boolean>>({});
    const [expandedBuildingSubs, setExpandedBuildingSubs] = useState<Record<string, boolean>>({});
    const [expandedCompletedSubs, setExpandedCompletedSubs] = useState<Record<string, boolean>>({});
    const [rateModalItem, setRateModalItem] = useState<{ item: any; cartItemKey: string } | null>(null);

    // Helper to group identical sub-items or selections for display
    const groupSubItems = (items: any[]) => {
        const groups: { item: any; quantity: number; lastIndex: number; key: string }[] = [];
        items.forEach((item, idx) => {
            const id = item.id || item.productId;
            const title = item.title || item.productTitle;
            const variant = item.variantId || item.variantLabel || '';
            const flavor = item.flavorId || item.flavorLabel || '';
            const price = item.price;
            
            const groupKey = `${id}-${title}-${price}-${variant}-${flavor}`;
            const existing = groups.find(g => g.key === groupKey);
            if (existing) {
                existing.quantity += 1;
                existing.lastIndex = idx;
            } else {
                groups.push({ item, quantity: 1, lastIndex: idx, key: groupKey });
            }
        });
        return groups;
    };

    const getCombinedDealItems = (item: CartItem) => {
        const selections = item.selectedSelections || [];
        const dealItems = item.items || [];
        
        const list: any[] = [];
        dealItems.forEach((step, idx) => {
            const selection = selections.find(s => s && s.itemIndex === idx);
            if (selection) {
                list.push({
                    ...selection,
                    isSwapped: selection.isSwapped || false,
                    stepPrice: step.price,
                    isEditable: step.isEditable
                });
            } else if (step.selectionType !== 'category') {
                list.push({
                    itemIndex: idx,
                    productId: step.productId,
                    productTitle: step.productTitle,
                    price: step.price,
                    costPrice: step.costPrice || 0,
                    variantLabel: step.variantLabel || undefined,
                    variantId: step.variantId || undefined,
                    flavorLabel: step.flavorLabel || undefined,
                    flavorId: step.flavorId || undefined,
                    isSwapped: false,
                    stepPrice: step.price,
                    isEditable: step.isEditable
                });
            }
        });
        return list;
    };

    const toggleBundle = (key: string) => {
        setExpandedBundles(prev => ({ ...prev, [key]: !prev[key] }));
    };
    const [isPaymentMenuOpen, setIsPaymentMenuOpen] = useState(false);
    const [isPartialModalOpen, setIsPartialModalOpen] = useState(false);
    const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);

    // Autofocus Payment Method Option list when dropdown opens
    useEffect(() => {
        if (isPaymentMenuOpen) {
            const timer = setTimeout(() => {
                const firstOption = document.querySelector('.payment-option-btn') as HTMLElement;
                firstOption?.focus();
            }, 50);
            return () => clearTimeout(timer);
        }
    }, [isPaymentMenuOpen]);

    // Autofocus Status Option list when dropdown opens
    useEffect(() => {
        if (isStatusDropdownOpen) {
            const timer = setTimeout(() => {
                const firstOption = document.querySelector('.status-option-btn') as HTMLElement;
                firstOption?.focus();
            }, 50);
            return () => clearTimeout(timer);
        }
    }, [isStatusDropdownOpen]);

    // Directional Arrow keyboard navigation for the cart footer/checkout options
    useEffect(() => {
        const handleFooterKeys = (e: KeyboardEvent) => {
            const active = document.activeElement;
            if (!active) return;

            // 1. Navigation within custom dropdown menus
            if (active.classList.contains('payment-option-btn')) {
                const options = Array.from(document.querySelectorAll('.payment-option-btn')) as HTMLElement[];
                const idx = options.indexOf(active as HTMLElement);
                if (idx === -1) return;

                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (idx < options.length - 1) {
                        options[idx + 1].focus();
                    }
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (idx > 0) {
                        options[idx - 1].focus();
                    }
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setIsPaymentMenuOpen(false);
                    document.getElementById('cart-btn-payment')?.focus();
                }
                return;
            }

            if (active.classList.contains('status-option-btn')) {
                const options = Array.from(document.querySelectorAll('.status-option-btn')) as HTMLElement[];
                const idx = options.indexOf(active as HTMLElement);
                if (idx === -1) return;

                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (idx < options.length - 1) {
                        options[idx + 1].focus();
                    }
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (idx > 0) {
                        options[idx - 1].focus();
                    }
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setIsStatusDropdownOpen(false);
                    document.getElementById('cart-btn-status')?.focus();
                }
                return;
            }

            // 2. Navigation between the main settlement buttons in the footer
            if (!active.classList.contains('cart-footer-btn')) return;

            const activeId = active.id;
            const statusBtn = document.getElementById('cart-btn-status');

            switch (e.key) {
                case 'ArrowRight':
                    e.preventDefault();
                    if (activeId === 'cart-btn-paid') {
                        document.getElementById('cart-btn-split')?.focus();
                    } else if (activeId === 'cart-btn-split') {
                        document.getElementById('cart-btn-adjust')?.focus();
                    } else if (activeId === 'cart-btn-payment' && statusBtn) {
                        statusBtn.focus();
                    }
                    break;

                case 'ArrowLeft':
                    e.preventDefault();
                    if (activeId === 'cart-btn-split') {
                        document.getElementById('cart-btn-paid')?.focus();
                    } else if (activeId === 'cart-btn-adjust') {
                        document.getElementById('cart-btn-split')?.focus();
                    } else if (activeId === 'cart-btn-status') {
                        document.getElementById('cart-btn-payment')?.focus();
                    }
                    break;

                case 'ArrowDown':
                    e.preventDefault();
                    if (activeId === 'cart-btn-paid' || activeId === 'cart-btn-split' || activeId === 'cart-btn-adjust') {
                        const paymentBtn = document.getElementById('cart-btn-payment');
                        if (paymentBtn) {
                            paymentBtn.focus();
                        } else {
                            const accountSelect = document.getElementById('cart-online-account-select');
                            if (accountSelect) accountSelect.focus();
                            else document.getElementById('cart-btn-place')?.focus();
                        }
                    } else if (activeId === 'cart-btn-payment' || activeId === 'cart-btn-status') {
                        const accountSelect = document.getElementById('cart-online-account-select');
                        if (accountSelect) {
                            accountSelect.focus();
                        } else {
                            document.getElementById('cart-btn-place')?.focus();
                        }
                    } else if (activeId === 'cart-online-account-select') {
                        document.getElementById('cart-btn-place')?.focus();
                    }
                    break;

                case 'ArrowUp':
                    e.preventDefault();
                    if (activeId === 'cart-btn-paid' || activeId === 'cart-btn-split' || activeId === 'cart-btn-adjust') {
                        // Move focus back to the last item in the cart list
                        const cartItems = Array.from(document.querySelectorAll('.pos-cart-item')) as HTMLElement[];
                        if (cartItems.length > 0) {
                            cartItems[cartItems.length - 1].focus();
                        }
                    } else if (activeId === 'cart-btn-payment' || activeId === 'cart-btn-status') {
                        document.getElementById('cart-btn-paid')?.focus();
                    } else if (activeId === 'cart-online-account-select') {
                        document.getElementById('cart-btn-payment')?.focus();
                    } else if (activeId === 'cart-btn-place') {
                        const accountSelect = document.getElementById('cart-online-account-select');
                        if (accountSelect) {
                            accountSelect.focus();
                        } else {
                            const paymentBtn = document.getElementById('cart-btn-payment');
                            if (paymentBtn) {
                                paymentBtn.focus();
                            } else {
                                document.getElementById('cart-btn-paid')?.focus();
                            }
                        }
                    }
                    break;
            }
        };

        window.addEventListener('keydown', handleFooterKeys);
        return () => window.removeEventListener('keydown', handleFooterKeys);
    }, []);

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
        if (features.scanCentricMode && opt.id === 'cooking') return false;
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
                {cart.length === 0 && !customizingItem ? (
                    <div className="h-full min-h-[150px] lg:min-h-[250px] flex flex-col items-center justify-center text-text-muted space-y-2 opacity-50">
                        <ScrollText className="w-8 h-8 lg:w-12 lg:h-12 text-text-muted" />
                        <div className="text-center px-4">
                            <p className="text-[6px] lg:text-[8px] font-black uppercase tracking-[0.2em] text-text-muted">Ready to take order</p>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {/* [Customizing Item - LIVE PREVIEW IN CART] */}
                        {customizingItem && (
                            <div className="relative p-[1px] rounded-2xl">
                                {/* Only the border pulses */}
                                <div className="absolute inset-0 border-2 border-dashed border-primary/30 rounded-2xl animate-pulse" />
                                
                                <div className="relative bg-primary/5 p-3 lg:p-4 space-y-3 rounded-2xl border border-primary/10">
                                <div className="flex gap-3 items-center">
                                    <div className="size-10 lg:size-14 rounded-xl overflow-hidden border border-primary/20 shrink-0 bg-primary/10 flex items-center justify-center">
                                        {customizingItem.imageUrl ? (
                                            <img src={customizingItem.imageUrl} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                            <Building2 className="w-6 h-6 text-primary/40" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-primary" />
                                            <h5 className="text-[11px] lg:text-sm font-black text-text-main uppercase tracking-tight truncate">Building {customizingItem.title}</h5>
                                        </div>
                                        <p className="text-[8px] lg:text-[10px] font-bold text-text-main/80 uppercase tracking-widest mt-1">
                                            {customizingItem.subItems?.length || 0} {customizingItem.maxItems ? `of ${customizingItem.maxItems}` : ''} items inside
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xs lg:text-lg font-black text-text-main font-mono">
                                            {(customizingItem.price + (customizingItem.subItems?.reduce((acc, s) => acc + s.price, 0) || 0)).toLocaleString()}
                                        </p>
                                    </div>
                                </div>

                                    {/* Live Sub-items with Delete button */}
                                    {customizingItem.subItems && customizingItem.subItems.length > 0 && (
                                        <div className="space-y-1">
                                            {groupSubItems(customizingItem.subItems).map((group, groupIdx) => (
                                                <div key={groupIdx} className="flex justify-between items-center bg-surface-lighter p-2 rounded-lg border border-border-subtle/30 gap-2 group/sub">
                                                    <div 
                                                        className="flex-1 min-w-0 cursor-pointer"
                                                        onClick={() => setExpandedBuildingSubs(prev => ({ ...prev, [groupIdx]: !prev[groupIdx] }))}
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                {group.quantity > 1 && (
                                                                    <span className="text-[10px] font-black bg-primary text-white size-5 flex items-center justify-center rounded-md shrink-0">
                                                                        {group.quantity}x
                                                                    </span>
                                                                )}
                                                                <span className={`text-[8px] lg:text-[10px] text-text-main uppercase font-black tracking-tight ${expandedBuildingSubs[groupIdx] ? '' : 'truncate'}`}>
                                                                    {group.item.title}
                                                                </span>
                                                            </div>
                                                            <span className="text-[8px] font-mono text-text-muted shrink-0">+{group.item.price.toFixed(0)}</span>
                                                        </div>
                                                    </div>
                                                    <button 
                                                        onClick={() => onRemoveBuildingSubItem?.(group.lastIndex)}
                                                        className="size-5 rounded-md bg-red-500/10 text-red-500 flex items-center justify-center hover:bg-red-500 hover:text-white transition-all cursor-pointer shadow-sm shrink-0"
                                                    >
                                                        <X size={10} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <div className="flex gap-2">
                                        <button 
                                            onClick={onCancelCustomization}
                                            className="flex-1 py-2 lg:py-3 bg-red-500/10 hover:bg-red-500/20 text-red-500 text-[9px] lg:text-[11px] font-black uppercase tracking-widest rounded-xl transition-all border border-red-500/20 cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                        <button 
                                            onClick={onFinishCustomization}
                                            className="flex-[2] py-2 lg:py-3 bg-primary hover:bg-primary-dark text-black text-[9px] lg:text-[11px] font-black uppercase tracking-widest rounded-xl transition-all shadow-xl hover:shadow-primary/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                                        >
                                            <Check size={14} /> Finish
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Existing Cart Items */}
                        {cart.map(item => {
                            const getCartItemKey = (i: any) => {
                                const baseId = i.id || i.productId;
                                const isOpenPriceItem = i.isOpenPrice || i.selectedVariant?.isOpenPrice;
                                const priceSuffix = isOpenPriceItem ? `-price-${i.price}` : '';
                                const base = `${baseId}-${i.selectedVariant?.id || 'base'}-${i.selectedFlavor?.id || 'base'}${priceSuffix}`;
                                if (i.subItems && i.subItems.length > 0) {
                                    const subKey = i.subItems.map((si: any) => si.id).sort().join(',');
                                    return `${base}-bundle-[${subKey}]`;
                                }
                                if (i.selectedSelections && i.selectedSelections.length > 0) {
                                    const selKey = i.selectedSelections.map((s: any) => `${s.itemIndex}-${s.productId}-${s.variantId || ''}-${s.flavorId || ''}`).sort().join(',');
                                    return `${base}-selections-[${selKey}]`;
                                }
                                return base;
                            };

                            const cartItemKey = getCartItemKey(item);
                            const originalItem = originalOrderItems?.find((oi: any) => getCartItemKey(oi) === cartItemKey);
                            const originalQty = originalItem?.quantity || 0;
                            const isStatusAllowed = !isEditing || !originalOrderStatus || allowedQuantityReductionStatuses.includes(originalOrderStatus);
                            const canDecrease = isStatusAllowed || item.quantity > originalQty;
                            const isBundle = item.subItems && item.subItems.length > 0;
                            const isDeal = item.selectedSelections && item.selectedSelections.length > 0;
                            const hasDetails = isBundle || isDeal;
                            const isExpanded = expandedBundles[cartItemKey] || false;

                            return (
                                <div 
                                    key={cartItemKey} 
                                    tabIndex={0}
                                    data-itemkey={cartItemKey}
                                    className="pos-cart-item group animate-in slide-in-from-right-4 border-b border-border-subtle pb-3 last:border-0 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:bg-surface-light p-1.5 rounded-xl transition-all"
                                >
                                    <div className="flex gap-2 lg:gap-4 items-center">
                                        {stationConfig?.showCartImages !== false && (
                                            <div className="size-8 lg:size-12 rounded-lg overflow-hidden border border-border-subtle shrink-0">
                                                <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                                            </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <div 
                                                className="flex items-center gap-1.5 cursor-pointer group/title"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setRateModalItem({ item, cartItemKey });
                                                }}
                                                title="Click to select Rate Mode (Retail / Wholesale / Cost)"
                                            >
                                                <h5 className="text-text-main font-bold text-[11px] lg:text-[14px] truncate uppercase leading-tight group-hover/title:text-primary transition-colors">
                                                    {item.title}
                                                    {item.selectedVariant && <span className="text-text-muted text-[9px] lg:text-[10px]"> ({item.selectedVariant.label})</span>}
                                                    {item.selectedFlavor && <span className="text-text-muted/60 text-[9px] lg:text-[9px] ml-1"> [{item.selectedFlavor.label}]</span>}
                                                </h5>
                                                {hasDetails && (
                                                    <ChevronDown 
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            toggleBundle(cartItemKey);
                                                        }}
                                                        className={`w-3.5 h-3.5 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''} text-primary`} 
                                                    />
                                                )}
                                                {isBundle && (
                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); onEditBundle?.(cartItemKey); }}
                                                        className="size-5 rounded-md bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-black transition-all cursor-pointer shadow-sm ml-1"
                                                        title="Edit Bundle"
                                                    >
                                                        <Edit size={10} />
                                                    </button>
                                                )}
                                                {isDeal && (
                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); onEditDeal?.(cartItemKey); }}
                                                        className="size-5 rounded-md bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-black transition-all cursor-pointer shadow-sm ml-1"
                                                        title="Edit Deal"
                                                    >
                                                        <Edit size={10} />
                                                    </button>
                                                )}
                                            </div>
                                            {isDeal && (
                                                <div className={`flex flex-wrap gap-1.5 px-0.5 transition-all duration-300 overflow-hidden ${isExpanded ? 'max-h-96 opacity-100 mt-2' : 'max-h-0 opacity-0 mt-0'}`}>
                                                    {groupSubItems(getCombinedDealItems(item)).map((group, groupIdx) => (
                                                        <div key={groupIdx} className="group relative px-2 py-1 bg-dark/20 border border-primary/20 rounded-lg flex items-center gap-1.5 hover:bg-primary/5 transition-all">
                                                            <div className="size-1.5 rounded-full bg-primary/40 group-hover:bg-primary animate-pulse transition-all shadow-[0_0_5px_rgba(212,175,55,0.4)]" />
                                                            <span className="text-[8px] lg:text-[9px] font-black text-text-main/80 uppercase tracking-tight leading-none group-hover:text-text-main transition-colors">
                                                                {group.quantity > 1 && <span className="text-primary mr-1">{group.quantity}x</span>}
                                                                {group.item.productTitle || group.item.title}
                                                                {group.item.variantLabel && <span className="text-text-muted/60 lowercase ml-1">({group.item.variantLabel})</span>}
                                                                {group.item.flavorLabel && <span className="text-primary/70 ml-1">[{group.item.flavorLabel}]</span>}
                                                            </span>
                                                            {(() => {
                                                                if (!features?.dealPriceAdjustments) return null;
                                                                if (!group.item.isSwapped) return null;
                                                                const diff = (group.item.price - (group.item.stepPrice || 0)) * group.quantity;
                                                                if (diff === 0) return null;
                                                                return (
                                                                    <span className={`text-[7px] font-mono font-bold ml-1.5 px-1 py-0.2 rounded shrink-0 select-none ${diff > 0 ? 'text-green-500 bg-green-500/10' : 'text-rose-500 bg-rose-500/10'}`}>
                                                                        {diff > 0 ? '+' : ''}{diff.toFixed(0)}
                                                                    </span>
                                                                );
                                                            })()}
                                                            {features?.dealPriceAdjustments && group.item.isEditable && (
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        onSwapItem?.(
                                                                            cartItemKey,
                                                                            group.item.itemIndex,
                                                                            group.item.productTitle || group.item.title,
                                                                            group.item.stepPrice || 0
                                                                        );
                                                                    }}
                                                                    className="px-1.5 py-0.5 ml-1.5 text-[7px] font-black uppercase bg-primary/10 border border-primary/20 hover:bg-primary hover:text-black text-primary rounded cursor-pointer transition-all shrink-0"
                                                                >
                                                                    Swap
                                                                </button>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                            <div 
                                                className="flex items-center gap-2 mt-0.5 cursor-pointer"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setRateModalItem({ item, cartItemKey });
                                                }}
                                                title="Click to select Rate Mode"
                                            >
                                                {(() => {
                                                    const unitPrice = item.price + (item.subItems?.reduce((acc, s) => acc + s.price, 0) || 0);
                                                    const originalUnitPrice = (item.originalPrice !== undefined ? item.originalPrice : item.price) + (item.subItems?.reduce((acc, s) => acc + s.price, 0) || 0);
                                                    const hasItemDiscount = item.originalPrice !== undefined && item.originalPrice > item.price;
                                                    const totalPrice = unitPrice * item.quantity;
                                                    return (
                                                        <>
                                                            {hasItemDiscount && (
                                                                <p className="text-text-muted/40 line-through text-[8px] lg:text-[9px] font-mono">
                                                                    {originalUnitPrice.toFixed(0)}
                                                                </p>
                                                            )}
                                                            <p className={`font-black text-[8px] lg:text-[9px] font-mono ${hasItemDiscount ? 'text-primary' : 'text-text-muted/60'}`}>
                                                                {unitPrice.toFixed(0)}
                                                            </p>
                                                            {item.quantity > 1 && (
                                                                <p className="text-text-main font-black text-[9px] lg:text-[10px] border-l border-border-subtle pl-2 font-mono">
                                                                    {totalPrice.toFixed(0)}
                                                                </p>
                                                            )}
                                                            {item.priceMode && item.priceMode !== 'retail' && (
                                                                <span className={`px-1 py-0.2 text-[7px] font-black uppercase rounded ${
                                                                    item.priceMode === 'wholesale' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                                                                }`}>
                                                                    {item.priceMode === 'wholesale' ? 'WS' : 'Cost'}
                                                                </span>
                                                            )}
                                                        </>
                                                    );
                                                })()}
                                                {isBundle && (
                                                    <span className="text-[7.5px] lg:text-[9px] text-text-main font-black uppercase tracking-widest bg-surface-lighter px-1.5 py-0.5 rounded-full border border-border-subtle">
                                                        Bundle
                                                    </span>
                                                )}
                                                {canAddDiscount && features.cartItemDiscount && (
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onOpenItemDiscountModal?.(cartItemKey);
                                                        }}
                                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[8px] font-bold uppercase transition-all cursor-pointer ${
                                                            (item.cartDiscountValue && item.cartDiscountValue > 0)
                                                                ? 'bg-primary/20 text-primary border border-primary/30 shadow-sm'
                                                                : 'bg-surface-lighter text-text-muted hover:text-text-main hover:bg-surface-light border border-border-subtle'
                                                        }`}
                                                        title="Add/Edit Item Discount"
                                                    >
                                                        <Tag size={8} className="shrink-0" />
                                                        {(item.cartDiscountValue && item.cartDiscountValue > 0) ? (
                                                            item.cartDiscountType === 'percentage' ? `-${item.cartDiscountValue}%` : `-${item.cartDiscountValue} Off`
                                                        ) : (
                                                            'Discount'
                                                        )}
                                                    </button>
                                                )}

                                             </div>
                                        </div>
                                        <div className="flex items-center bg-surface-lighter p-1 lg:p-1 rounded-xl border border-border-subtle gap-1.5 lg:gap-3">
                                            <button
                                                onClick={() => canDecrease && updateQuantity(cartItemKey, -1)}
                                                disabled={Boolean(isPlacing || !canDecrease)}
                                                className={`size-6 lg:size-7 rounded-lg flex items-center justify-center transition-all cursor-pointer ${!canDecrease ? 'opacity-30 cursor-not-allowed text-text-muted' : 'border border-border-subtle bg-surface hover:border-primary text-text-muted hover:text-primary active:scale-95'}`}
                                            >
                                                <span className="text-sm font-black">-</span>
                                            </button>
                                            <span className="text-[10px] lg:text-xs font-black text-text-main w-4 lg:w-6 text-center font-mono">
                                                {item.quantity}
                                            </span>
                                            <button
                                                onClick={() => updateQuantity(cartItemKey, 1)}
                                                className="size-6 lg:size-7 rounded-lg flex items-center justify-center border border-border-subtle bg-surface hover:border-primary text-text-muted hover:text-primary active:scale-95 cursor-pointer"
                                            >
                                                <span className="text-sm font-black">+</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* [Sub-items Display with Expand/Collapse & Delete] */}
                                                                    {isBundle && (
                                        <div className={`mt-2 ml-10 space-y-1 overflow-hidden transition-all duration-300 ${isExpanded ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}>
                                            {groupSubItems(item.subItems || []).map((group) => {
                                                const subKey = `${cartItemKey}-${group.key}`;
                                                return (
                                                    <div key={group.key} className="flex justify-between items-center bg-surface-lighter p-1.5 px-2.5 rounded-lg border border-border-subtle/50 gap-2 group/sub">
                                                        <div 
                                                            className="flex-1 min-w-0 cursor-pointer"
                                                            onClick={() => setExpandedCompletedSubs(prev => ({ ...prev, [subKey]: !prev[subKey] }))}
                                                        >
                                                            <div className="flex items-center gap-2">
                                                                <div className="flex items-center gap-1.5 min-w-0">
                                                                    {group.quantity > 1 && (
                                                                        <span className="text-[9px] font-black text-primary shrink-0">
                                                                            {group.quantity}x
                                                                        </span>
                                                                    )}
                                                                    <span className={`text-[9px] font-bold text-text-main uppercase tracking-tight ${expandedCompletedSubs[subKey] ? '' : 'truncate'}`}>
                                                                        {group.item.title}
                                                                    </span>
                                                                </div>
                                                                <span className="text-[8px] font-mono text-text-muted shrink-0">+{group.item.price.toFixed(0)}</span>
                                                            </div>
                                                        </div>
                                                        <button 
                                                            onClick={() => onRemoveSubItem?.(cartItemKey, group.lastIndex)}
                                                            className="size-4 rounded-md bg-red-500/10 text-red-500 flex items-center justify-center hover:bg-red-500 hover:text-white transition-all cursor-pointer opacity-0 group-hover/sub:opacity-100 shrink-0"
                                                        >
                                                            <X size={8} />
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* Item Note Input */}
                                    {(stationConfig?.showItemNotes !== undefined ? stationConfig.showItemNotes : (!plan?.businessType || plan?.businessType === 'restaurant')) && (
                                        <div className="mt-2 ml-10">
                                            <input
                                                type="text"
                                                placeholder="Add item note (e.g. no onion, extra sauce)..."
                                                value={item.notes || item.instructions || ''}
                                                onChange={(e) => updateCartItemNote?.(cartItemKey, e.target.value)}
                                                className="w-full bg-surface-light border border-border-subtle/50 rounded-xl px-3 py-1.5 text-[10px] font-bold text-text-main outline-none focus:border-primary/50 transition-all placeholder:text-text-muted/30"
                                            />
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="p-3 lg:p-5 bg-surface-lighter border-t border-border-subtle space-y-1.5 lg:space-y-3">
                {/* General Order Note */}
                {(stationConfig?.showItemNotes !== undefined ? stationConfig.showItemNotes : (!plan?.businessType || plan?.businessType === 'restaurant')) && (
                    <div className="space-y-1 mb-2">
                        <label className="text-[8px] lg:text-[9.5px] font-black text-text-muted uppercase tracking-wider block">General Order Note</label>
                        <textarea
                            rows={1}
                            placeholder="Add note for the entire order..."
                            value={generalNote}
                            onChange={(e) => onChangeGeneralNote(e.target.value)}
                            className="w-full bg-surface-light border border-border-subtle rounded-xl px-3 py-2 text-[10px] lg:text-xs font-medium text-text-main outline-none focus:border-primary/50 transition-all placeholder:text-text-muted/30 resize-none custom-scrollbar"
                        />
                    </div>
                )}

                <div className="space-y-0.5 lg:space-y-1.5">
                    <div className="flex justify-between text-[8px] lg:text-[11px] text-text-main/70 font-bold uppercase tracking-wider">
                        <span>Subtotal</span>
                        <span className="text-text-main font-mono">{subtotal.toFixed(0)}</span>
                    </div>
                    {tax > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-main/70 font-bold uppercase tracking-wider mt-1 items-center">
                            <span className="flex items-center gap-1.5">
                                Tax ({taxPercentage}%)
                                {isManualTax && <span className="size-1 bg-primary rounded-full" />}
                            </span>
                            <span className="text-text-main font-mono">{tax.toFixed(0)}</span>
                        </div>
                    )}
                    {deliveryFee > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-main/70 font-bold uppercase tracking-wider mt-1 items-center">
                            <span className="flex items-center gap-1.5">
                                Delivery Fee
                                {isManualDelivery && <span className="size-1 bg-primary rounded-full" />}
                            </span>
                            <span className="text-text-main font-mono">{deliveryFee.toFixed(0)}</span>
                        </div>
                    )}
                    {packagingCharges > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-main/70 font-bold uppercase tracking-wider items-center">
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
                                id="cart-btn-paid"
                                onClick={() => {
                                    const nextPaid = !isPaid;
                                    setIsPaid(nextPaid);
                                    if (nextPaid && paymentMethod === 'ledger') setPaymentMethod('cash');
                                }}
                                className={`cart-footer-btn flex-1 py-2.5 px-3 rounded-xl border transition-all font-black uppercase text-[9px] tracking-[0.15em] flex items-center justify-center gap-2 cursor-pointer shadow-sm focus:ring-2 focus:ring-green-500/50 focus:outline-none ${isPaid
                                    ? 'bg-green-500/10 text-green-500 border-green-500/20 hover:bg-green-500/15'
                                    : 'bg-orange-500/10 text-orange-500 border-orange-500/20 hover:bg-orange-500/15'
                                    }`}
                            >
                                <div className={`size-1.5 rounded-full ${isPaid ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-orange-500'}`} />
                                {isPaid ? 'Paid' : 'Unpaid'}
                            </button>
                            <button
                                id="cart-btn-split"
                                onClick={() => {
                                    if (isPartial) {
                                        setIsPartial(false);
                                        setIsPaid(stationConfig?.defaultPaymentPaid ?? false);
                                    } else {
                                        setIsPartialModalOpen(true);
                                    }
                                }}
                                className={`cart-footer-btn flex-1 py-2.5 px-3 rounded-xl border transition-all font-black uppercase text-[9px] tracking-[0.15em] flex items-center justify-center gap-2 cursor-pointer shadow-sm focus:ring-2 focus:ring-primary focus:outline-none ${isPartial
                                    ? 'bg-primary text-black border-primary'
                                    : 'bg-surface-light text-text-muted border-border-subtle hover:border-primary/40'
                                    }`}
                            >
                                <div className={`size-1.5 rounded-full ${isPartial ? 'bg-black shadow-[0_0_8px_rgba(0,0,0,0.5)]' : 'bg-text-muted/30'}`} />
                                {isPartial ? 'Split' : 'Split'}
                            </button>
                            <button
                                id="cart-btn-adjust"
                                onClick={onOpenAdjustments}
                                className="cart-footer-btn flex-1 bg-surface-light border border-border-subtle hover:border-primary/40 text-text-main hover:text-primary py-2.5 px-3 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm group/adj focus:ring-2 focus:ring-primary focus:outline-none"
                            >
                                <Edit size={12} className="text-text-muted group-hover/adj:text-primary transition-colors" />
                                <span className="text-[9px] font-black uppercase tracking-widest">Adjust</span>
                            </button>
                        </div>

                        {plan?.allowedPermissions?.includes('staff') && !stationConfig?.hideAssignToMe && (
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
                                        id="cart-btn-payment"
                                        onClick={() => setIsPartialModalOpen(true)}
                                        className="cart-footer-btn w-full flex items-center justify-between p-[0.6rem] lg:p-2.5 h-full rounded-xl bg-primary/10 border border-primary/30 hover:bg-primary/15 transition-all group cursor-pointer focus:ring-2 focus:ring-primary focus:outline-none"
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
                                            id="cart-btn-payment"
                                            onClick={() => setIsPaymentMenuOpen(!isPaymentMenuOpen)}
                                            className={`cart-footer-btn w-full h-full flex items-center justify-between p-2 lg:p-2.5 rounded-xl border transition-all cursor-pointer focus:ring-2 focus:ring-primary focus:outline-none ${isPaymentMenuOpen ? 'border-primary ring-2 ring-primary/10' : 'bg-surface-light border-border-subtle hover:border-primary/30'}`}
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
                                            <div className="absolute bottom-full left-0 right-0 mb-2 bg-surface border border-border-subtle rounded-2xl shadow-2xl overflow-hidden z-[100] animate-in slide-in-from-bottom-2 duration-200">
                                                 <div className="p-1.5 bg-surface-light backdrop-blur-md">
                                                    {paymentMethods.map((m) => (
                                                        <button
                                                            key={m.id}
                                                            data-payment-id={m.id}
                                                            onClick={() => {
                                                                setPaymentMethod(m.id as any);
                                                                if (m.id === 'ledger') setIsPaid(false);
                                                                else setIsPaid(true);
                                                                setIsPaymentMenuOpen(false);
                                                                document.getElementById('cart-btn-payment')?.focus();
                                                            }}
                                                            className={`payment-option-btn w-full flex items-center justify-between p-3 rounded-xl transition-all mb-1 last:mb-0 group cursor-pointer focus:ring-2 focus:ring-primary focus:outline-none ${paymentMethod === m.id ? 'bg-primary/10 text-primary border border-primary/20' : 'hover:bg-surface-lighter text-text-main border border-transparent'}`}
                                                        >
                                                            <div className="flex items-center gap-3">
                                                                 <div className={`size-8 rounded-lg flex items-center justify-center transition-all ${paymentMethod === m.id ? 'bg-primary text-black' : 'bg-surface group-hover:bg-surface-light text-text-muted'}`}>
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
                                        id="cart-btn-status"
                                        type="button"
                                        onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
                                        className="cart-footer-btn w-full flex items-center justify-between px-3 py-2 lg:py-2.5 h-full rounded-xl border bg-dark/20 border-border-subtle hover:border-primary/30 text-[10px] lg:text-[11px] uppercase font-black transition-all cursor-pointer shadow-sm focus:ring-2 focus:ring-primary focus:outline-none"
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-text-main truncate">{currentStatusOption.label}</span>
                                        </div>
                                        <ChevronDown size={12} className={`text-text-muted transition-transform duration-300 ${isStatusDropdownOpen ? 'rotate-180' : ''}`} />
                                    </button>
 
                                    {isStatusDropdownOpen && (
                                        <>
                                            <div className="fixed inset-0 z-[110]" onClick={() => setIsStatusDropdownOpen(false)} />
                                            <div className="absolute bottom-full left-0 right-0 mb-2 bg-surface border border-border-subtle rounded-2xl shadow-2xl overflow-hidden z-[120] animate-in slide-in-from-bottom-2 duration-200">
                                                 <div className="p-1.5 bg-surface-light backdrop-blur-md max-h-[250px] overflow-y-auto no-scrollbar">
                                                    {statusOptions.map((opt) => (
                                                        <button
                                                            key={opt.id}
                                                            onClick={() => {
                                                                onUpdateOrderStatus(opt.id);
                                                                setIsStatusDropdownOpen(false);
                                                                document.getElementById('cart-btn-status')?.focus();
                                                            }}
                                                            className={`status-option-btn w-full flex items-center justify-between p-3 rounded-xl transition-all mb-1 last:mb-0 group cursor-pointer focus:ring-2 focus:ring-primary focus:outline-none ${originalOrderStatus === opt.id ? 'bg-primary/10 text-primary border border-primary/20' : 'hover:bg-surface-lighter text-text-main border border-transparent'}`}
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
                                id="cart-online-account-select"
                                value={onlineAccountId}
                                onChange={(e) => setOnlineAccountId(e.target.value)}
                                className="cart-footer-btn w-full bg-surface-light border border-border-subtle rounded-xl px-2 py-1.5 text-[10px] font-bold text-text-main outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-primary focus:outline-none transition-all uppercase appearance-none"
                                style={{
                                    backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${encodeURIComponent('rgb(107, 114, 128)')}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
                                    backgroundRepeat: 'no-repeat',
                                    backgroundPosition: 'right 0.5rem center',
                                    backgroundSize: '1em'
                                }}
                            >
                                <option value="" className="bg-surface text-text-main">Choose Account...</option>
                                {financeAccounts
                                    .filter(acc => acc.type === 'bank' || acc.type === 'cash')
                                    .map(acc => (
                                        <option key={acc.id} value={acc.id} className="bg-surface text-text-main">{acc.name}</option>
                                    ))}
                            </select>
                        </div>
                    )}
                </div>
 
                <div className="h-px bg-border-subtle my-1"></div>
                <div className="flex justify-between items-center py-1.5">
                    <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Grand Total</span>
                    <span className="text-xl lg:text-2xl font-black text-text-main font-mono tracking-tighter shadow-sm">{total.toFixed(0)}</span>
                </div>
                <button
                    id="cart-btn-place"
                    onClick={() => handlePlaceOrder()}
                    disabled={cart.length === 0 || isPlacing || (paymentMethod === 'card' && !isPartial && !onlineAccountId)}
                    className={`cart-footer-btn w-full py-3 lg:py-4 rounded-xl lg:rounded-2xl font-black uppercase tracking-[0.2em] text-[11px] lg:text-sm transition-all flex flex-col items-center justify-center gap-0.5 relative overflow-hidden group/btn focus:ring-4 focus:ring-primary focus:outline-none ${orderSuccess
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
                    const sum = Number(partialAmounts.cash) + Number(partialAmounts.card) + Number(partialAmounts.ledger);
                    setIsPartial(true);
                    setIsPaid(sum >= total);
                    setIsPartialModalOpen(false);
                }}
            />

            {/* Rate Selection Fixed Overlay Modal */}
            {rateModalItem && (
                <div 
                    className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in duration-150"
                    onClick={() => setRateModalItem(null)}
                >
                    <div 
                        className="bg-surface border border-border-subtle rounded-2xl max-w-xs w-full p-4 shadow-2xl space-y-3 relative animate-in zoom-in-95 duration-150 text-left"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-border-subtle/50 pb-2">
                            <div>
                                <h4 className="text-xs font-black uppercase text-text-main truncate max-w-[200px]">
                                    {rateModalItem.item.title}
                                </h4>
                                <p className="text-[10px] text-text-muted">Select Rate Mode to Apply</p>
                            </div>
                            <button
                                onClick={() => setRateModalItem(null)}
                                className="size-6 rounded-lg bg-surface-lighter hover:bg-red-500/10 hover:text-red-500 flex items-center justify-center text-text-muted text-xs cursor-pointer transition-colors"
                            >
                                &times;
                            </button>
                        </div>

                        {(() => {
                            const item = rateModalItem.item;
                            const rPrice = item.price;
                            const wPrice = item.wholesalePrice;
                            const cpPrice = item.companyPrice;
                            const cPrice = item.costPrice;
                            const hasWholesale = Boolean(wPrice && Number(wPrice) > 0);
                            const hasCompany = Boolean(cpPrice && Number(cpPrice) > 0);
                            const hasCost = Boolean(cPrice && Number(cPrice) > 0);
                            const currentMode = item.priceMode || 'retail';

                            const handleApply = (mode: 'retail' | 'wholesale' | 'cost' | 'company') => {
                                onUpdateItemPriceMode?.(rateModalItem.cartItemKey, mode);
                                setRateModalItem(null);
                            };

                            return (
                                <div className="space-y-2">
                                    {/* Retail Rate Option */}
                                    <button
                                        type="button"
                                        onClick={() => handleApply('retail')}
                                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between transition-all cursor-pointer ${
                                            currentMode === 'retail'
                                                ? 'bg-primary/10 border-primary text-primary shadow-sm font-bold'
                                                : 'bg-surface-lighter/50 border-border-subtle hover:border-primary/40 text-text-main'
                                        }`}
                                    >
                                        <div className="flex flex-col text-left">
                                            <span className="text-[10px] font-black uppercase">Retail Rate</span>
                                            <span className="text-[9px] text-text-muted">Standard price</span>
                                        </div>
                                        <span className="font-mono font-black text-sm">{rPrice.toFixed(0)}</span>
                                    </button>

                                    {/* Wholesale Rate Option */}
                                    <button
                                        type="button"
                                        disabled={!hasWholesale}
                                        onClick={() => hasWholesale && handleApply('wholesale')}
                                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between transition-all ${
                                            !hasWholesale
                                                ? 'opacity-35 cursor-not-allowed border-border-subtle/40 bg-surface-lighter/20 text-text-muted/50'
                                                : currentMode === 'wholesale'
                                                    ? 'bg-blue-500/10 border-blue-500 text-blue-400 shadow-sm font-bold cursor-pointer'
                                                    : 'bg-surface-lighter/50 border-border-subtle hover:border-blue-500/40 text-text-main cursor-pointer'
                                        }`}
                                    >
                                        <div className="flex flex-col text-left">
                                            <span className={`text-[10px] font-black uppercase ${hasWholesale ? 'text-blue-400' : 'text-text-muted/50'}`}>Wholesale Rate</span>
                                            <span className="text-[9px] text-text-muted">Bulk price</span>
                                        </div>
                                        <span className={`font-mono font-black text-sm ${hasWholesale ? 'text-blue-400' : 'text-text-muted/40'}`}>
                                            {hasWholesale ? Number(wPrice).toFixed(0) : '-'}
                                        </span>
                                    </button>

                                    {/* Company Rate Option */}
                                    <button
                                        type="button"
                                        disabled={!hasCompany}
                                        onClick={() => hasCompany && handleApply('company')}
                                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between transition-all ${
                                            !hasCompany
                                                ? 'opacity-35 cursor-not-allowed border-border-subtle/40 bg-surface-lighter/20 text-text-muted/50'
                                                : currentMode === 'company'
                                                    ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400 shadow-sm font-bold cursor-pointer'
                                                    : 'bg-surface-lighter/50 border-border-subtle hover:border-emerald-500/40 text-text-main cursor-pointer'
                                        }`}
                                    >
                                        <div className="flex flex-col text-left">
                                            <span className={`text-[10px] font-black uppercase ${hasCompany ? 'text-emerald-400' : 'text-text-muted/50'}`}>Company Rate</span>
                                            <span className="text-[9px] text-text-muted">Company rate</span>
                                        </div>
                                        <span className={`font-mono font-black text-sm ${hasCompany ? 'text-emerald-400' : 'text-text-muted/40'}`}>
                                            {hasCompany ? Number(cpPrice).toFixed(0) : '-'}
                                        </span>
                                    </button>

                                    {/* Purchase Cost Rate Option */}
                                    <button
                                        type="button"
                                        disabled={!hasCost}
                                        onClick={() => hasCost && handleApply('cost')}
                                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between transition-all ${
                                            !hasCost
                                                ? 'opacity-35 cursor-not-allowed border-border-subtle/40 bg-surface-lighter/20 text-text-muted/50'
                                                : currentMode === 'cost'
                                                    ? 'bg-purple-500/10 border-purple-500 text-purple-400 shadow-sm font-bold cursor-pointer'
                                                    : 'bg-surface-lighter/50 border-border-subtle hover:border-purple-500/40 text-text-main cursor-pointer'
                                        }`}
                                    >
                                        <div className="flex flex-col text-left">
                                            <span className={`text-[10px] font-black uppercase ${hasCost ? 'text-purple-400' : 'text-text-muted/50'}`}>Purchase Cost</span>
                                            <span className="text-[9px] text-text-muted">Cost price</span>
                                        </div>
                                        <span className={`font-mono font-black text-sm ${hasCost ? 'text-purple-300' : 'text-text-muted/40'}`}>
                                            {hasCost ? Number(cPrice).toFixed(0) : '-'}
                                        </span>
                                    </button>
                                </div>
                            );
                        })()}
                    </div>
                </div>
            )}
        </div>
    );
});

export default CartSection;
