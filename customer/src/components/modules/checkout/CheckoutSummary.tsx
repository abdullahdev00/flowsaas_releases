import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useCartStore } from '../../../store/useCartStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import OptimizedImage from '../../ui/OptimizedImage';
import type { DeliveryMethod } from '../../../pages/Checkout';
import { ShoppingCart, Gift, Wallet, ArrowRight } from 'lucide-react';

interface CheckoutSummaryProps {
    deliveryMethod: DeliveryMethod;
    paymentMethod: 'cash' | 'ledger' | 'online';
    onPlaceOrder: () => void;
    isProcessing: boolean;
}

export default function CheckoutSummary({ deliveryMethod, paymentMethod, onPlaceOrder, isProcessing }: CheckoutSummaryProps) {
    const navigate = useNavigate();
    const { items, getTotalPrice, updateQuantity, getDiscountAmount, appliedCoupon } = useCartStore();
    const { settings } = useSettingsStore();
    
    const [loadingStage, setLoadingStage] = useState(0);
    const loadingTexts = ["Validating...", "Preparing...", "Confirming..."];

    useEffect(() => {
        let interval: ReturnType<typeof setInterval>;
        if (isProcessing) {
            setLoadingStage(0);
            interval = setInterval(() => {
                setLoadingStage(prev => (prev < 2 ? prev + 1 : prev));
            }, 1200);
        } else {
            setLoadingStage(0);
        }
        return () => clearInterval(interval);
    }, [isProcessing]);

    const subtotal = getTotalPrice();
    const discount = getDiscountAmount();

    const deliveryFee = deliveryMethod === 'delivery'
        ? (settings?.freeDeliveryMinOrder && subtotal >= settings.freeDeliveryMinOrder ? 0 : (settings?.deliveryCharges || 0))
        : 0;

    const taxRate = (settings?.taxPercentage || 0) / 100;
    const discountedSubtotal = subtotal - discount;
    const tax = settings?.taxEnabled ? Math.max(0, discountedSubtotal * taxRate) : 0;

    // Service Charges & Packing Fees from settings
    const serviceCharges = settings?.serviceChargeEnabled
        ? (settings.serviceChargeAmount || (discountedSubtotal * (settings.serviceChargePercentage / 100)))
        : 0;
    const packingFee = settings?.packagingCharges || 0;

    const total = discountedSubtotal + deliveryFee + tax + serviceCharges + packingFee;

    if (items.length === 0) {
        return (
            <div className="sticky top-28 flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-dark/10 shadow-lg items-center justify-center py-12">
                <ShoppingCart size={60} className="text-muted mb-4" />
                <p className="text-muted font-bold tracking-widest uppercase text-sm">Cart is empty</p>
                <button
                    onClick={() => navigate('/menu')}
                    className="mt-4 text-primary font-black uppercase text-xs hover:underline"
                >
                    Back to Menu
                </button>
            </div>
        );
    }

    return (
        <div className="sticky top-28 flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-dark/10 shadow-lg">
            <div className="flex justify-between items-center border-b border-dark/5 pb-5">
                <h3 className="text-2xl font-bold text-main">Order Summary</h3>
                <button
                    onClick={() => navigate('/cart')}
                    className="text-primary text-sm font-bold hover:text-primary-light transition-colors tracking-wide uppercase cursor-pointer"
                >
                    Edit Cart
                </button>
            </div>

            <div className="flex flex-col gap-6 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                {items.map((item) => {
                    const cartItemId = item.selectedVariant ? `${item.id}-${item.selectedVariant.id}` : item.id;
                    return (
                        <div key={`${cartItemId}-${item.notes}`} className="flex gap-4 items-center group">
                            <div className="size-20 rounded-xl bg-darker overflow-hidden shrink-0 border border-dark/5 relative">
                                <div className="absolute inset-0 bg-black/5 group-hover:bg-transparent transition-all"></div>
                                <OptimizedImage className="w-full h-full object-cover" alt={item.title} src={item.imageUrl} />
                            </div>
                            <div className="flex-1">
                                <div className="flex justify-between items-start mb-1">
                                    <div className="flex flex-col">
                                        <h4 className="font-bold text-main text-base line-clamp-1">{item.title}</h4>
                                        {item.selectedVariant && (
                                            <span className="text-[9px] font-black text-primary uppercase tracking-widest">{item.selectedVariant.label}</span>
                                        )}
                                    </div>
                                    <span className="font-bold text-primary text-base">{(item.price * item.quantity).toFixed(0)}</span>
                                </div>
                                {item.notes && (
                                    <p className="text-xs text-muted mb-2 italic line-clamp-1">{item.notes}</p>
                                )}
                                <div className="flex items-center gap-3 mt-1">
                                    <button
                                        onClick={() => updateQuantity(cartItemId, item.quantity - 1)}
                                        className="size-7 rounded-lg flex items-center justify-center bg-darker border border-dark/10 hover:border-primary hover:text-primary text-main text-xs font-bold transition-all cursor-pointer"
                                    >
                                        -
                                    </button>
                                    <span className="text-sm font-medium text-main">{item.quantity}</span>
                                    <button
                                        onClick={() => updateQuantity(cartItemId, item.quantity + 1)}
                                        className="size-7 rounded-lg flex items-center justify-center bg-darker border border-dark/10 hover:border-primary hover:text-primary text-main text-xs font-bold transition-all cursor-pointer"
                                    >
                                        +
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="flex flex-col gap-4 pt-6 border-t border-dark/10 text-sm text-body">
                <div className="flex justify-between">
                    <span className="text-muted">Subtotal</span>
                    <span className="font-bold text-main">{subtotal.toFixed(0)}</span>
                </div>

                {deliveryMethod === 'delivery' && (
                    <div className="flex justify-between">
                        <span className="text-muted">Delivery Fee</span>
                        <span className="font-bold text-main">
                            {deliveryFee > 0 ? deliveryFee.toFixed(0) : 'FREE'}
                        </span>
                    </div>
                )}

                {discount > 0 && (
                    <div className="flex justify-between text-primary font-bold">
                        <span>Discount ({appliedCoupon?.code})</span>
                        <span className="font-mono">-{discount.toFixed(0)}</span>
                    </div>
                )}

                {appliedCoupon?.type === 'free_item' && appliedCoupon.freeItems && appliedCoupon.freeItems.length > 0 && (
                    <div className="flex flex-col gap-2 bg-green-400/5 p-3 rounded-lg border border-green-400/10">
                        <div className="flex justify-between items-center text-green-400 text-[10px] font-black uppercase tracking-widest border-b border-green-400/10 pb-1.5 mb-1">
                            <span>Free Gifts Included ({appliedCoupon.freeItems.length})</span>
                            <Gift size={12} />
                        </div>
                        <div className="space-y-1">
                            {appliedCoupon.freeItems.map((gift: any, idx: number) => (
                                <div key={idx} className="flex justify-between items-center text-[11px] text-green-300 font-bold opacity-80">
                                    <span>• {gift.title} {gift.variantLabel ? `(${gift.variantLabel})` : ''}</span>
                                    <span className="text-[9px] uppercase">Gift</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {(settings?.taxEnabled || tax > 0) && (
                    <div className="flex justify-between">
                        <span className="text-muted">Tax ({settings?.taxPercentage || 0}%)</span>
                        <span className="font-bold text-main">{tax.toFixed(0)}</span>
                    </div>
                )}

                {serviceCharges > 0 && (
                    <div className="flex justify-between">
                        <span className="text-muted">Service Charges</span>
                        <span className="font-bold text-main">{serviceCharges.toFixed(0)}</span>
                    </div>
                )}

                {packingFee > 0 && (
                    <div className="flex justify-between">
                        <span className="text-muted">Packing Fee</span>
                        <span className="font-bold text-main">{packingFee.toFixed(0)}</span>
                    </div>
                )}

                <div className="flex justify-between mt-4 pt-5 border-t border-dashed border-dark/20">
                    <span className="text-xl font-bold text-main">Total</span>
                    <span className="text-2xl font-black text-primary">{total.toFixed(0)}</span>
                </div>

                {/* Payment Notice */}
                {(() => {
                    const timing = deliveryMethod === 'delivery' ? settings?.paymentTiming?.delivery :
                        deliveryMethod === 'pickup' ? settings?.paymentTiming?.pickup :
                            settings?.paymentTiming?.dineIn;

                    if (timing === 'before' || paymentMethod === 'online') {
                        return (
                            <div className="flex items-start gap-3 p-3 bg-primary/10 rounded-xl border border-primary/20 mt-2">
                                <Wallet size={16} className="text-primary mt-0.5" />
                                <div className="flex flex-col gap-0.5">
                                    <p className="text-[10px] font-black uppercase text-primary tracking-widest leading-tight">
                                        {paymentMethod === 'online' ? 'Counter Payment Info' : 'Advance Payment Required'}
                                    </p>
                                    <p className="text-[9px] text-muted leading-tight">
                                        {paymentMethod === 'online'
                                            ? 'Please pay at the counter using your app or card after placing order.'
                                            : `For ${deliveryMethod}, you need to pay before placing the order.`}
                                    </p>
                                </div>
                            </div>
                        );
                    }
                    return null;
                })()}
            </div>

            <button
                onClick={onPlaceOrder}
                disabled={isProcessing}
                className={`w-full h-14 bg-primary hover:bg-primary-light rounded-xl text-white font-bold text-lg shadow-sm transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-3 group mt-2 cursor-pointer ${isProcessing ? 'opacity-70 cursor-wait' : ''}`}
            >
                {isProcessing ? (
                    <>
                        <div className="size-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        <span className="uppercase tracking-widest font-bold min-w-[120px] text-left">{loadingTexts[loadingStage]}</span>
                    </>
                ) : (
                    <>
                        <span className="uppercase tracking-widest font-bold">
                            {(deliveryMethod === 'delivery' ? settings?.paymentTiming?.delivery :
                                deliveryMethod === 'pickup' ? settings?.paymentTiming?.pickup :
                                    settings?.paymentTiming?.dineIn) === 'before' ? 'Pay & Place Order' : 'Place Order'}
                        </span>
                        <ArrowRight className="group-hover:translate-x-1 transition-transform" />
                    </>
                )}
            </button>

            <p className="text-xs text-center text-muted mt-[-5px]">
                By placing your order, you agree to our <a className="text-muted underline hover:text-primary" href="#">Terms of Service</a> and confirm your data is correct.
            </p>
        </div>
    );
}
