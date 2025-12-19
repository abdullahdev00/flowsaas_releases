import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, serverTimestamp, doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import ProgressBar from '../components/modules/checkout/ProgressBar';
import CheckoutForm from '../components/modules/checkout/CheckoutForm';
import CheckoutSummary from '../components/modules/checkout/CheckoutSummary';
import { useUserProfileStore } from '../store/useUserProfileStore';
import { useCartStore } from '../store/useCartStore';
import { useOrderStore } from '../store/useOrderStore';

export type DeliveryMethod = 'delivery' | 'pickup';

export default function Checkout() {
    const navigate = useNavigate();
    const { profile, updateProfile } = useUserProfileStore();
    const { items, clearCart, getTotalPrice } = useCartStore();
    const addOrder = useOrderStore(state => state.addOrder);

    const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('delivery');
    const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);

    const [formData, setFormData] = useState({
        fullName: '',
        phoneNumber: '',
        whatsappNumber: '',
        address: '',
        instructions: ''
    });

    const hasBaseInfo = !!(profile?.displayName && profile?.phoneNumber && profile?.whatsappNumber);
    const hasAddresses = !!(profile?.addresses && profile.addresses.length > 0);
    const showInputs = !hasBaseInfo || (deliveryMethod === 'delivery' && !hasAddresses);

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

        // Final data to use for order
        let finalAddress = '';
        if (deliveryMethod === 'pickup') {
            finalAddress = 'Store Pickup';
        } else if (showInputs) {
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
            instructions: formData.instructions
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

                await updateDoc(doc(db, 'users', profile.uid), updates);
                updateProfile(updates);
            }

            // 2. Create Order
            const subtotal = getTotalPrice();
            const deliveryFee = deliveryMethod === 'delivery' ? 5 : 0;
            const tax = subtotal * 0.05;
            const total = subtotal + deliveryFee + tax;

            // Sanitize items and fields to avoid 'undefined' Firebase errors
            const orderItems = items.map(({ description, ...rest }) => {
                const cleanItem: any = { ...rest };
                // Ensure no optional fields are undefined
                if (cleanItem.tags === undefined) delete cleanItem.tags;
                if (cleanItem.createdAt === undefined) delete cleanItem.createdAt;
                if (cleanItem.notes === undefined) cleanItem.notes = "";
                return cleanItem;
            });

            const docRef = await addDoc(collection(db, 'orders'), {
                uid: profile.uid,
                items: orderItems,
                subtotal,
                deliveryFee,
                tax,
                total,
                deliveryMethod,
                contactInfo: {
                    fullName: orderData.fullName || "",
                    phoneNumber: orderData.phoneNumber || "",
                    whatsappNumber: orderData.whatsappNumber || "",
                },
                shippingAddress: orderData.address || "",
                instructions: orderData.instructions || "",
                status: 'pending',
                createdAt: serverTimestamp()
            });

            try {
                // Update local order cache immediately
                addOrder({
                    id: docRef.id,
                    items: orderItems as any,
                    subtotal,
                    deliveryFee,
                    tax,
                    total,
                    deliveryMethod,
                    status: 'pending',
                    createdAt: Date.now()
                });
            } catch (cacheError) {
                console.error("Failed to update local order cache:", cacheError);
                // We don't fail the whole order if only the local cache update fails
            }

            // 3. Clear Cart and Redirect
            clearCart();
            alert("Order placed successfully!");
            navigate('/profile'); // Redirecting to profile/orders

        } catch (error) {
            console.error("Order placement failed:", error);
            alert("Failed to place order. Please try again.");
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="px-4 md:px-10 lg:px-20 xl:px-40 flex flex-1 justify-center py-12">
            <div className="flex flex-col max-w-[1200px] flex-1 gap-12">
                <div className="flex flex-col gap-6">
                    <div className="flex flex-wrap justify-between items-end gap-6 px-0 md:px-4">
                        <div className="flex flex-col gap-2">
                            <h1 className="text-white text-4xl md:text-5xl font-bold leading-tight pb-1 bg-gradient-to-r from-primary via-primary-light to-primary bg-clip-text text-transparent animate-gradient bg-[length:200%_auto]">
                                Checkout
                            </h1>
                            <p className="text-gray-400 text-base font-light tracking-wide">Finish your order to get your culinary experience started.</p>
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
