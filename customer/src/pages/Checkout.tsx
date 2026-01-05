import { useState, useEffect } from 'react';
import { collection, addDoc, serverTimestamp, doc, updateDoc, setDoc, increment, query, where, getDocs, getDoc, limit, runTransaction } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import ProgressBar from '../components/modules/checkout/ProgressBar';
import CheckoutForm from '../components/modules/checkout/CheckoutForm';
import CheckoutSummary from '../components/modules/checkout/CheckoutSummary';
import OrderSuccess from '../components/modules/checkout/OrderSuccess';
import { useUserProfileStore } from '../store/useUserProfileStore';
import { useCartStore } from '../store/useCartStore';
import { useOrderStore } from '../store/useOrderStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { updateAnalyticsVault } from '../utils/analytics_vault';

export type DeliveryMethod = 'delivery' | 'pickup' | 'dine-in' | 'kiosk';

export default function Checkout() {
    const { profile, updateProfile } = useUserProfileStore();
    const { items, clearCart, getTotalPrice, getDiscountAmount, appliedCoupon, tableNumber, isCounterOrder } = useCartStore();
    const addOrder = useOrderStore(state => state.addOrder);
    const { settings } = useSettingsStore();

    const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>(
        isCounterOrder ? 'pickup' : (tableNumber ? 'dine-in' : 'delivery')
    );
    const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isOrderSuccess, setIsOrderSuccess] = useState(false);
    const [lastOrderId, setLastOrderId] = useState('');
    const [lastOrderNumber, setLastOrderNumber] = useState('');
    const [confirmedTableNumber, setConfirmedTableNumber] = useState<string | null>(null);

    useEffect(() => {
        if (tableNumber) {
            if (isCounterOrder) {
                setDeliveryMethod('pickup');
            } else {
                setDeliveryMethod('dine-in');
            }
        }
    }, [tableNumber, isCounterOrder]);

    const [formData, setFormData] = useState({
        fullName: '',
        phoneNumber: '',
        whatsappNumber: '',
        address: '',
        deliveryInstructions: ''
    });

    const hasBaseInfo = !!(profile?.displayName && profile?.phoneNumber && profile?.whatsappNumber);
    const hasAddresses = !!(profile?.addresses && profile.addresses.length > 0);
    const showInputs = !hasBaseInfo || (deliveryMethod === 'delivery' && (!hasAddresses || selectedAddressId === null));

    // Initialize form data from profile
    useEffect(() => {
        if (profile) {
            setFormData(prev => ({
                ...prev,
                fullName: profile.displayName || '',
                phoneNumber: profile.phoneNumber || '',
                whatsappNumber: profile.whatsappNumber || '',
            }));

            if (profile.addresses && profile.addresses.length > 0) {
                setSelectedAddressId(profile.addresses[0].id);
            }
        }
    }, [profile]);

    const handlePlaceOrder = async () => {
        if (!profile) {
            alert("Please login to place an order");
            return;
        }

        if (items.length === 0) {
            alert("Your cart is empty");
            return;
        }

        if (settings && !settings.isOpen) {
            alert("Sorry, the restaurant is currently closed and not accepting orders.");
            return;
        }

        // Check if selected method is active
        if (settings?.orderMethods) {
            if (deliveryMethod === 'delivery' && !settings.orderMethods.delivery) {
                alert("Sorry, delivery is currently unavailable.");
                return;
            }
            if (deliveryMethod === 'pickup' && !settings.orderMethods.pickup) {
                alert("Sorry, pickup is currently unavailable.");
                return;
            }
            if (isCounterOrder && settings.orderMethods.counter === false) {
                alert("Sorry, the self-service kiosk is currently unavailable.");
                return;
            }
            if (deliveryMethod === 'dine-in') {
                if (!settings.orderMethods.dineIn) {
                    alert("Sorry, dine-in is currently unavailable.");
                    return;
                }

                // Extra check for QR/Table activity
                if (tableNumber) {
                    try {
                        const tablesRef = collection(db, 'tables');
                        const q = query(tablesRef, where('number', '==', tableNumber), limit(1));
                        const tableSnap = await getDocs(q);

                        if (!tableSnap.empty) {
                            const tableData = tableSnap.docs[0].data();
                            if (tableData.isActive === false) {
                                alert("This QR code / Table is currently inactive. Please contact staff.");
                                return;
                            }
                        }
                    } catch (err) {
                        console.error("Error checking table status:", err);
                        // We allow it if there's a technical error checking status to avoid blocking customers
                    }
                }
            }
        }

        const subtotal = getTotalPrice();
        if (settings && subtotal < settings.minimumOrderAmount) {
            alert(`Minimum order amount is ${settings.minimumOrderAmount}`);
            return;
        }

        // Final data to use for order
        let finalAddress = '';
        if (deliveryMethod === 'pickup') {
            finalAddress = 'Store Pickup';
        } else if (showInputs || selectedAddressId === null) {
            finalAddress = formData.address;
        } else {
            // User is in selection mode, use selected or first available
            const selected = profile.addresses.find(a => a.id === selectedAddressId);
            finalAddress = selected ? selected.address : (profile.addresses[0]?.address || '');
        }

        const orderData = {
            fullName: formData.fullName,
            phoneNumber: formData.phoneNumber,
            whatsappNumber: formData.whatsappNumber,
            address: finalAddress,
            deliveryInstructions: formData.deliveryInstructions
        };

        // Basic validation
        if (!orderData.fullName || !orderData.phoneNumber || !orderData.whatsappNumber) {
            alert("Please fill in all contact details");
            return;
        }

        if (deliveryMethod === 'delivery' && !orderData.address) {
            alert("Please provide a delivery address");
            return;
        }

        setIsProcessing(true);

        try {
            // Check if user is blocked (real-time check)
            const userRef = doc(db, 'users', profile.uid);
            const userSnap = await getDoc(userRef);
            const userData = userSnap.exists() ? userSnap.data() : null;

            if (userData?.isBlocked) {
                await auth.signOut();
                alert("SECURITY PROTOCOL: Your account has been suspended. Order could not be placed.");
                window.location.href = '/';
                return;
            }

            // 1. Check if profile needs update
            const profileChanged =
                formData.fullName !== profile.displayName ||
                formData.phoneNumber !== profile.phoneNumber ||
                formData.whatsappNumber !== profile.whatsappNumber ||
                (deliveryMethod === 'delivery' && !selectedAddressId && formData.address);

            if (profileChanged) {
                const updates: any = {
                    displayName: formData.fullName,
                    phoneNumber: formData.phoneNumber,
                    whatsappNumber: formData.whatsappNumber,
                };

                // If it's a new address and we're in input mode for delivery
                if (deliveryMethod === 'delivery' && showInputs && formData.address) {
                    // Only add if not already in list to avoid duplicates
                    const addressExists = profile.addresses.some(a => a.address.toLowerCase() === formData.address.toLowerCase());

                    if (!addressExists && profile.addresses.length < 2) {
                        const newAddress = {
                            id: Date.now().toString(),
                            label: profile.addresses.length === 0 ? 'Home' : 'Other',
                            address: formData.address
                        };
                        updates.addresses = [...profile.addresses, newAddress];
                    }
                }

                await setDoc(doc(db, 'users', profile.uid), updates, { merge: true });
                updateProfile(updates);
            }

            // 2. Create Order
            const subtotal = getTotalPrice();
            const discount = getDiscountAmount();

            // Use settings for delivery and tax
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

            // Sanitize items and fields to avoid 'undefined' Firebase errors
            const orderItems = items.map(item => ({
                id: item.id || '',
                title: item.title || '',
                price: Number(item.price) || 0,
                quantity: Number(item.quantity) || 1,
                imageUrl: item.imageUrl || '',
                category: item.category || '',
                selectedVariant: item.selectedVariant || null,
                isGift: false
            }));

            // Add Free Gift items to the actual items list if coupon is 'free_item'
            if (appliedCoupon?.type === 'free_item' && appliedCoupon.freeItems) {
                appliedCoupon.freeItems.forEach((gift: any) => {
                    orderItems.push({
                        id: gift.id || `gift-${Math.random()}`,
                        title: gift.title,
                        price: 0,
                        quantity: 1,
                        imageUrl: gift.imageUrl || 'https://cdn-icons-png.flaticon.com/512/679/679821.png',
                        category: 'gift',
                        selectedVariant: null,
                        isGift: true
                    });
                });
            }

            // Determine initial payment status based on settings
            let initialPaymentStatus: 'paid' | 'unpaid' = 'unpaid';
            const timing = isCounterOrder ? settings?.paymentTiming?.counter :
                deliveryMethod === 'delivery' ? settings?.paymentTiming?.delivery :
                    deliveryMethod === 'pickup' ? settings?.paymentTiming?.pickup :
                        settings?.paymentTiming?.dineIn;

            // 1. Get sequential order number via transaction
            let orderNumber = '001';
            try {
                const counterRef = doc(db, 'settings', 'counters');
                orderNumber = await runTransaction(db, async (transaction) => {
                    const counterDoc = await transaction.get(counterRef);
                    let nextNum = 1;
                    if (counterDoc.exists()) {
                        nextNum = (counterDoc.data().lastOrderNumber || 0) + 1;
                    }
                    transaction.set(counterRef, { lastOrderNumber: nextNum }, { merge: true });
                    return nextNum.toString().padStart(3, '0');
                });
            } catch (err) {
                console.error("Error generating order number:", err);
                // Last resort fallback to make it numeric
                orderNumber = Math.floor(100 + Math.random() * 899).toString();
            }

            const docRef = await addDoc(collection(db, 'orders'), {
                uid: profile.uid,
                orderNumber, // Sequential numeric ID
                items: orderItems,
                subtotal: subtotal || 0,
                discount: discount || 0,
                appliedCoupon: appliedCoupon ? {
                    id: appliedCoupon.id || '',
                    code: appliedCoupon.code || '',
                    type: appliedCoupon.type || '',
                    value: appliedCoupon.value || 0,
                    freeItems: appliedCoupon.freeItems || []
                } : null,
                deliveryFee: deliveryFee || 0,
                tax: tax || 0,
                serviceCharges: serviceCharges || 0,
                packingFee: packingFee || 0,
                packagingCharges: packingFee || 0, // Legacy fallback
                total: total || 0,
                deliveryMethod: isCounterOrder ? 'kiosk' : (deliveryMethod || 'pickup'),
                tableNumber: isCounterOrder ? 'Counter' : (deliveryMethod === 'dine-in' ? (tableNumber || 'Unknown') : null),
                contactInfo: {
                    fullName: orderData.fullName || "",
                    phoneNumber: orderData.phoneNumber || "",
                    whatsappNumber: orderData.whatsappNumber || "",
                },
                shippingAddress: isCounterOrder ? 'Self-Service Kiosk' : (deliveryMethod === 'dine-in' ? `Table ${tableNumber || '?'}` : (orderData.address || "")).toString(),
                kitchenInstructions: useCartStore.getState().kitchenInstructions || "",
                deliveryInstructions: orderData.deliveryInstructions || "",
                instructions: orderData.deliveryInstructions || "", // Legacy fallback
                status: isCounterOrder ? (settings?.orderVerification?.counter === false ? 'pending' : 'waiting_payment') : (
                    (deliveryMethod === 'delivery' && settings?.orderVerification?.delivery) ||
                    (deliveryMethod === 'pickup' && settings?.orderVerification?.pickup) ||
                    (deliveryMethod === 'dine-in' && settings?.orderVerification?.dineIn)
                ) ? 'verifying' : 'pending',
                paymentStatus: initialPaymentStatus,
                paymentTiming: timing || 'after',
                createdAt: serverTimestamp()
            });

            // Update Analytics Vault for new order
            const analyticsOrder = {
                items: orderItems,
                total,
                subtotal,
                tax,
                deliveryFee,
                packagingCharges: packingFee,
                paymentMethod: 'cash', // Default
                deliveryMethod: isCounterOrder ? 'kiosk' : deliveryMethod
            };

            // Determine initial status exactly as it was set in the addDoc call
            const initialStatus = isCounterOrder ? (settings?.orderVerification?.counter === false ? 'pending' : 'waiting_payment') : (
                (deliveryMethod === 'delivery' && settings?.orderVerification?.delivery) ||
                (deliveryMethod === 'pickup' && settings?.orderVerification?.pickup) ||
                (deliveryMethod === 'dine-in' && settings?.orderVerification?.dineIn)
            ) ? 'verifying' : 'pending';

            await updateAnalyticsVault(analyticsOrder, null, initialStatus);

            // 2.1 Update Coupon Usage & User Stats
            const updateBatch = [];
            if (appliedCoupon) {
                updateBatch.push(updateDoc(doc(db, 'coupons', appliedCoupon.id), {
                    usedCount: increment(1)
                }));
            }

            // Increment total orders on user doc
            updateBatch.push(updateDoc(doc(db, 'users', profile.uid), {
                totalOrders: increment(1)
            }));

            try {
                await Promise.all(updateBatch);
            } catch (statsErr) {
                console.error("Failed to update stats/coupons:", statsErr);
            }

            try {
                // Update local order cache immediately
                addOrder({
                    id: docRef.id,
                    orderNumber,
                    items: orderItems as any,
                    subtotal,
                    deliveryFee,
                    tax,
                    serviceCharges,
                    packingFee,
                    total,
                    deliveryMethod,
                    tableNumber: deliveryMethod === 'dine-in' ? tableNumber : null,
                    shippingAddress: isCounterOrder ? 'Self-Service Kiosk' : (deliveryMethod === 'dine-in' ? `Table ${tableNumber || '?'}` : (orderData.address || "")).toString(),
                    status: 'pending',
                    createdAt: Date.now()
                });
            } catch (cacheError) {
                console.error("Failed to update local order cache:", cacheError);
                // We don't fail the whole order if only the local cache update fails
            }

            // 3. Clear Cart and Update UI
            setConfirmedTableNumber(tableNumber);
            clearCart();
            setLastOrderId(docRef.id);
            setLastOrderNumber(orderNumber);
            setIsOrderSuccess(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });

        } catch (error) {
            console.error("Order placement failed:", error);
            alert("Failed to place order. Please try again.");
        } finally {
            setIsProcessing(false);
        }
    };

    if (isOrderSuccess) {
        return (
            <div className="px-4 md:px-10 lg:px-20 xl:px-40 flex flex-1 justify-center py-12">
                <div className="flex flex-col max-w-[1200px] flex-1">
                    <OrderSuccess
                        orderId={lastOrderId}
                        orderNumber={lastOrderNumber}
                        deliveryMethod={deliveryMethod}
                        tableNumber={confirmedTableNumber}
                        isCounterOrder={isCounterOrder}
                    />
                </div>
            </div>
        );
    }

    return (
        <div className="px-4 md:px-10 lg:px-20 xl:px-40 flex flex-1 justify-center py-12">
            <div className="flex flex-col max-w-[1200px] flex-1 gap-12">
                <div className="flex flex-col gap-6">
                    <div className="flex flex-wrap justify-between items-end gap-6 px-0 md:px-4">
                        <div className="flex flex-col gap-2">
                            <h1 className="text-white text-4xl md:text-5xl font-bold leading-tight pb-1 bg-gradient-to-r from-primary via-primary-light to-primary bg-clip-text text-transparent animate-gradient bg-[length:200%_auto]">
                                Checkout
                            </h1>
                            <p className="text-muted text-base font-light tracking-wide">Finish your order to get your culinary experience started.</p>
                        </div>

                        <ProgressBar />
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                    <div className="lg:col-span-7 flex flex-col gap-8">
                        <CheckoutForm
                            deliveryMethod={deliveryMethod}
                            setDeliveryMethod={setDeliveryMethod}
                            formData={formData}
                            setFormData={setFormData}
                            selectedAddressId={selectedAddressId}
                            setSelectedAddressId={setSelectedAddressId}
                            showInputs={showInputs}
                        />
                    </div>
                    <div className="lg:col-span-5">
                        <CheckoutSummary
                            deliveryMethod={deliveryMethod}
                            onPlaceOrder={handlePlaceOrder}
                            isProcessing={isProcessing}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
