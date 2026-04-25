import { useState, useEffect } from 'react';
import { useUserProfileStore } from '../../../store/useUserProfileStore';
import { useCartStore } from '../../../store/useCartStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import type { DeliveryMethod } from '../../../pages/Checkout';
import { Truck, Banknote, Armchair, Clock, ArrowLeft, MessageCircle, MapPin, CheckCircle, MapPinPlus, BookOpen, CreditCard, Navigation, Map } from 'lucide-react';
import LocationPickerModal from './LocationPickerModal';

interface CheckoutFormProps {
    deliveryMethod: DeliveryMethod;
    setDeliveryMethod: (method: DeliveryMethod) => void;
    paymentMethod: 'cash' | 'ledger' | 'online';
    setPaymentMethod: (method: 'cash' | 'ledger' | 'online') => void;
    formData: any;
    setFormData: (data: any) => void;
    selectedAddressId: string | null;
    setSelectedAddressId: (id: string | null) => void;
    showInputs: boolean;
}

export default function CheckoutForm({
    deliveryMethod,
    setDeliveryMethod,
    paymentMethod,
    setPaymentMethod,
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
    const [isLocating, setIsLocating] = useState(false);
    const [isMapOpen, setIsMapOpen] = useState(false);

    const handleGetLocation = () => {
        if (!navigator.geolocation) {
            alert("Geolocation is not supported by your browser");
            return;
        }
        setIsLocating(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                setFormData((prev: any) => ({
                    ...prev,
                    coordinates: { lat: latitude, lng: longitude }
                }));
                setIsLocating(false);
            },
            (error) => {
                console.error("Error getting location", error);
                alert("Unable to retrieve your location. Please check your browser permissions.");
                setIsLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    };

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
                else if (settings.orderMethods.dineIn && tableNumber) setDeliveryMethod('dine_in');
            } else if (deliveryMethod === 'pickup' && !settings.orderMethods.pickup) {
                if (settings.orderMethods.delivery) setDeliveryMethod('delivery');
                else if (settings.orderMethods.dineIn && tableNumber) setDeliveryMethod('dine_in');
            }
        }
    }, [settings, deliveryMethod, tableNumber, isCounterOrder]);

    const getCashLabel = () => {
        if (deliveryMethod === 'delivery') return 'Cash on Delivery';
        if (deliveryMethod === 'pickup') return 'Pay at Store';
        if (deliveryMethod === 'dine_in') return 'Pay at Table / Counter';
        return 'Pay at Counter';
    };

    return (
        <div className="flex flex-col gap-8">
            {/* Delivery Method */}
            <section className="flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-dark/10 shadow-lg">
                <h3 className="text-xl font-bold text-main flex items-center gap-3 border-b border-dark/5 pb-4">
                    <Truck className="text-primary" />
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
                                <Banknote size={16} />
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
                    <div className={`flex items-start gap-4 p-5 rounded-xl border ${deliveryMethod === 'dine_in' ? 'bg-primary/5 border-primary/30' : 'bg-darker border-primary/20'}`}>
                        <div className={`p-2.5 rounded-full border ${deliveryMethod === 'dine_in' ? 'bg-primary/20 text-primary border-primary/30' : 'bg-primary/10 text-primary border-primary/20'}`}>
                            {deliveryMethod === 'dine_in' ? <Armchair size={24} /> : <Clock size={24} />}
                        </div>
                        <div>
                            <p className="text-base font-semibold text-main tracking-wide whitespace-nowrap">
                                {deliveryMethod === 'delivery' ? 'As soon as possible' :
                                    isCounterOrder ? 'Counter Kiosk' :
                                        deliveryMethod === 'pickup' ? 'As soon as possible' :
                                            `Table ${tableNumber}`}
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

            {/* Payment Method - Only show if Ledger is enabled or others exist */}
            <section className="flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-dark/10 shadow-lg">
                <h3 className="text-xl font-bold text-main flex items-center gap-3 border-b border-dark/5 pb-4">
                    <Banknote className="text-primary" />
                    Payment Method
                </h3>
                <div className="flex flex-col gap-4">
                    <div className="flex h-14 w-full items-center justify-center rounded-xl bg-dark shadow-inner p-1.5 border border-dark/5 gap-1.5 overflow-hidden">
                        <button
                            onClick={() => setPaymentMethod('cash')}
                            className={`flex h-full grow items-center justify-center font-bold text-[9px] md:text-[11px] tracking-tight uppercase transition-all duration-300 rounded-lg cursor-pointer px-2 ${paymentMethod === 'cash' ? 'bg-primary text-white shadow-md' : 'text-muted'}`}
                        >
                            {getCashLabel()}
                        </button>

                        <button
                            onClick={() => setPaymentMethod('online')}
                            className={`flex h-full grow items-center justify-center font-bold text-[9px] md:text-[11px] tracking-tight uppercase transition-all duration-300 rounded-lg cursor-pointer px-2 ${paymentMethod === 'online' ? 'bg-primary text-white shadow-md' : 'text-muted'}`}
                        >
                            <span className="flex items-center gap-1">
                                <CreditCard size={14} />
                                Online
                            </span>
                        </button>

                        {profile?.isLedgerEnabled && (
                            <button
                                onClick={() => setPaymentMethod('ledger')}
                                className={`flex h-full grow items-center justify-center font-bold text-[9px] md:text-[11px] tracking-tight uppercase transition-all duration-300 rounded-lg cursor-pointer px-2 ${paymentMethod === 'ledger' ? 'bg-indigo-500 text-white shadow-md' : 'text-muted'}`}
                            >
                                <span className="flex items-center gap-1">
                                    <BookOpen size={14} />
                                    Khata
                                </span>
                            </button>
                        )}
                    </div>

                    <div className="mt-1">
                        <div className={`flex items-start gap-4 p-5 rounded-xl border ${paymentMethod === 'ledger' ? 'bg-indigo-500/5 border-indigo-500/30' : paymentMethod === 'online' ? 'bg-primary/5 border-primary/30' : 'bg-darker border-primary/20'}`}>
                            <div className={`p-2.5 rounded-full border ${paymentMethod === 'ledger' ? 'bg-indigo-500/20 text-indigo-500 border-indigo-500/30' : 'bg-primary/10 text-primary border-primary/20'}`}>
                                {paymentMethod === 'ledger' ? <BookOpen size={24} /> : paymentMethod === 'online' ? <CreditCard size={24} /> : <Banknote size={24} />}
                            </div>
                            <div>
                                <p className="text-base font-semibold text-main tracking-wide whitespace-nowrap">
                                    {paymentMethod === 'cash' ? getCashLabel() : paymentMethod === 'online' ? 'Online / Card' : 'Khata / Ledger'}
                                </p>
                                <p className="text-sm text-muted mt-1">
                                    {paymentMethod === 'cash'
                                        ? `Pay directly with cash ${deliveryMethod === 'delivery' ? 'at your doorstep' : 'at our counter'} when you receive your meal.`
                                        : paymentMethod === 'online'
                                            ? 'Pay at the counter using your mobile app (EasyPaisa/JazzCash) or Card.'
                                            : 'Order on credit and settle your dues later through your personal house account (Khata).'}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Contact & Address Details */}
            <section className="flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-dark/10 shadow-lg">
                <h3 className="text-xl font-bold text-main flex items-center gap-3 border-b border-dark/5 pb-4">
                    <div className="text-primary"><Truck size={24} /></div>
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
                                    <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-1" />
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
                                    className="w-full rounded-xl border-none bg-darker h-12 px-4 text-base focus:ring-1 focus:ring-primary outline-none transition-all text-main placeholder:text-muted hover:bg-dark"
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
                                    className="w-full rounded-xl border-none bg-darker h-12 px-4 text-base focus:ring-1 focus:ring-primary outline-none transition-all text-main placeholder:text-muted hover:bg-dark"
                                    placeholder="+92 3XX XXXXXXX"
                                    type="tel"
                                />
                            </label>

                            <label className="flex flex-col gap-2 group">
                                <span className="text-xs font-semibold text-primary uppercase tracking-wider pl-1 font-sans">WhatsApp Number</span>
                                <div className="relative">
                                    <MessageCircle className="absolute right-4 top-3 text-[#25D366]" />
                                    <input
                                        name="whatsappNumber"
                                        value={formData.whatsappNumber}
                                        onChange={handleInputChange}
                                        className="w-full rounded-xl border-none bg-darker h-12 px-4 text-base focus:ring-1 focus:ring-primary outline-none transition-all text-main placeholder:text-muted hover:bg-dark"
                                        placeholder="+92 3XX XXXXXXX"
                                        type="tel"
                                    />
                                </div>
                            </label>

                            {deliveryMethod === 'delivery' && (
                                <div className="flex flex-col gap-2 md:col-span-2 group">
                                    <span className="text-xs font-semibold text-primary uppercase tracking-wider pl-1 font-sans">Delivery Address</span>
                                    <div className="relative flex items-center">
                                        <MapPin className="absolute left-4 top-3 text-primary/70" />
                                        <input
                                            name="address"
                                            value={formData.address}
                                            onChange={handleInputChange}
                                            className="w-full rounded-xl border-none bg-darker h-12 pl-12 pr-14 text-base focus:ring-1 focus:ring-primary outline-none transition-all text-main placeholder:text-muted hover:bg-dark"
                                            placeholder="Enter your street address, suite etc."
                                            type="text"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleGetLocation}
                                            disabled={isLocating}
                                            title="Use Current Location"
                                            className={`absolute right-2 p-1.5 rounded-lg transition-all cursor-pointer ${formData.coordinates ? 'bg-green-500/20 text-green-500' : 'bg-primary/10 text-primary hover:bg-primary/20'} ${isLocating ? 'animate-pulse opacity-50 cursor-not-allowed' : ''}`}
                                        >
                                            <Navigation size={20} className={isLocating ? 'animate-spin' : ''} />
                                        </button>
                                    </div>
                                    {/* Pick on Map + GPS status row */}
                                    <div className="flex items-center justify-between">
                                        <button
                                            type="button"
                                            onClick={() => setIsMapOpen(true)}
                                            className="flex items-center gap-1.5 text-[11px] font-bold text-primary hover:text-primary/80 transition-colors cursor-pointer ml-1"
                                        >
                                            <Map size={14} />
                                            Pick on Map
                                        </button>
                                        {formData.coordinates && (
                                            <span className="text-[10px] text-green-500 font-bold tracking-wider uppercase">✓ GPS Attached</span>
                                        )}
                                    </div>
                                    <LocationPickerModal
                                        isOpen={isMapOpen}
                                        onClose={() => setIsMapOpen(false)}
                                        initialCoords={formData.coordinates}
                                        onConfirm={(coords) => {
                                            setFormData((prev: any) => ({
                                                ...prev,
                                                coordinates: coords
                                            }));
                                        }}
                                    />
                                </div>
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
                                    <MessageCircle size={16} className="text-[#25D366]" />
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
                                                    <CheckCircle size={16} className="text-primary" />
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
                                            <MapPinPlus className="text-muted group-hover:text-primary" />
                                            <span className="text-xs font-bold text-muted group-hover:text-primary tracking-widest uppercase">Add New One</span>
                                        </button>
                                    )}
                                </div>

                                {/* GPS Location Attachment */}
                                <div className="flex items-center gap-2 mt-1 p-2.5 rounded-xl bg-darker border border-dark/5">
                                    <MapPin size={14} className="text-primary shrink-0" />
                                    <span className="text-[10px] text-muted font-medium flex-1 truncate">
                                        {formData.coordinates ? `📍 ${formData.coordinates.lat.toFixed(4)}, ${formData.coordinates.lng.toFixed(4)}` : 'Attach location for rider'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleGetLocation}
                                        disabled={isLocating}
                                        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer shrink-0 ${
                                            formData.coordinates
                                                ? 'bg-green-500/15 text-green-500 border border-green-500/20'
                                                : 'bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20'
                                        } ${isLocating ? 'animate-pulse opacity-50 cursor-not-allowed' : ''}`}
                                    >
                                        <Navigation size={10} className={isLocating ? 'animate-spin' : ''} />
                                        {formData.coordinates ? '✓' : 'GPS'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setIsMapOpen(true)}
                                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 transition-all cursor-pointer shrink-0"
                                    >
                                        <Map size={10} />
                                        Map
                                    </button>
                                </div>
                                <LocationPickerModal
                                    isOpen={isMapOpen}
                                    onClose={() => setIsMapOpen(false)}
                                    initialCoords={formData.coordinates}
                                    onConfirm={(coords) => {
                                        setFormData((prev: any) => ({
                                            ...prev,
                                            coordinates: coords
                                        }));
                                    }}
                                />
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
                            className="w-full rounded-xl border-none bg-darker p-4 h-24 text-base focus:ring-1 focus:ring-primary outline-none resize-none transition-all text-main placeholder:text-muted hover:bg-dark font-sans"
                            placeholder="Gate code, landmark, etc."
                        ></textarea>
                    </label>
                )}
            </section>
        </div>
    );
}
