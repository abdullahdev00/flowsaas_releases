import type { FC } from 'react';
import {
    Edit,
    ShoppingCart,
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
    predictedOrderNumber?: string;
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
    onOpenPrintSettings,
    predictedOrderNumber
}) => {
    return (
        <div className="flex flex-col h-full">
            <div className="p-2 lg:p-7 border-b border-border-subtle bg-gradient-to-b from-primary/5 to-transparent">
                <div className="flex items-center justify-between mb-1.5">
                    <h3 className="text-text-main font-black uppercase tracking-widest flex items-center gap-1.5 text-[8.5px] lg:text-sm">
                        <span className="p-1 rounded-lg bg-primary/10 text-primary">
                            {isEditing ? (
                                <Edit className="block w-[13px] h-[13px] lg:w-4 lg:h-4" />
                            ) : (
                                <ShoppingCart className="block w-[13px] h-[13px] lg:w-4 lg:h-4" />
                            )}
                        </span>
                        {isEditing ? 'Updating Order' : 'Active Order'}
                    </h3>
                    <div className="flex items-center gap-2 lg:gap-3">
                        {cart.length > 0 && (
                            <button
                                onClick={() => setCart([])}
                                title="Clear Cart"
                                className="size-9 lg:size-11 rounded-2xl border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center cursor-pointer shadow-lg shadow-red-500/5 active:scale-95 bg-red-500/5 group/clear"
                            >
                                <Trash2 className="w-4 h-4 lg:w-5 lg:h-5 group-hover/clear:rotate-12 transition-transform" />
                            </button>
                        )}
                        <button
                            onClick={onOpenPrintSettings}
                            title="Print Settings"
                            className="size-9 lg:size-11 rounded-2xl border border-border-subtle text-text-muted hover:text-text-main hover:border-primary/40 transition-all flex items-center justify-center cursor-pointer shadow-lg shadow-black/5 active:scale-95 bg-surface-light group/sets"
                        >
                            <Settings className="w-4 h-4 lg:w-5 lg:h-5 group-hover/sets:rotate-90 transition-transform duration-500" />
                        </button>
                    </div>

                </div>

                {/* Order Type Badge */}
                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-primary/5 border border-primary/20">
                    <span className="text-primary">
                        {orderType === 'dine_in' ? (
                            <Utensils className="w-2.5 h-2.5" />
                        ) : orderType === 'pickup' ? (
                            <ShoppingBag className="w-2.5 h-2.5" />
                        ) : (
                            <Bike className="w-2.5 h-2.5" />
                        )}
                    </span>
                    <span className="text-[7px] font-black text-primary uppercase tracking-widest">{orderType.replace('_', ' ')}</span>
                    {orderType === 'dine_in' && tableNumber && (
                        <span className="ml-1 pl-1 border-l border-primary/20 text-text-main font-bold text-[7px]">T-{tableNumber}</span>
                    )}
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
                    <div className="flex justify-between text-[7.5px] lg:text-[11px] text-text-muted font-bold uppercase tracking-wider">
                        <span>Tax ({taxPercentage}%)</span>
                        <span className="text-text-main font-mono">Rs. {tax.toFixed(0)}</span>
                    </div>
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
                        <>
                            <span>{isEditing ? "SAVE UPDATED ORDER" : "PLACE & PRINT"}</span>
                            {!isEditing && predictedOrderNumber && (
                                <span className="text-[7px] lg:text-[9px] opacity-60 font-bold tracking-widest">NEXT: #{predictedOrderNumber}</span>
                            )}
                        </>
                    )}
                </button>
            </div>
        </div>
    );
};

export default CartSection;
