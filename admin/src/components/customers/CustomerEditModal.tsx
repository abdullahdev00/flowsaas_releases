import { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';

interface CustomerEditModalProps {
    customer: any;
    onClose: () => void;
}

export default function CustomerEditModal({ customer, onClose }: CustomerEditModalProps) {
    const [formData, setFormData] = useState({
        displayName: customer.displayName || '',
        email: customer.email || '',
        phoneNumber: customer.phoneNumber || '',
        whatsappNumber: customer.whatsappNumber || '',
        isVipManual: customer.isVipManual || false,
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const userRef = doc(db, 'users', customer.id);
            await updateDoc(userRef, {
                ...formData,
                updatedAt: new Date()
            });
            onClose();
        } catch (err: any) {
            console.error("Error updating customer:", err);
            setError(err.message || "Failed to update customer");
        } finally {
            setLoading(false);
        }
    };

    const handleBlockToggle = async () => {
        const confirmMessage = customer.isBlocked
            ? "Are you sure you want to unblock this customer?"
            : "Are you sure you want to block this customer? They will not be able to place orders.";

        if (!window.confirm(confirmMessage)) return;

        setLoading(true);
        try {
            const userRef = doc(db, 'users', customer.id);
            await updateDoc(userRef, {
                isBlocked: !customer.isBlocked,
                updatedAt: new Date()
            });
            onClose();
        } catch (err: any) {
            console.error("Error toggling block status:", err);
            setError(err.message || "Failed to update block status");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={onClose}></div>

            <div className="relative bg-[#0A0A0A] border border-white/10 w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="p-6 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
                    <div>
                        <h2 className="text-xl font-black text-white uppercase tracking-tighter">Edit Identity</h2>
                        <p className="text-gray-500 text-[10px] font-black uppercase tracking-widest mt-1">Profile Modification Protocol</p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/5 transition-all cursor-pointer">
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-8 space-y-6">
                    {error && (
                        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-500 text-xs font-bold flex items-center gap-3">
                            <span className="material-symbols-outlined text-sm">error</span>
                            {error}
                        </div>
                    )}

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest px-1">Display Name</label>
                            <input
                                type="text"
                                value={formData.displayName}
                                onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                                className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white text-sm font-bold focus:border-primary/50 focus:bg-white/10 outline-none transition-all placeholder:text-gray-700"
                                placeholder="FullName"
                                required
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest px-1">Email Address</label>
                            <input
                                type="email"
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white text-sm font-bold focus:border-primary/50 focus:bg-white/10 outline-none transition-all placeholder:text-gray-700"
                                placeholder="email@example.com"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest px-1">Phone</label>
                                <input
                                    type="text"
                                    value={formData.phoneNumber}
                                    onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white text-sm font-bold focus:border-primary/50 focus:bg-white/10 outline-none transition-all placeholder:text-gray-700"
                                    placeholder="+92..."
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest px-1">WhatsApp</label>
                                <input
                                    type="text"
                                    value={formData.whatsappNumber}
                                    onChange={(e) => setFormData({ ...formData, whatsappNumber: e.target.value })}
                                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white text-sm font-bold focus:border-primary/50 focus:bg-white/10 outline-none transition-all placeholder:text-gray-700"
                                    placeholder="+92..."
                                />
                            </div>
                        </div>

                        {/* Manual VIP Toggle */}
                        <div className="flex items-center justify-between p-4 bg-white/[0.03] rounded-2xl border border-white/10 group hover:border-primary/30 transition-all">
                            <div className="flex items-center gap-3">
                                <div className={`size-10 rounded-xl flex items-center justify-center ${formData.isVipManual ? 'bg-primary/20 text-primary' : 'bg-white/5 text-gray-500'}`}>
                                    <span className="material-symbols-outlined text-lg">diamond</span>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-white uppercase tracking-widest">VIP Force Protocol</p>
                                    <p className="text-[8px] text-gray-500 font-bold uppercase mt-0.5">Manually elevate to VIP status</p>
                                </div>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={formData.isVipManual}
                                    onChange={(e) => setFormData({ ...formData, isVipManual: e.target.checked })}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                    </div>

                    <div className="pt-4 space-y-3">
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-4 bg-primary text-black font-black uppercase tracking-widest rounded-2xl hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-xl shadow-primary/20 cursor-pointer"
                        >
                            {loading ? 'Processing...' : 'Apply Modifications'}
                        </button>

                        <button
                            type="button"
                            onClick={handleBlockToggle}
                            disabled={loading}
                            className={`w-full py-4 border rounded-2xl font-black uppercase tracking-widest transition-all text-[10px] flex items-center justify-center gap-2 cursor-pointer ${customer.isBlocked
                                ? 'bg-green-500/10 border-green-500/20 text-green-500 hover:bg-green-500/20'
                                : 'bg-red-500/10 border-red-500/20 text-red-500 hover:bg-red-500/20'
                                }`}
                        >
                            <span className="material-symbols-outlined text-sm">
                                {customer.isBlocked ? 'check_circle' : 'block'}
                            </span>
                            {customer.isBlocked ? 'Unblock Integrity' : 'Initiate Lockdown'}
                        </button>
                    </div>
                </form >
            </div >
        </div >
    );
}
