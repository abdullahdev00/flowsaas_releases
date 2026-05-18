import { useState, useEffect } from 'react';
import { collection, serverTimestamp, doc, updateDoc, setDoc, increment, query, where, getDocs, getDoc, limit, runTransaction } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import ProgressBar from '../components/modules/checkout/ProgressBar';
import CheckoutForm from '../components/modules/checkout/CheckoutForm';
import CheckoutSummary from '../components/modules/checkout/CheckoutSummary';
import OrderSuccess from '../components/modules/checkout/OrderSuccess';
import { useUserProfileStore } from '../store/useUserProfileStore';
import { useCartStore } from '../store/useCartStore';
import { useOrderStore } from '../store/useOrderStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useBranchStore } from '../store/useBranchStore';

import ConfirmationModal from '../components/ui/ConfirmationModal';

export type DeliveryMethod = 'delivery' | 'pickup' | 'dine_in' | 'kiosk';

export default function Checkout() {
    const { profile, updateProfile } = useUserProfileStore();
    const { items, clearCart, getTotalPrice, getDiscountAmount, appliedCoupon, tableNumber, isCounterOrder } = useCartStore();
    const addOrder = useOrderStore(state => state.addOrder);
    const { settings } = useSettingsStore();
    const { selectedBranch, pendingBranchId, pendingBranchName } = useBranchStore();

    const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>(
        isCounterOrder ? 'pickup' : (tableNumber ? 'dine_in' : 'delivery')
    );
    const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isOrderSuccess, setIsOrderSuccess] = useState(false);
    const [lastOrderId, setLastOrderId] = useState('');
    const [lastOrderNumber, setLastOrderNumber] = useState('');
    const [confirmedTableNumber, setConfirmedTableNumber] = useState<string | null>(null);
    const [alertModal, setAlertModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'warning' as 'warning' | 'danger' | 'info'
    });
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'ledger' | 'online'>('cash');

    useEffect(() => {
        if (tableNumber) {
            if (isCounterOrder) {
                setDeliveryMethod('pickup');
            } else {
                setDeliveryMethod('dine_in');
            }
        }
    }, [tableNumber, isCounterOrder]);

    const [formData, setFormData] = useState({
        fullName: '',
        phoneNumber: '',
        whatsappNumber: '',
        address: '',
        deliveryInstructions: '',
        coordinates: null as { lat: number, lng: number } | null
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
            setAlertModal({ isOpen: true, title: 'Authentication Required', message: "Please login to place an order", type: 'warning' });
            return;
        }

        if (items.length === 0) {
            setAlertModal({ isOpen: true, title: 'Empty Cart', message: "Your cart is empty", type: 'warning' });
            return;
        }

        if (settings && !settings.isOpen) {
            setAlertModal({ isOpen: true, title: 'Restaurant Closed', message: "Sorry, the restaurant is currently closed and not accepting orders.", type: 'warning' });
            return;
        }

        // Check if selected method is active
        if (settings?.orderMethods) {
            if (deliveryMethod === 'delivery' && !settings.orderMethods.delivery) {
                setAlertModal({ isOpen: true, title: 'Delivery Unavailable', message: "Sorry, delivery is currently unavailable.", type: 'warning' });
                return;
            }
            if (deliveryMethod === 'pickup' && !settings.orderMethods.pickup) {
                setAlertModal({ isOpen: true, title: 'Pickup Unavailable', message: "Sorry, pickup is currently unavailable.", type: 'warning' });
                return;
            }
            if (isCounterOrder && settings.orderMethods.counter === false) {
                setAlertModal({ isOpen: true, title: 'Kiosk Unavailable', message: "Sorry, the self-service kiosk is currently unavailable.", type: 'warning' });
                return;
            }
            if (deliveryMethod === 'dine_in') {
                if (!settings.orderMethods.dineIn) {
                    setAlertModal({ isOpen: true, title: 'Dine-in Unavailable', message: "Sorry, dine-in is currently unavailable.", type: 'warning' });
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
                                setAlertModal({ isOpen: true, title: 'Table Inactive', message: "This QR code / Table is currently inactive. Please contact staff.", type: 'warning' });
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

        const subtotalValue = getTotalPrice();
        if (settings && subtotalValue < settings.minimumOrderAmount) {
            setAlertModal({ isOpen: true, title: 'Minimum Order', message: `Minimum order amount is ${settings.minimumOrderAmount}. Please add more items.`, type: 'warning' });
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

        // Lebanese/Pakistani Phone Cleaning
        let cleanPhone = formData.phoneNumber.replace(/\D/g, '');
        let cleanWhatsapp = formData.whatsappNumber.replace(/\D/g, '');

        if (cleanPhone.startsWith('92')) cleanPhone = '0' + cleanPhone.slice(2);
        if (cleanWhatsapp.startsWith('92')) cleanWhatsapp = '0' + cleanWhatsapp.slice(2);

        const pakPhoneRegex = /^03\d{9}$/;
        if (cleanPhone && !pakPhoneRegex.test(cleanPhone)) {
            setAlertModal({ isOpen: true, title: 'Invalid Phone', message: "Please enter a valid phone number (e.g., 03001234567)", type: 'warning' });
            return;
        }
        if (cleanWhatsapp && !pakPhoneRegex.test(cleanWhatsapp)) {
            setAlertModal({ isOpen: true, title: 'Invalid WhatsApp', message: "Please enter a valid WhatsApp number (e.g., 03001234567)", type: 'warning' });
            return;
        }

        const orderData = {
            fullName: formData.fullName.trim(),
            phoneNumber: cleanPhone,
            whatsappNumber: cleanWhatsapp,
            address: finalAddress,
            deliveryInstructions: formData.deliveryInstructions
        };

        // Basic validation
        if (!orderData.fullName || !orderData.phoneNumber || !orderData.whatsappNumber) {
            setAlertModal({ isOpen: true, title: 'Missing Info', message: "Please fill in all contact details", type: 'warning' });
            return;
        }

        if (deliveryMethod === 'delivery' && !orderData.address) {
            setAlertModal({ isOpen: true, title: 'Missing Address', message: "Please provide a delivery address", type: 'warning' });
            return;
        }

        const isGpsRequired = selectedBranch?.requireLocationGPS ?? settings?.requireLocationGPS ?? false;
        if (deliveryMethod === 'delivery' && isGpsRequired && (!formData.coordinates || !formData.coordinates.lat || !formData.coordinates.lng)) {
            setAlertModal({ isOpen: true, title: 'Location Required', message: "Please select your exact location on the map for delivery.", type: 'warning' });
            return;
        }

        setIsProcessing(true);

        // Uniqueness Check
        try {
            if (cleanPhone !== profile.phoneNumber || cleanWhatsapp !== profile.whatsappNumber) {
                const validations = [];
                if (cleanPhone !== profile.phoneNumber) validations.push({ val: cleanPhone, field: 'phoneNumber', label: 'Phone' });
                if (cleanWhatsapp !== profile.whatsappNumber) validations.push({ val: cleanWhatsapp, field: 'whatsappNumber', label: 'WhatsApp' });

                for (const item of validations) {
                    // Check against both string and number (for old data)
                    const [snapStr, snapNum] = await Promise.all([
                        getDocs(query(collection(db, 'users'), where(item.field, '==', item.val), limit(1))),
                        getDocs(query(collection(db, 'users'), where(item.field, '==', Number(item.val)), limit(1)))
                    ]);

                    const conflict = [...snapStr.docs, ...snapNum.docs].find(d => d.id !== profile.uid);

                    if (conflict) {
                        setAlertModal({
                            isOpen: true,
                            title: 'Number Conflict',
                            message: `${item.label} Number (${item.val}) is already registered with another account.`,
                            type: 'danger'
                        });
                        setIsProcessing(false);
                        return;
                    }
                }
            }
        } catch (err) {
            console.error("Uniqueness check failed:", err);
            setAlertModal({ isOpen: true, title: 'Verification Error', message: "Technical error during phone verification. Please try again.", type: 'danger' });
            setIsProcessing(false);
            return;
        }

        try {
            // 1. UPDATE PROFILE FIRST (Ensure this succeeds before order)
            const profileChanged =
                orderData.fullName !== profile.displayName ||
                orderData.phoneNumber !== profile.phoneNumber ||
                orderData.whatsappNumber !== profile.whatsappNumber ||
                !profile.email;

            if (profileChanged) {
                const profileUpdates: any = {
                    displayName: orderData.fullName,
                    phoneNumber: orderData.phoneNumber,
                    whatsappNumber: orderData.whatsappNumber,
                    updatedAt: serverTimestamp()
                };

                // Only send email if missing
                if (!profile.email) {
                    profileUpdates.email = auth.currentUser?.email || profile.email;
                }

                // Only send createdAt if missing
                if (!profile.createdAt) {
                    profileUpdates.createdAt = serverTimestamp();
                }

                await setDoc(doc(db, 'users', profile.uid), profileUpdates, { merge: true });
                updateProfile(profileUpdates);
            }

            // 2. START CRITICAL OPERATIONS IN PARALLEL
            const securityAndNumberPromises = (async () => {
                // Parallel Security Check & Order Number Generation
                const [userSnap, result] = await Promise.all([
                    getDoc(doc(db, 'users', profile.uid)),
                    (async () => {
                        try {
                            const branchId = selectedBranch?.id || pendingBranchId;
                            if (!branchId || branchId === 'all') {
                                throw new Error("INVALID_BRANCH");
                            }
                            
                            const counterPath = ['branch_counters', branchId];
                            const counterRef = doc(db, counterPath[0], counterPath[1]);
                            
                            return await runTransaction(db, async (transaction) => {
                                const counterDoc = await transaction.get(counterRef);
                                let num = 1;
                                let resetTs = null;
                                if (counterDoc.exists()) {
                                    const data = counterDoc.data();
                                    num = (data.lastOrderNumber || 0) + 1;
                                    resetTs = data.updatedAt || null;
                                }
                                transaction.set(counterRef, { 
                                    lastOrderNumber: num,
                                    updatedAt: serverTimestamp()
                                }, { merge: true });
                                return { orderNum: num.toString().padStart(3, '0'), sessionStartDate: resetTs };
                            });
                        } catch (err: any) {
                            console.error("Order number generation failed:", err);
                            if (err.message === "INVALID_BRANCH") {
                                throw err;
                            }
                            throw new Error("ORDER_NUMBER_FAILED");
                        }
                    })()
                ]);

                const userData = userSnap.exists() ? userSnap.data() : null;
                if (userData?.isBlocked) {
                    throw new Error("SECURITY_BLOCKED");
                }
                return result;
            })();

            // Wait only for the Order Number (and security check)
            const { orderNum: orderNumber, sessionStartDate } = await securityAndNumberPromises;

            // 2. PREPARE DATA (Synchronous)
            const subtotal = getTotalPrice();
            const discount = getDiscountAmount();
            const deliveryFee = deliveryMethod === 'delivery'
                ? (settings?.freeDeliveryMinOrder && subtotal >= settings.freeDeliveryMinOrder ? 0 : (settings?.deliveryCharges || 0))
                : 0;

            const taxRate = (settings?.taxPercentage || 0) / 100;
            const discountedSubtotal = subtotal - discount;
            const tax = settings?.taxEnabled ? Math.max(0, discountedSubtotal * taxRate) : 0;
            const serviceCharges = settings?.serviceChargeEnabled
                ? (settings.serviceChargeAmount || (discountedSubtotal * (settings.serviceChargePercentage / 100)))
                : 0;
            const packingFee = settings?.packagingCharges || 0;
            const total = discountedSubtotal + deliveryFee + tax + serviceCharges + packingFee;

            const orderItems = items.map(item => ({
                id: item.id || '',
                title: item.title || '',
                price: Number(item.price) || 0,
                costPrice: Number(item.costPrice) || 0,
                quantity: Number(item.quantity) || 1,
                imageUrl: item.imageUrl || '',
                category: item.category || '',
                selectedVariant: item.selectedVariant || null,
                isGift: false
            }));

            if (appliedCoupon?.type === 'free_item' && appliedCoupon.freeItems) {
                appliedCoupon.freeItems.forEach((gift: any) => {
                    orderItems.push({
                        id: gift.id || `gift-${Math.random()}`,
                        title: gift.title, price: 0, costPrice: 0, quantity: 1,
                        imageUrl: gift.imageUrl || '', category: 'gift',
                        selectedVariant: null, isGift: true
                    } as any);
                });
            }

            const timing = isCounterOrder ? settings?.paymentTiming?.counter :
                deliveryMethod === 'delivery' ? settings?.paymentTiming?.delivery :
                    deliveryMethod === 'pickup' ? settings?.paymentTiming?.pickup :
                        settings?.paymentTiming?.dineIn;

            const initialStatus = isCounterOrder ? (settings?.orderVerification?.counter === false ? 'pending' : 'waiting_payment') : (
                (deliveryMethod === 'delivery' && settings?.orderVerification?.delivery) ||
                (deliveryMethod === 'pickup' && settings?.orderVerification?.pickup) ||
                (deliveryMethod === 'dine_in' && settings?.orderVerification?.dineIn)
            ) ? 'verifying' : 'pending';

            // 3. GENERATE LOCAL ID & DOC REFERENCE
            const ordersRef = collection(db, 'orders');
            const newOrderDoc = doc(ordersRef);
            const orderId = newOrderDoc.id;

            const uniqueCategories = Array.from(new Set(orderItems.map(item => (item as any).category).filter(Boolean)));

            const orderPayload = {
                uid: profile.uid,
                orderNumber,
                items: orderItems,
                categories: uniqueCategories,
                subtotal: subtotal || 0,
                discount: discount || 0,
                appliedCoupon: appliedCoupon ? {
                    id: appliedCoupon.id || '',
                    code: appliedCoupon.code || '',
                    type: appliedCoupon.type || '',
                    value: appliedCoupon.value || 0,
                    freeItems: appliedCoupon.freeItems || []
                } : null,
                deliveryFee: deliveryFee || 0, tax: tax || 0,
                serviceCharges: serviceCharges || 0, packingFee: packingFee || 0,
                packagingCharges: packingFee || 0, total: total || 0,
                deliveryMethod: isCounterOrder ? 'kiosk' : (deliveryMethod || 'pickup'),
                tableNumber: isCounterOrder ? 'Counter' : (deliveryMethod === 'dine_in' ? (tableNumber || 'Unknown') : null),
                contactInfo: {
                    fullName: orderData.fullName || "",
                    phoneNumber: orderData.phoneNumber || "",
                    whatsappNumber: orderData.whatsappNumber || "",
                },
                shippingAddress: isCounterOrder ? 'Self-Service Kiosk' : (deliveryMethod === 'dine_in' ? `Table ${tableNumber || '?'}` : (finalAddress || "")).toString(),
                coordinates: formData.coordinates || null,
                kitchenInstructions: useCartStore.getState().kitchenInstructions || "",
                deliveryInstructions: formData.deliveryInstructions || "",
                instructions: formData.deliveryInstructions || "",
                status: initialStatus,
                paymentMethod: paymentMethod,
                paymentStatus: paymentMethod === 'ledger' ? 'ledger' : 'unpaid',
                paymentTiming: timing || 'after',
                sessionStartDate: sessionStartDate,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                businessDate: settings?.businessDate || new Date().toISOString().split('T')[0],
                branchId: selectedBranch?.id || pendingBranchId || 'all',
                branchName: selectedBranch?.name || pendingBranchName || 'Main Branch',
                source: 'website'
            };

            // 4. TRIGGER SUCCESS UI IMMEDIATELY 
            try {
                addOrder({
                    id: orderId,
                    orderNumber,
                    items: orderItems as any,
                    subtotal, deliveryFee, tax, serviceCharges, packingFee, total,
                    deliveryMethod,
                    tableNumber: deliveryMethod === 'dine_in' ? tableNumber : null,
                    shippingAddress: orderPayload.shippingAddress,
                    status: initialStatus,
                    createdAt: Date.now()
                });
            } catch (cacheError) {
                console.error("Local cache update failed:", cacheError);
            }

            setConfirmedTableNumber(tableNumber);
            clearCart();
            setLastOrderId(orderId);
            setLastOrderNumber(orderNumber);
            setIsOrderSuccess(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });

            // 5. BACKGROUND SYNC (Remaining non-critical tasks)
            const lastTaskRunner = async () => {
                const backgroundPromises: { name: string, promise: Promise<any> }[] = [];

                // 5.1 Main Order Doc (setDoc instead of addDoc with our pre-generated ID)
                backgroundPromises.push({
                    name: 'Main Order Update',
                    promise: setDoc(newOrderDoc, orderPayload)
                });



                // 5.3 Coupon & User Stats
                if (appliedCoupon) {
                    backgroundPromises.push({ name: 'Coupon Usage', promise: updateDoc(doc(db, 'coupons', appliedCoupon.id), { usedCount: increment(1) }) });
                }

                // Update user stats and ledger balance if it's a ledger order
                const userUpdatePayload: any = { totalOrders: increment(1) };
                if (paymentMethod === 'ledger') {
                    userUpdatePayload.ledgerBalance = increment(total);
                }
                backgroundPromises.push({ name: 'User Info Sync', promise: setDoc(doc(db, 'users', profile.uid), userUpdatePayload, { merge: true }) });

                await Promise.allSettled(backgroundPromises.map(p => p.promise));
            };

            lastTaskRunner();

        } catch (error: any) {
            console.error("Order placement failed:", error);
            if (error.message === "SECURITY_BLOCKED") {
                await auth.signOut();
                setAlertModal({ isOpen: true, title: 'Security Protocol', message: "Your account has been suspended.", type: 'danger' });
                setTimeout(() => window.location.href = '/', 2000);
            } else if (error.message === "INVALID_BRANCH") {
                setAlertModal({ isOpen: true, title: 'Select Branch', message: "Please select a valid branch to place your order.", type: 'warning' });
            } else if (error.message === "ORDER_NUMBER_FAILED") {
                setAlertModal({ isOpen: true, title: 'Connection Error', message: "Internet connection is slow. Could not generate order number. Please try again.", type: 'danger' });
            } else {
                setAlertModal({ isOpen: true, title: 'Error', message: "Failed to place order. Please try again.", type: 'danger' });
            }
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
                        <div className="flex flex-col gap-1">
                            <h1 className="text-2xl sm:text-3xl font-bold leading-tight bg-gradient-to-r from-primary via-primary-light to-primary bg-clip-text text-transparent animate-gradient bg-[length:200%_auto]">
                                Checkout
                            </h1>
                            <p className="text-muted text-xs font-light tracking-wide">Finish your order to get started.</p>
                        </div>

                        <ProgressBar />
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                    <div className="lg:col-span-7 flex flex-col gap-8">
                        <CheckoutForm
                            deliveryMethod={deliveryMethod}
                            setDeliveryMethod={setDeliveryMethod}
                            paymentMethod={paymentMethod}
                            setPaymentMethod={setPaymentMethod}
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
                            paymentMethod={paymentMethod}
                            onPlaceOrder={handlePlaceOrder}
                            isProcessing={isProcessing}
                        />
                    </div>
                </div>
            </div>

            <ConfirmationModal
                isOpen={alertModal.isOpen}
                onClose={() => setAlertModal(p => ({ ...p, isOpen: false }))}
                onConfirm={() => setAlertModal(p => ({ ...p, isOpen: false }))}
                title={alertModal.title}
                message={alertModal.message}
                confirmText="Got it"
                cancelText="Close"
                variant={alertModal.type === 'danger' ? 'danger' : 'primary'}
                icon={alertModal.type === 'info' ? 'info' : 'warning'}
            />
        </div>
    );
}
