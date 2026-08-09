import { useState, useCallback } from 'react';
import { doc, setDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { X, AlertCircle, Crown, Mic, Loader2, User, Mail, Phone, MessageSquare, BookOpen } from 'lucide-react';
import { useSpeechToText } from '../../hooks/useSpeechToText';

import { generateSearchKeywords } from '../../utils/search_utils';
import { isTauriEnvironment } from '../../utils/tauriUtils';

interface CustomerAddModalProps {
    onClose: () => void;
    onSuccess?: (newData: any) => void;
}

export default function CustomerAddModal({ onClose, onSuccess }: CustomerAddModalProps) {
    const [formData, setFormData] = useState({
        displayName: '',
        email: '',
        phoneNumber: '',
        whatsappNumber: '',
        isVipManual: false,
        isLedgerEnabled: false,
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [activeSpeechField, setActiveSpeechField] = useState<string | null>(null);
    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();

    // Smart IP resolution
    const getTargetIp = () => {
        if (!mongoIp) return '127.0.0.1';
        const host = window.location.hostname;
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
        return isLocal ? '127.0.0.1' : mongoIp;
    };

    const handleSpeechResult = useCallback((transcript: string, isFinal: boolean) => {
        if (!isFinal || !activeSpeechField) return;

        if (activeSpeechField === 'displayName') {
            setFormData(prev => ({ ...prev, displayName: transcript }));
        } else if (activeSpeechField === 'email') {
            const cleanEmail = transcript.toLowerCase().replace(/\s/g, '');
            setFormData(prev => ({ ...prev, email: cleanEmail }));
        } else if (activeSpeechField === 'phoneNumber') {
            const digits = transcript.replace(/\D/g, '');
            setFormData(prev => ({ ...prev, phoneNumber: digits }));
        } else if (activeSpeechField === 'whatsappNumber') {
            const digits = transcript.replace(/\D/g, '');
            setFormData(prev => ({ ...prev, whatsappNumber: digits }));
        }

        setActiveSpeechField(null);
    }, [activeSpeechField]);

    const { isListening, startListening } = useSpeechToText(handleSpeechResult);

    const triggerVoice = (field: string) => {
        setActiveSpeechField(field);
        startListening();
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const searchKeywords = generateSearchKeywords(formData.displayName, formData.phoneNumber, formData.whatsappNumber);
            const newDocRef = doc(collection(db, 'users'));

            // --- TAURI DESKTOP MODE ---
            if (isTauriEnvironment()) {
                const { mongoService } = await import('../../services/mongoService');
                const generatedId = newDocRef.id;
                const customerData = {
                    id: generatedId,
                    displayName: formData.displayName,
                    email: formData.email,
                    phoneNumber: formData.phoneNumber,
                    whatsappNumber: formData.whatsappNumber || formData.phoneNumber,
                    isVipManual: formData.isVipManual,
                    isLedgerEnabled: formData.isLedgerEnabled,
                    ledgerBalance: 0,
                    searchKeywords,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                    role: 'customer',
                    source: 'admin-panel'
                };
                await mongoService.updateOne('customers', { id: generatedId }, customerData, true);
                if (onSuccess) onSuccess(customerData);
                onClose();
                return;
            }

            // --- SQLITE MODE ---
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();

                const now = new Date().toISOString();
                const generatedId = newDocRef.id;

                const customerData = {
                    id: generatedId,
                    displayName: formData.displayName,
                    email: formData.email,
                    phoneNumber: formData.phoneNumber,
                    whatsappNumber: formData.whatsappNumber || formData.phoneNumber,
                    isVipManual: formData.isVipManual,
                    isLedgerEnabled: formData.isLedgerEnabled,
                    ledgerBalance: 0,
                    searchKeywords,
                    createdAt: now,
                    updatedAt: now,
                    role: 'customer',
                    source: 'admin-panel'
                };

                let syncStatus = 'pending';
                if (isSqliteCloudSyncEnabled && navigator.onLine) {
                    try {
                        const { setDoc, serverTimestamp } = await import('firebase/firestore');
                        await setDoc(newDocRef, {
                            ...formData,
                            searchKeywords,
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp()
                        });
                        syncStatus = 'synced';
                    } catch (fbErr) {
                        console.error('[CustomerAdd SQLite Cloud Sync failed]', fbErr);
                    }
                }

                await sqliteService.run(
                    'INSERT INTO customers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                    [generatedId, JSON.stringify(customerData), now, syncStatus]
                );

                if (onSuccess) onSuccess(customerData);
                onClose();
                return;
            }

            // --- MONGO MODE ---
            if (isMongoLocalEnabled) {
                const ip = getTargetIp();
                const res = await fetch(`http://${ip}:3001/api/customers`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        id: newDocRef.id,
                        ...formData,
                        searchKeywords,
                        createdAt: new Date().toISOString()
                    })
                });
                if (!res.ok) throw new Error('Failed to create customer on local server');
                if (onSuccess) onSuccess({ id: newDocRef.id, ...formData, searchKeywords, createdAt: new Date().toISOString() });
                onClose();
                return;
            }

            // --- FIREBASE MODE ---
            await setDoc(newDocRef, {
                ...formData,
                searchKeywords,
                createdAt: serverTimestamp()
            });
            if (onSuccess) onSuccess({ id: newDocRef.id, ...formData, searchKeywords, createdAt: new Date().toISOString() });

            onClose();
        } catch (err: any) {
            console.error("Error creating customer:", err);
            setError(err.message || "Failed to create customer");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/80 backdrop-blur-md" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface-light">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <User size={24} />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tighter">Add Customer</h2>
                            <p className="text-text-muted text-[10px] font-black uppercase tracking-widest mt-1">Create a new customer profile</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-lighter transition-all cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto max-h-[70vh] no-scrollbar">
                    {error && (
                        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-500 text-xs font-bold flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                            <AlertCircle size={16} />
                            {error}
                        </div>
                    )}

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest px-1 flex items-center gap-2">
                                <User size={12} className="text-primary/60" />
                                Display Name
                            </label>
                            <div className="relative group">
                                <input
                                    type="text"
                                    value={formData.displayName}
                                    onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main text-sm font-bold focus:border-primary/50 focus:bg-surface-lighter outline-none transition-all placeholder:text-text-muted/40"
                                    placeholder="Full Name"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => triggerVoice('displayName')}
                                    className={`absolute right-3 top-1/2 -translate-y-1/2 size-10 rounded-xl flex items-center justify-center transition-all ${isListening && activeSpeechField === 'displayName' ? 'bg-primary text-black animate-pulse' : 'text-text-muted hover:bg-surface-lighter hover:text-primary'}`}
                                >
                                    <Mic size={18} />
                                </button>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest px-1 flex items-center gap-2">
                                <Mail size={12} className="text-primary/60" />
                                Email Address
                            </label>
                            <div className="relative group">
                                <input
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main text-sm font-bold focus:border-primary/50 focus:bg-surface-lighter outline-none transition-all placeholder:text-text-muted/40"
                                    placeholder="email@example.com"
                                />
                                <button
                                    type="button"
                                    onClick={() => triggerVoice('email')}
                                    className={`absolute right-3 top-1/2 -translate-y-1/2 size-10 rounded-xl flex items-center justify-center transition-all ${isListening && activeSpeechField === 'email' ? 'bg-primary text-black animate-pulse' : 'text-text-muted hover:bg-surface-lighter hover:text-primary'}`}
                                >
                                    <Mic size={18} />
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest px-1 flex items-center gap-2">
                                    <Phone size={12} className="text-primary/60" />
                                    Phone
                                </label>
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={formData.phoneNumber}
                                        onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main text-sm font-bold focus:border-primary/50 focus:bg-surface-lighter outline-none transition-all placeholder:text-text-muted/40"
                                        placeholder="Phone"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => triggerVoice('phoneNumber')}
                                        className={`absolute right-2 top-1/2 -translate-y-1/2 size-8 rounded-lg flex items-center justify-center transition-all ${isListening && activeSpeechField === 'phoneNumber' ? 'bg-primary text-black animate-pulse' : 'text-text-muted hover:bg-surface-lighter'}`}
                                    >
                                        <Mic size={14} />
                                    </button>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest px-1 flex items-center gap-2">
                                    <MessageSquare size={12} className="text-primary/60" />
                                    WhatsApp
                                </label>
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={formData.whatsappNumber}
                                        onChange={(e) => setFormData({ ...formData, whatsappNumber: e.target.value })}
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-5 py-4 text-text-main text-sm font-bold focus:border-primary/50 focus:bg-surface-lighter outline-none transition-all placeholder:text-text-muted/40"
                                        placeholder="WhatsApp"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => triggerVoice('whatsappNumber')}
                                        className={`absolute right-2 top-1/2 -translate-y-1/2 size-8 rounded-lg flex items-center justify-center transition-all ${isListening && activeSpeechField === 'whatsappNumber' ? 'bg-primary text-black animate-pulse' : 'text-text-muted hover:bg-surface-lighter'}`}
                                    >
                                        <Mic size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Manual VIP Toggle */}
                        <div className="flex items-center justify-between p-4 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all">
                            <div className="flex items-center gap-3">
                                <div className={`size-10 rounded-xl flex items-center justify-center ${formData.isVipManual ? 'bg-primary/20 text-primary' : 'bg-surface-lighter text-text-muted'}`}>
                                    <Crown size={20} />
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-text-main uppercase tracking-widest">VIP Status</p>
                                    <p className="text-[8px] text-text-muted font-bold uppercase mt-0.5">Mark this customer as VIP manually</p>
                                </div>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={formData.isVipManual}
                                    onChange={(e) => setFormData(prev => ({ ...prev, isVipManual: e.target.checked }))}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>

                        {/* Ledger Toggle */}
                        <div className="flex items-center justify-between p-4 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all">
                            <div className="flex items-center gap-3">
                                <div className={`size-10 rounded-xl flex items-center justify-center ${formData.isLedgerEnabled ? 'bg-blue-500/20 text-blue-500' : 'bg-surface-lighter text-text-muted'}`}>
                                    <BookOpen size={20} />
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-text-main uppercase tracking-widest">Khata / Ledger</p>
                                    <p className="text-[8px] text-text-muted font-bold uppercase mt-0.5">Allow this customer to pay later</p>
                                </div>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={formData.isLedgerEnabled}
                                    onChange={(e) => setFormData(prev => ({ ...prev, isLedgerEnabled: e.target.checked }))}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                            </label>
                        </div>
                    </div>

                    <div className="pt-4 space-y-3">
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-4 bg-primary text-black font-black uppercase tracking-widest rounded-2xl hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-xl shadow-primary/20 cursor-pointer flex items-center justify-center gap-2"
                        >
                            {loading ? <Loader2 size={20} className="animate-spin" /> : 'Add Customer'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
