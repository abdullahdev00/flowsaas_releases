import { useState } from 'react';
import { doc, setDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { useAuthStore } from '../../../store/useAuthStore';
import ConfirmationModal from '../../ui/ConfirmationModal';
import { useUserProfileStore } from '../../../store/useUserProfileStore';
import { MapPin, Plus, MapPinOff, Edit, Trash2, Home, Briefcase, MapPinPlus, Save } from 'lucide-react';

interface Address {
    id: string;
    label: string; // e.g., 'Home', 'Office'
    address: string;
}

export default function SavedAddresses() {
    const { user } = useAuthStore();
    const { profile, updateProfile } = useUserProfileStore();
    const [isAdding, setIsAdding] = useState(false);

    // Form states
    const [editingAddress, setEditingAddress] = useState<Address | null>(null);
    const [newLabel, setNewLabel] = useState('Home');
    const [newAddress, setNewAddress] = useState('');
    const [actionLoading, setActionLoading] = useState(false);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [addressToDelete, setAddressToDelete] = useState<Address | null>(null);

    const addresses = profile?.addresses || [];

    const handleStartEdit = (addr: Address) => {
        setEditingAddress(addr);
        setNewLabel(addr.label);
        setNewAddress(addr.address);
        setIsAdding(true);
    };

    const handleCancelForm = () => {
        setIsAdding(false);
        setEditingAddress(null);
        setNewAddress('');
        setNewLabel('Home');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user?.uid || !newAddress) return;

        setActionLoading(true);

        try {
            const userRef = doc(db, "users", user.uid);

            if (editingAddress) {
                // UPDATE Existing
                const updatedAddresses = addresses.map(a =>
                    a.id === editingAddress.id
                        ? { ...a, label: newLabel, address: newAddress }
                        : a
                );
                await setDoc(userRef, { addresses: updatedAddresses }, { merge: true });
                updateProfile({ addresses: updatedAddresses });
            } else {
                // ADD New
                const newAddrObj: Address = {
                    id: Date.now().toString(),
                    label: newLabel,
                    address: newAddress
                };
                await setDoc(userRef, {
                    addresses: arrayUnion(newAddrObj)
                }, { merge: true });
                updateProfile({ addresses: [...addresses, newAddrObj] });
            }

            handleCancelForm();
        } catch (error) {
            console.error("Error saving address:", error);
        } finally {
            setActionLoading(false);
        }
    };

    const confirmDelete = (addr: Address) => {
        setAddressToDelete(addr);
        setDeleteModalOpen(true);
    };

    const handleDeleteAddress = async () => {
        if (!user?.uid || !addressToDelete) return;

        setActionLoading(true);
        try {
            const userRef = doc(db, "users", user.uid);
            await setDoc(userRef, {
                addresses: arrayRemove(addressToDelete)
            }, { merge: true });
            updateProfile({ addresses: addresses.filter(a => a.id !== addressToDelete.id) });
            setDeleteModalOpen(false);
            setAddressToDelete(null);
        } catch (error) {
            console.error("Error deleting address:", error);
        } finally {
            setActionLoading(false);
        }
    };


    return (
        <div className="mb-10">
            <ConfirmationModal
                isOpen={deleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={handleDeleteAddress}
                title="Remove Address"
                message="Are you sure you want to remove this saved address? This action cannot be undone."
                confirmText="Remove"
                isLoading={actionLoading}
            />

            {/* Add Button */}
            {addresses.length > 0 && addresses.length < 2 && !isAdding && (
                <div className="flex justify-end mb-3">
                    <button
                        onClick={() => setIsAdding(true)}
                        className="flex items-center gap-1.5 text-[10px] sm:text-xs font-bold text-primary hover:text-primary/80 transition-colors cursor-pointer uppercase tracking-wider"
                    >
                        <Plus size={14} /> Add New
                    </button>
                </div>
            )}

            {/* Empty State */}
            {!isAdding && addresses.length === 0 && (
                <div className="bg-darker/30 border border-dashed border-dark/15 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center">
                    <div className="size-14 rounded-full bg-dark/5 flex items-center justify-center mb-4">
                        <MapPinOff className="size-7 text-muted/30" />
                    </div>
                    <h4 className="text-main font-bold text-sm sm:text-base mb-1">No Addresses Saved</h4>
                    <p className="text-muted text-xs sm:text-sm max-w-xs mb-5">Add a delivery address to checkout faster.</p>
                    <button
                        onClick={() => setIsAdding(true)}
                        className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold uppercase tracking-widest text-[10px] hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 cursor-pointer"
                    >
                        Add Address
                    </button>
                </div>
            )}

            {/* Address Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {!isAdding && addresses.map((addr) => (
                    <div key={addr.id} className="bg-surface border border-dark/10 rounded-xl p-3.5 sm:p-4 relative group transition-all hover:border-primary/30 shadow-sm">
                        <div className="flex items-start gap-3">
                            <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                                {addr.label === 'Home' ? <Home size={16} /> : addr.label === 'Office' ? <Briefcase size={16} /> : <MapPin size={16} />}
                            </div>
                            <div className="flex-1 min-w-0">
                                <span className="font-bold text-main text-sm">{addr.label}</span>
                                <p className="text-muted text-xs sm:text-sm leading-relaxed mt-0.5 line-clamp-2">
                                    {addr.address}
                                </p>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                    onClick={() => handleStartEdit(addr)}
                                    className="text-muted hover:text-primary p-1.5 rounded-lg hover:bg-primary/10 transition-colors cursor-pointer"
                                    title="Edit"
                                >
                                    <Edit size={14} />
                                </button>
                                <button
                                    onClick={() => confirmDelete(addr)}
                                    className="text-muted hover:text-danger p-1.5 rounded-lg hover:bg-danger/10 transition-colors cursor-pointer"
                                    title="Delete"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Add/Edit Address Form */}
            {isAdding && (
                <div className="mt-3 bg-surface border border-primary/20 rounded-2xl p-5 sm:p-6 animate-in fade-in slide-in-from-top-4 shadow-lg relative overflow-hidden">
                    <h4 className="text-base sm:text-lg font-bold text-main mb-5 flex items-center gap-2">
                        {editingAddress ? <Edit size={18} className="text-primary" /> : <MapPinPlus size={18} className="text-primary" />}
                        {editingAddress ? 'Edit Address' : 'Add New Address'}
                    </h4>

                    <form onSubmit={handleSubmit} className="flex flex-col gap-5 relative z-10">
                        <div className="space-y-2.5">
                            <label className="text-main font-bold uppercase tracking-widest text-[10px] ml-0.5">
                                Label
                            </label>
                            <div className="flex flex-wrap gap-2">
                                {['Home', 'Office', 'Other'].map(l => (
                                    <button
                                        key={l}
                                        type="button"
                                        onClick={() => setNewLabel(l)}
                                        className={`px-4 sm:px-5 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all cursor-pointer ${newLabel === l
                                            ? 'bg-primary text-white border-primary shadow-md shadow-primary/20'
                                            : 'bg-darker text-muted border-dark/10 hover:border-primary/30'
                                            }`}
                                    >
                                        {l}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-2.5">
                            <label className="text-main font-bold uppercase tracking-widest text-[10px] ml-0.5">
                                Full Delivery Address
                            </label>
                            <textarea
                                value={newAddress}
                                onChange={(e) => setNewAddress(e.target.value)}
                                className="w-full bg-darker border border-dark/10 rounded-xl p-3.5 text-main text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all min-h-[90px] placeholder:text-muted/50"
                                placeholder="e.g. House No. 123, Street 45, Gulberg, Lahore"
                                required
                            />
                        </div>

                        <div className="flex justify-end gap-3 mt-1">
                            <button
                                type="button"
                                onClick={handleCancelForm}
                                className="px-5 py-2.5 text-muted text-[10px] font-bold uppercase tracking-widest hover:text-main transition-colors cursor-pointer rounded-xl border border-dark/10 hover:border-dark/20"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={actionLoading}
                                className="px-6 py-2.5 bg-primary text-white text-[10px] font-bold uppercase tracking-widest rounded-xl hover:bg-primary/90 transition-all disabled:opacity-50 shadow-lg shadow-primary/20 cursor-pointer flex items-center gap-2"
                            >
                                {actionLoading ? (
                                    <span className="size-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                                ) : (
                                    <Save size={14} />
                                )}
                                {actionLoading ? 'Saving...' : editingAddress ? 'Update' : 'Save'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
