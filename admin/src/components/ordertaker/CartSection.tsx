import type { FC } from 'react';
import {
    Edit,
    Trash2,
    Settings,
    Utensils,
    ShoppingBag,
    Bike,
    ScrollText
} from 'lucide-react';
import type { CartItem, OrderType } from './types';

interface CartSectionProps {
    cart: CartItem[];
    setCart: (cart: CartItem[]) => void;
    updateQuantity: (cartItemKey: string, delta: number) => void;
    addToCart: (item: any, variant?: any) => void;
    orderType: OrderType;
    tableNumber: string;
    subtotal: number;
    tax: number;
    taxPercentage: number;
    deliveryFee: number;
    packagingCharges: number;
    total: number;
    handlePlaceOrder: () => void;
    isPlacing: boolean;
    orderSuccess: boolean;
    isPaid: boolean;
    setIsPaid: (val: boolean) => void;
    isEditing?: boolean;
    onOpenPrintSettings: () => void;
}

const CartSection: FC<CartSectionProps> = ({
    cart,
    setCart,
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
    isEditing,
    onOpenPrintSettings
}) => {
    return (
        <div className="flex flex-col h-full">
            <div className="p-3 lg:p-4 border-b border-border-subtle bg-gradient-to-b from-primary/5 to-transparent flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 min-w-0">
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary/10 border border-primary/20 shrink-0 shadow-lg shadow-primary/5">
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
                    {isEditing && (
                        <div className="flex items-center gap-1.5 px-2 py-1 bg-orange-500/10 border border-orange-500/20 rounded-lg animate-pulse">
                            <Edit className="w-2.5 h-2.5 text-orange-500" />
                            <span className="text-[8px] font-black text-orange-500 uppercase tracking-tighter">Editing</span>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2 lg:gap-3 shrink-0">
                    {cart.length > 0 && (
                        <button
                            onClick={() => setCart([])}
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
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 lg:p-6 space-y-1.5 lg:space-y-4 custom-scrollbar text-text-main">
                {cart.length === 0 ? (
                    <div className="h-full min-h-[150px] lg:min-h-[250px] flex flex-col items-center justify-center text-text-muted space-y-2 opacity-50">
                        <ScrollText className="w-8 h-8 lg:w-12 lg:h-12 text-text-muted" />
                        <div className="text-center px-4">
                            <p className="text-[6px] lg:text-[8px] font-black uppercase tracking-[0.2em] text-text-muted">Ready to take order</p>
                        </div>
                    </div>
                ) : (
                    cart.map(item => {
                        const cartItemKey = item.selectedVariant ? `${item.id}-${item.selectedVariant.id}` : item.id;
                        return (
                            <div key={cartItemKey} className="group flex gap-1.5 lg:gap-4 items-center animate-in slide-in-from-right-4">
                                <div className="size-7 lg:size-12 rounded overflow-hidden border border-border-subtle shrink-0">
                                    <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h5 className="text-text-main font-bold text-[8.5px] lg:text-xs truncate uppercase leading-none mb-0.5">
                                        {item.title} {item.selectedVariant && <span className="text-primary/70 text-[7px] lg:text-[9px]">({item.selectedVariant.label})</span>}
                                    </h5>
                                    <p className="text-primary font-black text-[7px] lg:text-[10px]">Rs. {item.price.toFixed(0)}</p>
                                </div>
                                <div className="flex items-center bg-surface-lighter p-1 lg:p-1.5 rounded-lg border border-border-subtle gap-1 lg:gap-2">
                                    <button
                                        onClick={() => updateQuantity(cartItemKey, -1)}
                                        className="size-5 lg:size-8 rounded-lg flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all text-xs lg:text-lg cursor-pointer font-black"
                                    >
                                        -
                                    </button>
                                    <input
                                        type="number"
                                        value={item.quantity}
                                        onChange={(e) => {
                                            const val = parseInt(e.target.value);
                                            if (!isNaN(val)) {
                                                updateQuantity(cartItemKey, val - item.quantity);
                                            }
                                        }}
                                        className="text-[10px] lg:text-sm font-black text-text-main w-6 lg:w-12 text-center bg-transparent border-none outline-none focus:ring-1 focus:ring-primary/20 rounded font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        min="1"
                                    />
                                    <button
                                        onClick={() => addToCart(item, item.selectedVariant)}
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

            <div className="p-2 lg:p-8 bg-surface-lighter border-t border-border-subtle space-y-2.5 lg:space-y-6">
                <div className="space-y-1 lg:space-y-3">
                    <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-muted font-bold uppercase tracking-wider">
                        <span>Subtotal</span>
                        <span className="text-text-main font-mono">Rs. {subtotal.toFixed(0)}</span>
                    </div>
                    {tax > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-muted font-bold uppercase tracking-wider">
                            <span>Tax ({taxPercentage}%)</span>
                            <span className="text-text-main font-mono">Rs. {tax.toFixed(0)}</span>
                        </div>
                    )}
                    {deliveryFee > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-muted font-bold uppercase tracking-wider">
                            <span>Delivery Fee</span>
                            <span className="text-text-main font-mono">Rs. {deliveryFee.toFixed(0)}</span>
                        </div>
                    )}
                    {packagingCharges > 0 && (
                        <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-muted font-bold uppercase tracking-wider">
                            <span>Packaging</span>
                            <span className="text-text-main font-mono">Rs. {packagingCharges.toFixed(0)}</span>
                        </div>
                    )}
                    <div className="flex justify-between items-center py-2 px-1 bg-surface rounded-lg border border-border-subtle">
                        <div className="flex flex-col">
                            <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest leading-none mb-1">Payment Status</span>
                            <span className={`text-[8px] font-black uppercase tracking-widest leading-none ${isPaid ? 'text-green-500' : 'text-orange-500'}`}>
                                {isPaid ? 'Paid / Settled' : 'Unpaid / Cash on Delivery'}
                            </span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer group">
                            <input
                                type="checkbox"
                                checked={isPaid}
                                onChange={(e) => setIsPaid(e.target.checked)}
                                className="sr-only peer"
                            />
                            <div className="w-8 h-4 bg-surface-light rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-gray-400 after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-green-500 peer-checked:after:bg-white border border-border-subtle"></div>
                        </label>
                    </div>

                    <div className="h-px bg-border-subtle my-0.5 lg:my-2"></div>
                    <div className="flex justify-between items-end leading-none">
                        <div>
                            <span className="text-text-muted font-bold uppercase tracking-widest text-[6px] lg:text-[9px]">Total</span>
                            <p className="text-primary font-black uppercase tracking-tighter text-[7.5px] lg:text-xs">Payable</p>
                        </div>
                        <span className="text-sm lg:text-3xl font-black text-text-main font-mono tracking-tighter">Rs. {total.toFixed(0)}</span>
                    </div>
                </div>

                <button
                    onClick={handlePlaceOrder}
                    disabled={cart.length === 0 || isPlacing}
                    className={`w-full py-3 lg:py-5 rounded-xl lg:rounded-2xl font-black uppercase tracking-[0.2em] text-[10px] lg:text-sm transition-all flex flex-col items-center justify-center gap-0.5 relative overflow-hidden group/btn ${orderSuccess
                        ? 'bg-green-500 text-white'
                        : 'bg-primary text-black hover:scale-[1.02] shadow-[0_10px_30px_rgba(212,175,55,0.2)] active:scale-95'
                        } disabled:opacity-30 cursor-pointer`}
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
        </div>
    );
};

export default CartSection;
