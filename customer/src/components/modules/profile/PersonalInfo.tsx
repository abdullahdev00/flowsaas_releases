import { useState, useEffect, useMemo } from 'react';
import { updateProfile } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../../../lib/firebase';
import { useAuthStore } from '../../../store/useAuthStore';
import { useUserProfileStore } from '../../../store/useUserProfileStore';
import { IdCard, User, Lock, Phone, Copy, MessageCircle, Check, Save } from 'lucide-react';
import ConfirmationModal from '../../ui/ConfirmationModal';
import { collection, query, where, getDocs, serverTimestamp, limit } from 'firebase/firestore';

export default function PersonalInfo() {
    const { user } = useAuthStore();
    const { profile, updateProfile: updateLocalProfile } = useUserProfileStore();
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [alertModal, setAlertModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'warning' as 'warning' | 'danger' | 'info'
    });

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
        setSuccess(false);

        // Lebanese/Pakistani Phone Cleaning (Remove any non-digit characters)
        let cleanPhone = phoneNumber.replace(/\D/g, '');
        let cleanWhatsapp = whatsappNumber.replace(/\D/g, '');

        // Normalize if it starts with 92 (Pakistan)
        if (cleanPhone.startsWith('92')) cleanPhone = '0' + cleanPhone.slice(2);
        if (cleanWhatsapp.startsWith('92')) cleanWhatsapp = '0' + cleanWhatsapp.slice(2);

        if (cleanPhone && !pakPhoneRegex.test(cleanPhone)) {
            setAlertModal({ isOpen: true, title: 'Invalid Phone', message: "Please enter a valid phone number (e.g., 03001234567)", type: 'warning' });
            setLoading(false);
            return;
        }

        if (cleanWhatsapp && !pakPhoneRegex.test(cleanWhatsapp)) {
            setAlertModal({ isOpen: true, title: 'Invalid WhatsApp', message: "Please enter a valid WhatsApp number (e.g., 03001234567)", type: 'warning' });
            setLoading(false);
            return;
        }

        setLoading(true);

        try {
            // Check for uniqueness if phone or whatsapp changed
            if (cleanPhone !== initialValues.phoneNumber || cleanWhatsapp !== initialValues.whatsappNumber) {
                const searchValues = [];
                if (cleanPhone && cleanPhone !== initialValues.phoneNumber) searchValues.push(cleanPhone);
                if (cleanWhatsapp && cleanWhatsapp !== initialValues.whatsappNumber) searchValues.push(cleanWhatsapp);

                if (searchValues.length > 0) {
                    // We need to check both fields across all users EXCEPT current one
                    // Handling both String and Number types for legacy data
                    const searchNumbers = searchValues.map(v => Number(v)).filter(n => !isNaN(n));

                    const [phoneStrSnap, phoneNumSnap, whatsappStrSnap, whatsappNumSnap] = await Promise.all([
                        getDocs(query(collection(db, "users"), where("phoneNumber", "in", searchValues), limit(1))),
                        searchNumbers.length > 0 ? getDocs(query(collection(db, "users"), where("phoneNumber", "in", searchNumbers), limit(1))) : { docs: [] },
                        getDocs(query(collection(db, "users"), where("whatsappNumber", "in", searchValues), limit(1))),
                        searchNumbers.length > 0 ? getDocs(query(collection(db, "users"), where("whatsappNumber", "in", searchNumbers), limit(1))) : { docs: [] }
                    ]);

                    const conflict = [
                        ...phoneStrSnap.docs,
                        ...(phoneNumSnap as any).docs,
                        ...whatsappStrSnap.docs,
                        ...(whatsappNumSnap as any).docs
                    ].find(d => d.id !== user.uid);

                    if (conflict) {
                        setAlertModal({ isOpen: true, title: 'Number Conflict', message: "This number is already registered with another account.", type: 'danger' });
                        setLoading(false);
                        return;
                    }
                }
            }

            const displayName = fullName.trim();

            // 1. Update Firebase Auth Profile (Display Name)
            if (auth.currentUser) {
                await updateProfile(auth.currentUser, {
                    displayName: displayName
                });
            }

            // 2. Update Firestore Document (Name, Phone & WhatsApp)
            // Using setDoc with merge: true to ensure document is created if it doesn't exist
            const userRef = doc(db, "users", user.uid);

            // We include email to ensure it's never missing
            // We only set createdAt if it doesn't exist in our current profile state
            const updateData: any = {
                displayName: displayName,
                phoneNumber: cleanPhone,
                whatsappNumber: cleanWhatsapp,
                updatedAt: serverTimestamp()
            };

            // Only send email if it's missing in the doc (for new profiles)
            if (!profile?.email) {
                updateData.email = user.email;
            }

            // Only send createdAt if it's missing
            if (!profile?.createdAt) {
                updateData.createdAt = serverTimestamp();
            }

            await setDoc(userRef, updateData, { merge: true });

            // 3. Update local profile store
            updateLocalProfile({
                displayName: displayName,
                email: user.email || "",
                phoneNumber: cleanPhone,
                whatsappNumber: cleanWhatsapp,
                ...(!profile?.createdAt && { createdAt: new Date() } as any)
            });

            // Update initial values to reflect saved state
            setInitialValues({ fullName: displayName, phoneNumber: cleanPhone, whatsappNumber: cleanWhatsapp });

            setSuccess(true);
            setTimeout(() => setSuccess(false), 3000);

        } catch (error: any) {
            console.error("Error updating profile:", error);
            setAlertModal({ isOpen: true, title: 'Update Failed', message: "Failed to update profile. " + (error.message.includes('permission') ? 'Insufficient permissions.' : error.message), type: 'danger' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="relative">
            <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
                <div className="lg:col-span-2 flex flex-col sm:flex-row items-center justify-center sm:justify-between border-b border-dark/10 pb-4 mb-4 gap-2 text-center sm:text-left">
                    <h3 className="text-xl font-bold text-main flex items-center gap-2">
                        <IdCard className="text-primary" />
                        Personal Information
                    </h3>
                </div>

                <div className="flex flex-col gap-2 lg:col-span-2">
                    <label className="text-muted text-sm font-medium ml-1">Full Name</label>
                    <div className="relative group">
                        <input
                            className="w-full bg-darker border border-dark/10 text-main rounded-xl h-14 px-4 focus:ring-2 focus:ring-primary/50 focus:border-primary focus:outline-none transition-all placeholder:text-muted"
                            type="text"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required
                            placeholder="e.g. Abdullah Hafiz"
                        />
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none group-focus-within:text-primary transition-colors">
                            <User />
                        </div>
                    </div>
                </div>

                <div className="flex flex-col gap-2">
                    <label className="text-muted text-sm font-medium ml-1">Email Address</label>
                    <div className="relative group">
                        <input className="w-full bg-dark/5 border border-dark/5 text-muted rounded-xl h-14 px-4 cursor-not-allowed focus:outline-none" readOnly type="email" value={user.email || ""} />
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 text-muted/50 pointer-events-none">
                            <Lock />
                        </div>
                    </div>
                    <p className="text-xs text-muted ml-1">Contact support to change your email address.</p>
                </div>

                <div className="flex flex-col gap-2">
                    <label className="text-muted text-sm font-medium ml-1">Phone Number</label>
                    <div className="relative group">
                        <input
                            className="w-full bg-darker border border-dark/10 text-main rounded-xl h-14 px-4 focus:ring-2 focus:ring-primary/50 focus:border-primary focus:outline-none transition-all placeholder:text-muted"
                            type="tel"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="03001234567"
                        />
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none group-focus-within:text-primary transition-colors">
                            <Phone />
                        </div>
                    </div>
                </div>

                <div className="flex flex-col gap-2 lg:col-span-2">
                    <div className="flex items-center justify-between">
                        <label className="text-muted text-sm font-medium ml-1">WhatsApp Number</label>
                        <button
                            type="button"
                            onClick={() => setWhatsappNumber(phoneNumber)}
                            className="text-xs text-primary hover:text-primary-light font-medium flex items-center gap-1 transition-colors cursor-pointer"
                        >
                            <Copy size={14} />
                            Same as Phone
                        </button>
                    </div>
                    <div className="relative group">
                        <input
                            className="w-full bg-darker border border-dark/10 text-main rounded-xl h-14 px-4 focus:ring-2 focus:ring-primary/50 focus:border-primary focus:outline-none transition-all placeholder:text-muted"
                            type="tel"
                            value={whatsappNumber}
                            onChange={(e) => setWhatsappNumber(e.target.value)}
                            placeholder="03001234567"
                        />
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none group-focus-within:text-primary transition-colors">
                            <MessageCircle className="fill-current" />
                        </div>
                    </div>
                    <p className="text-xs text-muted ml-1">We'll use this number to send order updates via WhatsApp.</p>
                </div>

                <div className="lg:col-span-2 flex justify-end mt-4">
                    <button
                        type="submit"
                        disabled={loading || !isFormValid}
                        className={`font-bold py-3 px-8 rounded-xl transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer ${success
                            ? 'bg-primary text-white shadow-primary/20 hover:bg-primary-light'
                            : 'bg-primary hover:bg-primary-light text-white shadow-primary/20'
                            }`}
                    >
                        {loading ? (
                            <span className="size-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                        ) : success ? (
                            <Check />
                        ) : (
                            <Save />
                        )}
                        {success ? 'Saved' : 'Save Changes'}
                    </button>
                </div>
            </form>

            <ConfirmationModal
                isOpen={alertModal.isOpen}
                onClose={() => setAlertModal(p => ({ ...p, isOpen: false }))}
                onConfirm={() => setAlertModal(p => ({ ...p, isOpen: false }))}
                title={alertModal.title}
                message={alertModal.message}
                confirmText="Got it"
                cancelText="Close"
                variant={alertModal.type === 'danger' ? 'danger' : 'primary'}
                icon={(alertModal.type === 'danger' || alertModal.type === 'warning') ? 'warning' : 'info'}
            />
        </div>
    );
}
