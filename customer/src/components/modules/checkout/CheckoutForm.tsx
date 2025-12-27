import { useEffect } from 'react';
import { useUserProfileStore } from '../../../store/useUserProfileStore';
import { useCartStore } from '../../../store/useCartStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import type { DeliveryMethod } from '../../../pages/Checkout';

interface CheckoutFormProps {
    deliveryMethod: DeliveryMethod;
    setDeliveryMethod: (method: DeliveryMethod) => void;
    formData: any;
    setFormData: (data: any) => void;
    selectedAddressId: string | null;
    setSelectedAddressId: (id: string | null) => void;
    showInputs: boolean;
}

export default function CheckoutForm({
    deliveryMethod,
    setDeliveryMethod,
    formData,
    setFormData,
    selectedAddressId,
    setSelectedAddressId,
    showInputs
}: CheckoutFormProps) {
    const { profile } = useUserProfileStore();
    const tableNumber = useCartStore(state => state.tableNumber);
    const isCounterOrder = useCartStore(state => state.isCounterOrder);
    const { settings } = useSettingsStore();

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData((prev: any) => ({ ...prev, [name]: value }));
    };

    // Auto-select first available method if current is disabled by admin
    useEffect(() => {
        if (settings?.orderMethods) {
            if (isCounterOrder) return; // Kiosk is fixed
            if (deliveryMethod === 'delivery' && !settings.orderMethods.delivery) {
                if (settings.orderMethods.pickup) setDeliveryMethod('pickup');
                else if (settings.orderMethods.dineIn && tableNumber) setDeliveryMethod('dine-in');
            } else if (deliveryMethod === 'pickup' && !settings.orderMethods.pickup) {
                if (settings.orderMethods.delivery) setDeliveryMethod('delivery');
                else if (settings.orderMethods.dineIn && tableNumber) setDeliveryMethod('dine-in');
            }
        }
    }, [settings, deliveryMethod, tableNumber, isCounterOrder]);

    return (
        <div className="flex flex-col gap-8">
            {/* Delivery Method */}
            <section className="flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-dark/10 shadow-lg">
                <h3 className="text-xl font-bold text-main flex items-center gap-3 border-b border-dark/5 pb-4">
                    <span className="material-symbols-outlined text-primary">local_shipping</span>
                    Order Method
                </h3>
                <div className="flex h-14 w-full items-center justify-center rounded-xl bg-dark shadow-inner p-1.5 border border-dark/5 gap-1.5">
                    {/* Standard Case: Show Delivery & Pickup */}
                    {!tableNumber && !isCounterOrder && (
                        <>
                            {/* Delivery Button */}
                            <button
                                onClick={() => {
                                    if (settings?.orderMethods?.delivery === false) return;
                                    setDeliveryMethod('delivery');
                                }}
                                disabled={settings?.orderMethods?.delivery === false}
                                className={`flex h-full grow items-center justify-center font-bold text-[10px] md:text-xs tracking-tight uppercase transition-all duration-300 rounded-lg relative ${deliveryMethod === 'delivery' ? 'bg-primary text-white shadow-md' : 'text-muted'
                                    } ${settings?.orderMethods?.delivery === false ? 'opacity-40 cursor-not-allowed grayscale' : 'cursor-pointer'
                                    }`}
                            >
                                <span>Delivery</span>
                                {settings?.orderMethods?.delivery === false && (
                                    <span className="absolute -top-2 -right-1 bg-red-500 text-white text-[7px] px-1.5 py-0.5 rounded-full font-black animate-pulse">OFF</span>
                                )}
                            </button>

                            {/* Pickup Button */}
                            <button
                                onClick={() => {
                                    if (settings?.orderMethods?.pickup === false) return;
                                    setDeliveryMethod('pickup');
                                }}
                                disabled={settings?.orderMethods?.pickup === false}
                                className={`flex h-full grow items-center justify-center font-bold text-[10px] md:text-xs tracking-tight uppercase transition-all duration-300 rounded-lg relative ${deliveryMethod === 'pickup' ? 'bg-primary text-white shadow-md' : 'text-muted'
                                    } ${settings?.orderMethods?.pickup === false ? 'opacity-40 cursor-not-allowed grayscale' : 'cursor-pointer'
                                    }`}
                            >
                                <span>Pickup</span>
                                {settings?.orderMethods?.pickup === false && (
                                    <span className="absolute -top-2 -right-1 bg-red-500 text-white text-[7px] px-1.5 py-0.5 rounded-full font-black animate-pulse">OFF</span>
                                )}
                            </button>
                        </>
                    )}

                    {/* Dine-in Case: Show ONLY Dine-in */}
                    {tableNumber && !isCounterOrder && (
                        <button
                            disabled
                            className={`flex h-full grow items-center justify-center font-bold text-[10px] md:text-xs tracking-tight uppercase transition-all duration-300 rounded-lg bg-primary text-white shadow-md cursor-default relative`}
                        >
                            <span>Dine-in</span>
                            {settings?.orderMethods?.dineIn === false && (
                                <span className="absolute -top-2 -right-1 bg-red-500 text-white text-[7px] px-1.5 py-0.5 rounded-full font-black animate-pulse">OFF</span>
                            )}
                        </button>
                    )}

                    {/* Counter Kiosk Case: Show ONLY Counter Kiosk */}
                    {isCounterOrder && (
                        <button
                            disabled
                            className={`flex h-full grow items-center justify-center font-bold text-[10px] md:text-xs tracking-tight uppercase transition-all duration-300 rounded-lg bg-indigo-500 text-white shadow-md cursor-default relative`}
                        >
                            <span className="flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-sm">payments</span>
                                Counter Kiosk
                            </span>
                            {settings?.orderMethods?.counter === false && (
                                <span className="absolute -top-2 -right-1 bg-red-500 text-white text-[7px] px-1.5 py-0.5 rounded-full font-black animate-pulse">OFF</span>
                            )}
                        </button>
                    )}
                </div>

                {/* Status Messages */}
                {deliveryMethod === 'delivery' && settings?.orderMethods?.delivery === false && (
                    <p className="text-center text-red-500 text-[10px] font-bold uppercase tracking-widest mt-[-10px] animate-bounce">
                        Delivery is currently unavailable
                    </p>
                )}
                {deliveryMethod === 'pickup' && settings?.orderMethods?.pickup === false && !isCounterOrder && (
                    <p className="text-center text-red-500 text-[10px] font-bold uppercase tracking-widest mt-[-10px] animate-bounce">
                        Pickup is currently unavailable
                    </p>
                )}
                {isCounterOrder && settings?.orderMethods?.counter === false && (
                    <p className="text-center text-red-500 text-[10px] font-bold uppercase tracking-widest mt-[-10px] animate-bounce">
                        Counter Kiosk is currently disabled
                    </p>
                )}
                <div className="mt-1">
                    <div className={`flex items-start gap-4 p-5 rounded-xl border ${deliveryMethod === 'dine-in' ? 'bg-primary/5 border-primary/30' : 'bg-darker border-primary/20'}`}>
                        <div className={`p-2.5 rounded-full border ${deliveryMethod === 'dine-in' ? 'bg-primary/20 text-primary border-primary/30' : 'bg-primary/10 text-primary border-primary/20'}`}>
                            <span className="material-symbols-outlined">{deliveryMethod === 'dine-in' ? 'chair_alt' : 'schedule'}</span>
                        </div>
                        <div>
                            <p className="text-base font-semibold text-main tracking-wide">
                                {deliveryMethod === 'delivery' ? 'Estimated Delivery: 35-45 min' :
                                    isCounterOrder ? 'Self-Service Counter Kiosk' :
                                        deliveryMethod === 'pickup' ? 'Ready for Pickup: 20-30 min' :
                                            `Dining at Table ${tableNumber}`}
                            </p>
                            <p className="text-sm text-muted mt-1">
                                {deliveryMethod === 'delivery'
                                    ? 'Our chefs are preparing your meal with care. It will be delivered to your doorstep.'
                                    : isCounterOrder
                                        ? 'Place your order and visit the counter for payment to send it to the kitchen.'
                                        : deliveryMethod === 'pickup'
                                            ? 'Visit our store to collect your fresh meal. We will keep it hot for you.'
                                            : 'Your order will be served directly to your table by our staff.'}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Contact & Address Details */}
            <section className="flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-dark/10 shadow-lg">
                <h3 className="text-xl font-bold text-main flex items-center gap-3 border-b border-dark/5 pb-4">
                    <span className="material-symbols-outlined text-primary">person</span>
                    Order Details
                </h3>

                {showInputs ? (
                    <div className="flex flex-col gap-5">
                        {profile && profile.addresses && profile.addresses.length > 0 && profile.displayName && profile.phoneNumber && (
                            <div className="flex justify-end">
                                <button
                                    onClick={() => setSelectedAddressId(profile.addresses[0].id)}
                                    className="text-primary text-xs font-bold uppercase hover:underline flex items-center gap-1 cursor-pointer group"
                                >
                                    <span className="material-symbols-outlined text-sm transition-transform group-hover:-translate-x-1">arrow_back</span>
                                    Use Saved Address
                                </button>
                            </div>
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <label className="flex flex-col gap-2 md:col-span-2 group">
                                <span className="text-xs font-semibold text-primary uppercase tracking-wider pl-1">Full Name</span>
                                <input
                                    name="fullName"
                                    value={formData.fullName}
                                    onChange={handleInputChange}
                                    className="w-full rounded-xl border border-main/10 bg-darker h-12 px-4 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-main placeholder:text-muted hover:border-primary/30"
                                    placeholder="Enter your full name"
                                    type="text"
                                />
                            </label>

                            <label className="flex flex-col gap-2 group">
                                <span className="text-xs font-semibold text-primary uppercase tracking-wider pl-1 font-sans">Phone Number</span>
                                <input
                                    name="phoneNumber"
                                    value={formData.phoneNumber}
                                    onChange={handleInputChange}
                                    className="w-full rounded-xl border border-main/10 bg-darker h-12 px-4 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-main placeholder:text-muted hover:border-primary/30"
                                    placeholder="+92 3XX XXXXXXX"
                                    type="tel"
                                />
                            </label>

                            <label className="flex flex-col gap-2 group">
                                <span className="text-xs font-semibold text-primary uppercase tracking-wider pl-1 font-sans">WhatsApp Number</span>
                                <div className="relative">
                                    <span className="absolute right-4 top-3 text-[#25D366] material-symbols-outlined">chat</span>
                                    <input
                                        name="whatsappNumber"
                                        value={formData.whatsappNumber}
                                        onChange={handleInputChange}
                                        className="w-full rounded-xl border border-main/10 bg-darker h-12 px-4 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-main placeholder:text-muted hover:border-primary/30"
                                        placeholder="+92 3XX XXXXXXX"
                                        type="tel"
                                    />
                                </div>
                            </label>

                            {deliveryMethod === 'delivery' && (
                                <label className="flex flex-col gap-2 md:col-span-2 group">
                                    <span className="text-xs font-semibold text-primary uppercase tracking-wider pl-1 font-sans">Delivery Address</span>
                                    <div className="relative">
                                        <span className="absolute left-4 top-3 text-primary/70 material-symbols-outlined">location_on</span>
                                        <input
                                            name="address"
                                            value={formData.address}
                                            onChange={handleInputChange}
                                            className="w-full rounded-xl border border-main/10 bg-darker h-12 pl-12 pr-4 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-main placeholder:text-muted hover:border-primary/30"
                                            placeholder="Enter your street address, suite etc."
                                            type="text"
                                        />
                                    </div>
                                </label>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col gap-5">
                        <div className="flex items-center justify-between">
                            <p className="text-sm text-muted">Personal Info</p>
                            <button
                                onClick={() => {
                                    // Logic to trigger editing if needed, for now just show data
                                    // User said if info is miss then show inputs, otherwise cards.
                                }}
                                className="text-primary text-xs font-bold uppercase hover:underline"
                            >
                                Verified Profile
                            </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="p-4 rounded-xl bg-darker border border-dark/5">
                                <p className="text-xs text-primary uppercase font-bold tracking-widest mb-1">Full Name</p>
                                <p className="text-main font-medium">{profile?.displayName}</p>
                            </div>
                            <div className="p-4 rounded-xl bg-darker border border-dark/5">
                                <p className="text-xs text-primary uppercase font-bold tracking-widest mb-1">Phone</p>
                                <p className="text-main font-medium">{profile?.phoneNumber}</p>
                            </div>
                            <div className="p-4 rounded-xl bg-darker border border-dark/5">
                                <p className="text-xs text-primary uppercase font-bold tracking-widest mb-1">WhatsApp</p>
                                <div className="flex items-center gap-2">
                                    <p className="text-main font-medium">{profile?.whatsappNumber || 'Not set'}</p>
                                    <span className="material-symbols-outlined text-[#25D366] text-sm">chat</span>
                                </div>
                            </div>
                        </div>

                        {deliveryMethod === 'delivery' && (
                            <div className="flex flex-col gap-3">
                                <p className="text-sm text-muted">Select Delivery Address</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {profile?.addresses.slice(0, 2).map((addr) => (
                                        <div
                                            key={addr.id}
                                            onClick={() => setSelectedAddressId(addr.id)}
                                            className={`p-4 rounded-xl border cursor-pointer transition-all ${selectedAddressId === addr.id ? 'border-primary bg-primary/5 shadow-sm' : 'border-dark/10 bg-darker hover:border-primary/30'}`}
                                        >
                                            <div className="flex justify-between items-start mb-2">
                                                <span className="text-xs font-bold text-primary uppercase">{addr.label}</span>
                                                {selectedAddressId === addr.id && (
                                                    <span className="material-symbols-outlined text-primary text-sm">check_circle</span>
                                                )}
                                            </div>
                                            <p className="text-sm text-body line-clamp-2">{addr.address}</p>
                                        </div>
                                    ))}

                                    {profile && profile.addresses.length < 2 && (
                                        <button
                                            onClick={() => {
                                                if (setSelectedAddressId) setSelectedAddressId(null);
                                            }}
                                            className="p-4 rounded-xl border border-dashed border-dark/20 bg-transparent hover:border-primary/50 hover:bg-primary/5 transition-all flex flex-col items-center justify-center gap-2 group cursor-pointer"
                                        >
                                            <span className="material-symbols-outlined text-muted group-hover:text-primary">add_location_alt</span>
                                            <span className="text-xs font-bold text-muted group-hover:text-primary tracking-widest uppercase">Add New One</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {deliveryMethod === 'delivery' && (
                    <label className="flex flex-col gap-2 group">
                        <span className="text-xs font-semibold text-primary uppercase tracking-wider pl-1 font-sans">Delivery Instructions</span>
                        <textarea
                            name="deliveryInstructions"
                            value={formData.deliveryInstructions}
                            onChange={handleInputChange}
                            className="w-full rounded-xl border border-dark/10 bg-darker p-4 h-24 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none resize-none transition-all text-main placeholder:text-muted hover:border-primary/30 font-sans"
                            placeholder="Gate code, landmark, etc."
                        ></textarea>
                    </label>
                )}
            </section>
        </div>
    );
}
