import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../../lib/firebase';
import { collection, query, where, getDocs, doc, getDoc, setDoc, serverTimestamp, increment } from 'firebase/firestore';
import { useCartStore } from '../../../store/useCartStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { useSettingsStore } from '../../../store/useSettingsStore';

export default function OrderSummary() {
    const { items, getTotalPrice, getDiscountAmount, appliedCoupon, applyCoupon, removeCoupon } = useCartStore();
    const { user } = useAuthStore();
    const { settings } = useSettingsStore();
    const [promoInput, setPromoInput] = useState('');
    const [promoError, setPromoError] = useState('');
    const [isValidating, setIsValidating] = useState(false);
    const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);

    // Initial load of security data
    useEffect(() => {
        if (!user || settings === null) return;

        const checkSecurity = async () => {
            const limit = settings.promoAttemptsLimit || 5;
            const cached = localStorage.getItem(`promo_attempts_${user.uid}`);
            if (cached) {
                const { count, expiry } = JSON.parse(cached);
                if (Date.now() < expiry) {
                    setRemainingAttempts(Math.max(0, limit - count));
                }
            }

            // Then sync with Firestore
            const securityRef = doc(db, 'promo_security', user.uid);
            const securityDoc = await getDoc(securityRef);
            if (securityDoc.exists()) {
                const data = securityDoc.data();
                const lastAttempt = data.lastAttemptAt?.toDate() || new Date(0);
                const hoursSinceLast = (Date.now() - lastAttempt.getTime()) / (1000 * 60 * 60);

                const limit = settings?.promoAttemptsLimit || 5;
                if (hoursSinceLast >= 24) {
                    setRemainingAttempts(limit);
                    localStorage.removeItem(`promo_attempts_${user.uid}`);
                } else {
                    const attemptsLeft = Math.max(0, limit - data.failedAttempts);
                    setRemainingAttempts(attemptsLeft);
                    // Update cache
                    localStorage.setItem(`promo_attempts_${user.uid}`, JSON.stringify({
                        count: data.failedAttempts,
                        expiry: lastAttempt.getTime() + (24 * 60 * 60 * 1000)
                    }));
                }
            } else {
                setRemainingAttempts(settings?.promoAttemptsLimit || 5);
            }
        };

        checkSecurity();
    }, [user, settings]);

    const subtotal = getTotalPrice();
    const discount = getDiscountAmount();

    // Calculate values using settings
    const discountedSubtotal = subtotal - discount;
    const tax = Math.max(0, discountedSubtotal * (settings?.taxEnabled ? ((settings?.taxPercentage || 0) / 100) : 0));

    // Service Charges & Packing Fees from settings
    const serviceCharges = settings?.serviceChargeEnabled
        ? (settings.serviceChargeAmount || (discountedSubtotal * (settings.serviceChargePercentage / 100)))
        : 0;
    const packingFee = settings?.packagingCharges || 0;

    const deliveryFee = (settings?.freeDeliveryMinOrder && subtotal >= settings.freeDeliveryMinOrder) ? 0 : (settings?.deliveryCharges || 0);
    const total = discountedSubtotal + tax + deliveryFee + serviceCharges + packingFee;
    const totalItems = items.reduce((acc: number, item: any) => acc + item.quantity, 0);

    const handleApplyPromo = async () => {
        if (!promoInput.trim()) return;
        if (!user) {
            setPromoError('Login to apply promo.');
            return;
        }

        setPromoError('');
        setIsValidating(true);

        try {
            // Security Check: Rate Limiting
            const securityRef = doc(db, 'promo_security', user.uid);
            const securityDoc = await getDoc(securityRef);

            if (securityDoc.exists()) {
                const data = securityDoc.data();
                const lastAttempt = data.lastAttemptAt?.toDate() || new Date(0);
                const hoursSinceLast = (Date.now() - lastAttempt.getTime()) / (1000 * 60 * 60);
                const limit = settings?.promoAttemptsLimit || 5;

                if (data.failedAttempts >= limit && hoursSinceLast < 24) {
                    const remainingHours = Math.ceil(24 - hoursSinceLast);
                    setPromoError(`Blocked for ${remainingHours}h due to many failed attempts.`);
                    setRemainingAttempts(0);
                    setIsValidating(false);
                    return;
                }

                // Reset counter if more than 24h passed
                if (hoursSinceLast >= 24 && data.failedAttempts > 0) {
                    await setDoc(securityRef, { failedAttempts: 0 }, { merge: true });
                    setRemainingAttempts(limit);
                }
            }

            const q = query(
                collection(db, 'coupons'),
                where('code', '==', promoInput.trim().toUpperCase()),
                where('isActive', '==', true)
            );

            const querySnapshot = await getDocs(q);

            if (querySnapshot.empty) {
                // Log failed attempt in Firestore
                await setDoc(securityRef, {
                    failedAttempts: increment(1),
                    lastAttemptAt: serverTimestamp(),
                    lastAttemptCode: promoInput.trim().toUpperCase()
                }, { merge: true });

                // Update Local UI and Cache
                const limit = settings?.promoAttemptsLimit || 5;

                // Get fresh state instead of relying on state variable which might be stale
                const currentRemaining = remainingAttempts ?? limit;
                const newAttempts = Math.max(0, currentRemaining - 1);

                setRemainingAttempts(newAttempts);
                localStorage.setItem(`promo_attempts_${user.uid}`, JSON.stringify({
                    count: limit - newAttempts,
                    expiry: Date.now() + (24 * 60 * 60 * 1000)
                }));

                setPromoError(newAttempts === 0
                    ? 'Account locked for 24h. Too many attempts.'
                    : `Invalid code. ${newAttempts} ${newAttempts === 1 ? 'attempt' : 'attempts'} remaining.`);
                setIsValidating(false);
                return;
            }

            const couponData = { id: querySnapshot.docs[0].id, ...querySnapshot.docs[0].data() } as any;

            // Validation
            if (subtotal < couponData.minOrderAmount) {
                setPromoError(`Min order ${couponData.minOrderAmount} required.`);
            } else if (couponData.usedCount >= couponData.usageLimit) {
                setPromoError('Coupon limit reached.');
            } else {
                applyCoupon(couponData);
                setPromoInput('');
            }
        } catch (err) {
            console.error(err);
            setPromoError('Failed to validate coupon.');
        } finally {
            setIsValidating(false);
        }
    };

    return (
        <div className="bg-surface p-6 sm:p-8 rounded-3xl border border-dark/10 sticky top-32 shadow-xl">
            <h3 className="text-2xl font-black text-main mb-6">Order Summary</h3>

            <div className="space-y-4 mb-8">
                <div className="flex justify-between items-center text-muted">
                    <span>Subtotal ({totalItems} items)</span>
                    <span className="text-main font-bold">{subtotal.toFixed(2)}</span>
                </div>
                {(settings?.taxEnabled || tax > 0) && (
                    <div className="flex justify-between items-center text-muted">
                        <span>Taxes ({settings?.taxPercentage || 0}%)</span>
                        <span className="text-main font-bold">{tax.toFixed(2)}</span>
                    </div>
                )}

                <div className="flex justify-between items-center text-muted">
                    <span>Est. Delivery Fee</span>
                    <span className={deliveryFee === 0 ? "text-primary font-bold" : "text-main font-bold"}>
                        {deliveryFee === 0 ? 'Free' : deliveryFee.toFixed(2)}
                    </span>
                </div>

                {serviceCharges > 0 && (
                    <div className="flex justify-between items-center text-muted">
                        <span>Service Charges</span>
                        <span className="text-main font-bold">{serviceCharges.toFixed(2)}</span>
                    </div>
                )}
                {packingFee > 0 && (
                    <div className="flex justify-between items-center text-muted">
                        <span>Packing Fee</span>
                        <span className="text-main font-bold">{packingFee.toFixed(2)}</span>
                    </div>
                )}
            </div>

            {appliedCoupon ? (
                <div className="mb-8 p-4 bg-primary/10 border border-primary/20 rounded-2xl flex items-center justify-between group animate-in slide-in-from-top-1 shadow-sm">
                    <div className="flex items-center gap-3">
                        <div className="size-8 rounded-full bg-primary text-white flex items-center justify-center shadow-sm">
                            <span className="material-symbols-outlined text-[18px] font-black">confirmation_number</span>
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-primary uppercase tracking-widest">{appliedCoupon.code}</p>
                            <p className="text-xs text-main font-bold">
                                {appliedCoupon.type === 'percentage' ? `${appliedCoupon.value}% OFF` :
                                    appliedCoupon.type === 'fixed' ? `${appliedCoupon.value} OFF` :
                                        `${appliedCoupon.freeItems?.length || 1} Free Gifts Added`}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={removeCoupon}
                        className="p-2 text-muted hover:text-danger transition-colors cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-lg">close</span>
                    </button>
                </div>
            ) : (
                <div className="mb-8 space-y-2">
                    <div className="relative">
                        <input
                            disabled={remainingAttempts === 0}
                            className={`w-full bg-darker border rounded-full py-3.5 pl-5 pr-12 text-main placeholder-muted focus:ring-0 transition-all outline-none text-sm ${(promoError || remainingAttempts === 0) ? 'border-danger/50 focus:border-danger' : 'border-dark/10 focus:border-primary'
                                } ${remainingAttempts === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
                            placeholder={remainingAttempts === 0 ? "Blocked for 24h" : "Promo Code"}
                            type="text"
                            value={promoInput}
                            onChange={(e) => setPromoInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleApplyPromo()}
                        />
                        <button
                            disabled={isValidating || remainingAttempts === 0}
                            onClick={handleApplyPromo}
                            className={`absolute right-2 top-1.5 bottom-1.5 px-4 bg-primary text-white text-[10px] font-black tracking-widest rounded-full transition-colors flex items-center gap-2 ${remainingAttempts === 0 ? 'opacity-50 cursor-not-allowed grayscale' : 'cursor-pointer hover:bg-primary-light'}`}
                        >
                            {isValidating ? (
                                <div className="size-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                            ) : remainingAttempts === 0 ? (
                                <span className="material-symbols-outlined text-sm">lock</span>
                            ) : 'APPLY'}
                        </button>
                    </div>
                    <div className="flex justify-between items-center px-4">
                        {promoError ? (
                            <p className="text-danger text-[10px] font-bold animate-in fade-in slide-in-from-top-1">{promoError}</p>
                        ) : (
                            <p className="text-muted text-[9px] font-bold uppercase tracking-widest">
                                Max {settings?.promoAttemptsLimit || 5} attempts allowed
                            </p>
                        )}
                        {remainingAttempts !== null && remainingAttempts < (settings?.promoAttemptsLimit || 5) && !appliedCoupon && !promoError && (
                            <span className="text-[9px] font-bold text-primary uppercase tracking-widest animate-pulse">
                                {remainingAttempts} {remainingAttempts === 1 ? 'attempt' : 'attempts'} left
                            </span>
                        )}
                    </div>
                </div>
            )}

            {discount > 0 && (
                <div className="flex justify-between items-center text-primary mb-4 animate-in slide-in-from-right-1">
                    <span className="text-sm font-bold uppercase tracking-wider">Discount</span>
                    <span className="text-lg font-black font-mono">-{discount.toFixed(2)}</span>
                </div>
            )}

            {appliedCoupon?.type === 'free_item' && appliedCoupon.freeItems && (
                <div className="flex flex-col gap-1 text-success mb-4 animate-in slide-in-from-right-1 bg-success/5 p-3 rounded-xl border border-success/10">
                    <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Complimentary Gifts</span>
                    {appliedCoupon.freeItems.map((gift: any, idx: number) => (
                        <div key={idx} className="flex justify-between items-center text-xs font-bold font-mono">
                            <span className="truncate">{gift.title} {gift.variantLabel ? `(${gift.variantLabel})` : ''}</span>
                            <span className="shrink-0 ml-4 font-black">0.00</span>
                        </div>
                    ))}
                </div>
            )}

            <div className="h-px bg-dark/5 w-full mb-6"></div>

            <div className="flex justify-between items-end mb-8">
                <span className="text-main font-bold text-lg">Total</span>
                <div className="flex flex-col items-end">
                    <span className="text-3xl font-black text-primary leading-none">{total.toFixed(2)}</span>
                </div>
            </div>

            <Link
                to="/checkout"
                className={`flex flex-col items-center justify-center w-full min-h-[56px] py-3 rounded-full bg-primary hover:bg-primary-light text-white font-extrabold text-lg shadow-primary/20 transition-all transform hover:scale-[1.02] mb-4 cursor-pointer ${items.length === 0 || (settings && !settings.isOpen) || (settings && subtotal < settings.minimumOrderAmount) ? 'opacity-50 pointer-events-none grayscale' : ''}`}
            >
                {settings && !settings.isOpen ? 'Store Closed' :
                    settings && subtotal < settings.minimumOrderAmount ? `Min Order ${settings.minimumOrderAmount}` :
                        'Proceed to Checkout'}
            </Link>

            <div className="flex items-center justify-center gap-2 mb-6">
                <span className="material-symbols-outlined text-muted text-sm">lock</span>
                <span className="text-xs text-muted font-medium">Secure 256-bit SSL Encrypted Checkout</span>
            </div>

            <Link to="/menu" className="block w-full text-center text-muted hover:text-primary text-sm font-bold uppercase tracking-widest transition-colors py-2 border border-transparent hover:border-dark/5 rounded-full">
                <span className="material-symbols-outlined align-middle text-lg mr-1">arrow_back</span> Continue Shopping
            </Link>
        </div>
    );
}
