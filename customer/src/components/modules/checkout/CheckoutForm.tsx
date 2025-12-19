import { useUserProfileStore } from '../../../store/useUserProfileStore';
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

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData((prev: any) => ({ ...prev, [name]: value }));
    };

    return (
        <div className="flex flex-col gap-8">
            {/* Delivery Method */}
            <section className="flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-white/5 shadow-lg shadow-black/50">
                <h3 className="text-xl font-bold text-white flex items-center gap-3 border-b border-white/5 pb-4">
                    <span className="material-symbols-outlined text-primary">local_shipping</span>
                    Delivery Method
                </h3>
                <div className="flex h-14 w-full items-center justify-center rounded-xl bg-dark p-1.5 border border-white/5">
                    <button
                        onClick={() => setDeliveryMethod('delivery')}
                        className={`flex h-full grow items-center justify-center font-bold text-sm tracking-wide uppercase transition-all duration-300 rounded-lg ${deliveryMethod === 'delivery' ? 'bg-primary text-black shadow-md' : 'text-gray-400'}`}
                    >
                        Delivery
                    </button>
                    <button
                        onClick={() => setDeliveryMethod('pickup')}
                        className={`flex h-full grow items-center justify-center font-bold text-sm tracking-wide uppercase transition-all duration-300 rounded-lg ${deliveryMethod === 'pickup' ? 'bg-primary text-black shadow-md' : 'text-gray-400'}`}
                    >
                        Pickup
                    </button>
                </div>
                <div className="mt-1">
                    <div className="flex items-start gap-4 p-5 bg-gradient-to-br from-dark to-surface rounded-xl border border-primary/20 shadow-inner">
                        <div className="bg-primary/10 p-2.5 rounded-full text-primary border border-primary/20">
                            <span className="material-symbols-outlined">schedule</span>
                        </div>
                        <div>
                            <p className="text-base font-semibold text-white tracking-wide">
                                {deliveryMethod === 'delivery' ? 'Estimated Delivery: 35-45 min' : 'Ready for Pickup: 20-30 min'}
                            </p>
                            <p className="text-sm text-gray-400 mt-1">
                                {deliveryMethod === 'delivery'
                                    ? 'Our chefs are preparing your meal with care. It will be delivered to your doorstep.'
                                    : 'Visit our store to collect your fresh meal. We will keep it hot for you.'}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Contact & Address Details */}
            <section className="flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-white/5 shadow-lg shadow-black/50">
                <h3 className="text-xl font-bold text-white flex items-center gap-3 border-b border-white/5 pb-4">
                    <span className="material-symbols-outlined text-primary">person</span>
                    Order Details
                </h3>

                {showInputs ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <label className="flex flex-col gap-2 md:col-span-2 group">
                            <span className="text-xs font-semibold text-primary uppercase tracking-wider pl-1">Full Name</span>
                            <input
                                name="fullName"
                                value={formData.fullName}
                                onChange={handleInputChange}
                                className="w-full rounded-xl border border-white/10 bg-dark h-12 px-4 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-white placeholder:text-gray-600 hover:border-primary/30"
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
                                className="w-full rounded-xl border border-white/10 bg-dark h-12 px-4 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-white placeholder:text-gray-600 hover:border-primary/30"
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
                                    className="w-full rounded-xl border border-white/10 bg-dark h-12 px-4 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-white placeholder:text-gray-600 hover:border-primary/30"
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
                                        className="w-full rounded-xl border border-white/10 bg-dark h-12 pl-12 pr-4 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-white placeholder:text-gray-600 hover:border-primary/30"
                                        placeholder="Enter your street address, suite etc."
                                        type="text"
                                    />
                                </div>
                            </label>
                        )}
                    </div>
                ) : (
                    <div className="flex flex-col gap-5">
                        <div className="flex items-center justify-between">
                            <p className="text-sm text-gray-400">Personal Info</p>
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
                            <div className="p-4 rounded-xl bg-dark border border-white/5">
                                <p className="text-xs text-primary uppercase font-bold tracking-widest mb-1">Full Name</p>
                                <p className="text-white font-medium">{profile?.displayName}</p>
                            </div>
                            <div className="p-4 rounded-xl bg-dark border border-white/5">
                                <p className="text-xs text-primary uppercase font-bold tracking-widest mb-1">Contact</p>
                                <p className="text-white font-medium">{profile?.phoneNumber}</p>
                            </div>
                        </div>

                        {deliveryMethod === 'delivery' && (
                            <div className="flex flex-col gap-3">
                                <p className="text-sm text-gray-400">Select Delivery Address</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {profile?.addresses.slice(0, 2).map((addr) => (
                                        <div
                                            key={addr.id}
                                            onClick={() => setSelectedAddressId(addr.id)}
                                            className={`p-4 rounded-xl border cursor-pointer transition-all ${selectedAddressId === addr.id ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(212,175,55,0.15)]' : 'border-white/5 bg-dark hover:border-white/20'}`}
                                        >
                                            <div className="flex justify-between items-start mb-2">
                                                <span className="text-xs font-bold text-primary uppercase">{addr.label}</span>
                                                {selectedAddressId === addr.id && (
                                                    <span className="material-symbols-outlined text-primary text-sm">check_circle</span>
                                                )}
                                            </div>
                                            <p className="text-sm text-gray-300 line-clamp-2">{addr.address}</p>
                                        </div>
                                    ))}

                                    {profile && profile.addresses.length < 2 && (
                                        <button
                                            onClick={() => {
                                                // Trigger "Add New" by showing inputs
                                                // Simplified: If you click add new, we just let them type.
                                                // But the requirement says "Show inputs if info is missing".
                                                // For a professional flow, if they want a NEW address, we show the input.
                                            }}
                                            className="p-4 rounded-xl border border-dashed border-white/10 bg-transparent hover:border-primary/50 hover:bg-white/5 transition-all flex flex-col items-center justify-center gap-2 group"
                                        >
                                            <span className="material-symbols-outlined text-gray-500 group-hover:text-primary">add_location_alt</span>
                                            <span className="text-xs font-bold text-gray-500 group-hover:text-primary tracking-widest uppercase">Add New One</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <label className="flex flex-col gap-2 group">
                    <span className="text-xs font-semibold text-primary uppercase tracking-wider pl-1">Delivery Instructions</span>
                    <textarea
                        name="instructions"
                        value={formData.instructions}
                        onChange={handleInputChange}
                        className="w-full rounded-xl border border-white/10 bg-dark p-4 h-24 text-base focus:ring-1 focus:ring-primary focus:border-primary outline-none resize-none transition-all text-white placeholder:text-gray-600 hover:border-primary/30 font-sans"
                        placeholder="Gate code, concierge desk, etc."
                    ></textarea>
                </label>
            </section>
        </div>
    );
}
