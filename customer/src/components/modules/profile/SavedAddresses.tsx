import { useState } from 'react';
import { doc, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { useAuthStore } from '../../../store/useAuthStore';
import ConfirmationModal from '../../ui/ConfirmationModal';
import { useUserProfileStore } from '../../../store/useUserProfileStore';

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
                await updateDoc(userRef, { addresses: updatedAddresses });
                updateProfile({ addresses: updatedAddresses });
            } else {
                // ADD New
                const newAddrObj: Address = {
                    id: Date.now().toString(),
                    label: newLabel,
                    address: newAddress
                };
                await updateDoc(userRef, {
                    addresses: arrayUnion(newAddrObj)
                });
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
            await updateDoc(userRef, {
                addresses: arrayRemove(addressToDelete)
            });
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

            <div className="flex justify-between items-end mb-6 border-b border-dark/10 pb-4">
                <div>
                    <h3 className="text-xl font-bold text-main flex items-center gap-2">
                        <span className="material-symbols-outlined text-primary">home_pin</span>
                        Saved Addresses
                    </h3>
                    <p className="text-sm text-muted mt-1">Manage delivery locations (Max 2).</p>
                </div>
                {addresses.length < 2 && !isAdding && (
                    <button
                        onClick={() => setIsAdding(true)}
                        className="text-primary text-sm font-bold hover:text-primary-light transition-colors flex items-center gap-1 cursor-pointer"
                    >
                        <span className="material-symbols-outlined text-[18px]">add</span> Add New
                    </button>
                )}
            </div>

            {/* Empty State */}
            {!isAdding && addresses.length === 0 && (
                <div className="bg-darker/50 border border-dashed border-dark/10 rounded-[2.5rem] p-12 flex flex-col items-center justify-center text-center">
                    <div className="size-20 rounded-full bg-dark/5 flex items-center justify-center mb-6">
                        <span className="material-symbols-outlined text-4xl text-muted/30">location_off</span>
                    </div>
                    <h4 className="text-main font-bold text-xl mb-3">No Addresses Saved</h4>
                    <p className="text-muted text-base max-w-xs mb-8">Add a delivery address to checkout faster and get your food delivered to your door.</p>
                    <button
                        onClick={() => setIsAdding(true)}
                        className="bg-primary text-white px-10 py-4 rounded-full font-black uppercase tracking-widest text-xs hover:bg-primary-light transition-all shadow-xl shadow-primary/20 cursor-pointer"
                    >
                        Add Address
                    </button>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {!isAdding && addresses.map((addr) => (
                    <div key={addr.id} className="bg-surface border border-dark/10 rounded-[2rem] p-6 relative group transition-all hover:border-primary/40 hover:bg-primary/[0.02] shadow-sm">
                        <div className="absolute top-6 right-6 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                                onClick={() => handleStartEdit(addr)}
                                className="text-muted hover:text-primary p-2 rounded-full hover:bg-primary/10 transition-colors cursor-pointer"
                                title="Edit Address"
                            >
                                <span className="material-symbols-outlined text-[20px]">edit</span>
                            </button>
                            <button
                                onClick={() => confirmDelete(addr)}
                                className="text-muted hover:text-danger p-2 rounded-full hover:bg-danger/10 transition-colors cursor-pointer"
                                title="Delete Address"
                            >
                                <span className="material-symbols-outlined text-[20px]">delete</span>
                            </button>
                        </div>
                        <div className="flex items-center gap-3 mb-4">
                            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                                <span className="material-symbols-outlined text-[20px] filled">
                                    {addr.label === 'Home' ? 'home' : addr.label === 'Office' ? 'work' : 'location_on'}
                                </span>
                            </div>
                            <span className="font-bold text-main text-lg">{addr.label}</span>
                        </div>
                        <p className="text-muted text-sm leading-relaxed pr-12">
                            {addr.address}
                        </p>
                    </div>
                ))}
            </div>

            {/* Add/Edit Address Form */}
            {isAdding && (
                <div className="mt-4 bg-surface border border-primary/20 rounded-[2.5rem] p-8 md:p-10 animate-in fade-in slide-in-from-top-4 shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-8 opacity-5 pointer-events-none">
                        <span className="material-symbols-outlined text-8xl text-primary">edit_location</span>
                    </div>

                    <h4 className="text-2xl font-black text-main mb-8 flex items-center gap-3">
                        <span className="material-symbols-outlined text-primary">{editingAddress ? 'edit' : 'add_location_alt'}</span>
                        {editingAddress ? 'Edit Address' : 'Add New Address'}
                    </h4>

                    <form onSubmit={handleSubmit} className="flex flex-col gap-8 relative z-10">
                        <div className="space-y-4">
                            <label className="text-main font-black uppercase italic tracking-widest text-xs ml-1 flex items-center gap-2">
                                <span className="size-1.5 rounded-full bg-primary animate-pulse"></span>
                                Select Label
                            </label>
                            <div className="flex flex-wrap gap-3">
                                {['Home', 'Office', 'Other'].map(l => (
                                    <button
                                        key={l}
                                        type="button"
                                        onClick={() => setNewLabel(l)}
                                        className={`px-8 py-3 rounded-full text-xs font-black uppercase tracking-widest border transition-all cursor-pointer ${newLabel === l
                                            ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20 scale-105'
                                            : 'bg-darker text-muted border-dark/10 hover:border-primary/40'
                                            }`}
                                    >
                                        {l}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-4">
                            <label className="text-main font-black uppercase italic tracking-widest text-xs ml-1 flex items-center gap-2">
                                <span className="size-1.5 rounded-full bg-primary animate-pulse"></span>
                                Full Delivery Address
                            </label>
                            <textarea
                                value={newAddress}
                                onChange={(e) => setNewAddress(e.target.value)}
                                className="w-full bg-darker border border-dark/10 rounded-2xl p-5 text-main text-base focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all min-h-[120px] placeholder:text-muted/50"
                                placeholder="e.g. House No. 123, Street 45, Gulberg, Lahore"
                                required
                            />
                        </div>

                        <div className="flex flex-col sm:flex-row justify-end gap-4 mt-4">
                            <button
                                type="button"
                                onClick={handleCancelForm}
                                className="order-2 sm:order-1 px-8 py-4 text-muted text-xs font-black uppercase tracking-widest hover:text-main transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={actionLoading}
                                className="order-1 sm:order-2 px-10 py-4 bg-primary text-white text-xs font-black uppercase tracking-widest rounded-full hover:bg-primary-light transition-all disabled:opacity-50 shadow-xl shadow-primary/20 cursor-pointer flex items-center justify-center gap-3"
                            >
                                {actionLoading ? (
                                    <span className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                                ) : (
                                    <span className="material-symbols-outlined text-[18px]">save</span>
                                )}
                                {actionLoading ? 'Saving...' : editingAddress ? 'Update Address' : 'Save Address'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
