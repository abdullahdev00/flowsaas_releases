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
    const [newLabel, setNewLabel] = useState('Home');
    const [newAddress, setNewAddress] = useState('');
    const [actionLoading, setActionLoading] = useState(false);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [addressToDelete, setAddressToDelete] = useState<Address | null>(null);

    const addresses = profile?.addresses || [];

    const handleAddAddress = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user?.uid || !newAddress) return;

        setActionLoading(true);
        const newAddrObj: Address = {
            id: Date.now().toString(),
            label: newLabel,
            address: newAddress
        };

        try {
            const userRef = doc(db, "users", user.uid);
            await updateDoc(userRef, {
                addresses: arrayUnion(newAddrObj)
            });
            updateProfile({ addresses: [...addresses, newAddrObj] });
            setIsAdding(false);
            setNewAddress('');
            setNewLabel('Home');
        } catch (error) {
            console.error("Error adding address:", error);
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
                <div className="bg-dark/5 border border-dashed border-dark/10 rounded-xl p-8 flex flex-col items-center justify-center text-center">
                    <div className="size-16 rounded-full bg-dark/5 flex items-center justify-center mb-4">
                        <span className="material-symbols-outlined text-3xl text-muted/50">location_off</span>
                    </div>
                    <h4 className="text-main font-bold text-lg mb-2">No Addresses Saved</h4>
                    <p className="text-muted text-sm max-w-xs mb-6">Add a delivery address to checkout faster and get your food delivered to your door.</p>
                    <button
                        onClick={() => setIsAdding(true)}
                        className="bg-primary text-white px-6 py-2 rounded-lg font-bold text-sm hover:bg-primary-light transition-colors shadow-sm"
                    >
                        Add Address
                    </button>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map((addr) => (
                    <div key={addr.id} className="bg-surface border border-dark/10 rounded-xl p-5 relative group transition-all hover:border-primary hover:bg-primary/5 shadow-sm">
                        <div className="absolute top-4 right-4 flex gap-2">
                            <button
                                onClick={() => confirmDelete(addr)}
                                className="text-muted hover:text-danger p-1 rounded hover:bg-danger/10 transition-colors cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                        </div>
                        <div className="flex items-center gap-2 mb-3">
                            <span className="material-symbols-outlined text-main font-bold">
                                {addr.label === 'Home' ? 'home' : 'work'}
                            </span>
                            <span className="font-bold text-main">{addr.label}</span>
                        </div>
                        <p className="text-body text-sm leading-relaxed">
                            {addr.address}
                        </p>
                    </div>
                ))}
            </div>

            {/* Add Address Form */}
            {isAdding && (
                <div className="mt-4 bg-surface border border-primary/20 rounded-xl p-6 animate-in fade-in slide-in-from-top-4 shadow-sm">
                    <h4 className="text-main font-bold mb-4">Add New Address</h4>
                    <form onSubmit={handleAddAddress} className="flex flex-col gap-4">
                        <div>
                            <label className="text-muted text-xs uppercase font-bold tracking-wider mb-2 block">Label</label>
                            <div className="flex gap-4">
                                {['Home', 'Office', 'Other'].map(l => (
                                    <button
                                        key={l}
                                        type="button"
                                        onClick={() => setNewLabel(l)}
                                        className={`px-4 py-2 rounded-lg text-sm font-bold border transition-all cursor-pointer ${newLabel === l
                                            ? 'bg-primary text-white border-primary shadow-sm'
                                            : 'bg-transparent text-muted border-dark/10 hover:border-primary/30'
                                            }`}
                                    >
                                        {l}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className="text-muted text-xs uppercase font-bold tracking-wider mb-2 block">Full Address</label>
                            <textarea
                                value={newAddress}
                                onChange={(e) => setNewAddress(e.target.value)}
                                className="w-full bg-darker border border-dark/10 rounded-lg p-3 text-main text-sm focus:outline-none focus:border-primary min-h-[80px] placeholder:text-muted"
                                placeholder="Street, Area, City..."
                                required
                            />
                        </div>
                        <div className="flex justify-end gap-3 mt-2">
                            <button
                                type="button"
                                onClick={() => setIsAdding(false)}
                                className="px-4 py-2 text-main text-sm font-bold hover:bg-dark/5 rounded-lg transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={actionLoading}
                                className="px-6 py-2 bg-primary text-white text-sm font-bold rounded-lg hover:bg-primary-light transition-colors disabled:opacity-50 shadow-sm cursor-pointer"
                            >
                                {actionLoading ? 'Saving...' : 'Save Address'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
