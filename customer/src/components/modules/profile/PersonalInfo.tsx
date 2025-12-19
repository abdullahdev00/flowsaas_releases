import { useState, useEffect, useMemo } from 'react';
import { updateProfile } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../../../lib/firebase';
import { useAuthStore } from '../../../store/useAuthStore';
import { useUserProfileStore } from '../../../store/useUserProfileStore';

export default function PersonalInfo() {
    const { user } = useAuthStore();
    const { profile, updateProfile: updateLocalProfile } = useUserProfileStore();
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

    // Form states
    const [fullName, setFullName] = useState("");
    const [phoneNumber, setPhoneNumber] = useState("");
    const [whatsappNumber, setWhatsappNumber] = useState("");

    // Track initial values for change detection
    const [initialValues, setInitialValues] = useState({ fullName: "", phoneNumber: "", whatsappNumber: "" });

    // Initialize form data when profile loads
    useEffect(() => {
        if (profile) {
            const initial = {
                fullName: profile.displayName || "",
                phoneNumber: profile.phoneNumber || "",
                whatsappNumber: profile.whatsappNumber || ""
            };
            setFullName(initial.fullName);
            setPhoneNumber(initial.phoneNumber);
            setWhatsappNumber(initial.whatsappNumber);
            setInitialValues(initial);
        }
    }, [profile]);

    // Check if form is valid and has changes
    const pakPhoneRegex = /^03\d{9}$/;
    const isFormValid = useMemo(() => {
        const cleanPhone = phoneNumber.replace(/[\s-]/g, '');
        const cleanWhatsapp = whatsappNumber.replace(/[\s-]/g, '');

        // Check if phone numbers are valid (if provided)
        const phoneValid = !phoneNumber || pakPhoneRegex.test(cleanPhone);
        const whatsappValid = !whatsappNumber || pakPhoneRegex.test(cleanWhatsapp);

        // Check if there are actual changes
        const hasChanges =
            fullName !== initialValues.fullName ||
            phoneNumber !== initialValues.phoneNumber ||
            whatsappNumber !== initialValues.whatsappNumber;

        return phoneValid && whatsappValid && hasChanges && fullName.trim().length > 0;
    }, [fullName, phoneNumber, whatsappNumber, initialValues]);

    if (!user) return null;

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage(null);
        setSuccess(false);

        // Pakistani Phone Regex Validation
        const cleanPhone = phoneNumber.replace(/[\s-]/g, '');
        const cleanWhatsapp = whatsappNumber.replace(/[\s-]/g, '');

        if (phoneNumber && !pakPhoneRegex.test(cleanPhone)) {
            setMessage({ type: 'error', text: "Please enter a valid Pakistani phone number (e.g., 03001234567)" });
            return;
        }

        if (whatsappNumber && !pakPhoneRegex.test(cleanWhatsapp)) {
            setMessage({ type: 'error', text: "Please enter a valid Pakistani WhatsApp number (e.g., 03001234567)" });
            return;
        }

        setLoading(true);

        try {
            const displayName = fullName.trim();

            // 1. Update Firebase Auth Profile (Display Name)
            if (auth.currentUser) {
                await updateProfile(auth.currentUser, {
                    displayName: displayName
                });
            }

            // 2. Update Firestore Document (Name, Phone & WhatsApp)
            const userRef = doc(db, "users", user.uid);
            await updateDoc(userRef, {
                displayName: displayName,
                phoneNumber: cleanPhone,
                whatsappNumber: cleanWhatsapp,
                updatedAt: new Date()
            });

            // 3. Update local profile store
            updateLocalProfile({
                displayName: displayName,
                phoneNumber: cleanPhone,
                whatsappNumber: cleanWhatsapp,
            });

            // Update initial values to reflect saved state
            setInitialValues({ fullName: displayName, phoneNumber: cleanPhone, whatsappNumber: cleanWhatsapp });

            setSuccess(true);
            setTimeout(() => setSuccess(false), 3000);

        } catch (error: any) {
            console.error("Error updating profile:", error);
            setMessage({ type: 'error', text: "Failed to update profile. " + error.message });
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
            <div className="lg:col-span-2 flex items-center justify-between border-b border-white/10 pb-4 mb-4">
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary">badge</span>
                    Personal Information
                </h3>
                {message && message.type === 'error' && (
                    <span className="text-sm font-medium text-red-500">
                        {message.text}
                    </span>
                )}
            </div>

            <div className="flex flex-col gap-2 lg:col-span-2">
                <label className="text-gray-400 text-sm font-medium ml-1">Full Name</label>
                <div className="relative group">
                    <input
                        className="w-full bg-surface border border-white/10 text-white rounded-xl h-14 px-4 focus:ring-2 focus:ring-primary/50 focus:border-primary focus:outline-none transition-all placeholder:text-gray-600"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        required
                        placeholder="e.g. Abdullah Hafiz"
                    />
                    <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none group-focus-within:text-primary transition-colors">person</span>
                </div>
            </div>

            <div className="flex flex-col gap-2">
                <label className="text-gray-400 text-sm font-medium ml-1">Email Address</label>
                <div className="relative group">
                    <input className="w-full bg-[#050505] border border-white/5 text-gray-500 rounded-xl h-14 px-4 cursor-not-allowed focus:outline-none" readOnly type="email" value={user.email || ""} />
                    <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-gray-500/50 pointer-events-none">lock</span>
                </div>
                <p className="text-xs text-gray-500 ml-1">Contact support to change your email address.</p>
            </div>

            <div className="flex flex-col gap-2">
                <label className="text-gray-400 text-sm font-medium ml-1">Phone Number</label>
                <div className="relative group">
                    <input
                        className="w-full bg-surface border border-white/10 text-white rounded-xl h-14 px-4 focus:ring-2 focus:ring-primary/50 focus:border-primary focus:outline-none transition-all placeholder:text-gray-600"
                        type="tel"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="03001234567"
                    />
                    <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none group-focus-within:text-primary transition-colors">call</span>
                </div>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-2">
                <div className="flex items-center justify-between">
                    <label className="text-gray-400 text-sm font-medium ml-1">WhatsApp Number</label>
                    <button
                        type="button"
                        onClick={() => setWhatsappNumber(phoneNumber)}
                        className="text-xs text-primary hover:text-primary-light font-medium flex items-center gap-1 transition-colors cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[14px]">content_copy</span>
                        Same as Phone
                    </button>
                </div>
                <div className="relative group">
                    <input
                        className="w-full bg-surface border border-white/10 text-white rounded-xl h-14 px-4 focus:ring-2 focus:ring-primary/50 focus:border-primary focus:outline-none transition-all placeholder:text-gray-600"
                        type="tel"
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        placeholder="03001234567"
                    />
                    <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none group-focus-within:text-primary transition-colors filled">chat</span>
                </div>
                <p className="text-xs text-gray-500 ml-1">We'll use this number to send order updates via WhatsApp.</p>
            </div>

            <div className="lg:col-span-2 flex justify-end mt-4">
                <button
                    type="submit"
                    disabled={loading || !isFormValid}
                    className={`font-bold py-3 px-8 rounded-xl transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer ${success
                            ? 'bg-primary text-black shadow-primary/20 hover:bg-primary-light'
                            : 'bg-primary hover:bg-primary-light text-black shadow-primary/20'
                        }`}
                >
                    {loading ? (
                        <span className="size-5 border-2 border-black/30 border-t-black rounded-full animate-spin"></span>
                    ) : success ? (
                        <span className="material-symbols-outlined">check</span>
                    ) : (
                        <span className="material-symbols-outlined">save</span>
                    )}
                    {success ? 'Saved' : 'Save Changes'}
                </button>
            </div>
        </form>
    );
}
