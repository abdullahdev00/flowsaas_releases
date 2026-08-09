import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, updateDoc, doc, Timestamp } from 'firebase/firestore';
import { X, Contact2, Building2, User, Phone, Tag, Wallet, Globe, Store } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMenuStore } from '../../store/useMenuStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import axios from 'axios';

interface SupplierFormModalProps {
    onClose: () => void;
    onSuccess: () => void;
    editingSupplier?: any;
}

export default function SupplierFormModal({ onClose, onSuccess, editingSupplier }: SupplierFormModalProps) {
    const { activeBranchId, branchAccess, role, businessId, isFirebaseLegacy } = useAuth();
    const isSuperAdmin = role === 'superadmin';
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        contactPerson: '',
        phone: '',
        category: 'General',
        initialBalance: 0,
        branchIds: (editingSupplier?.branchIds || (editingSupplier?.branchId ? [editingSupplier.branchId] : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []))) as string[],
        showOnAllBranches: editingSupplier
            ? ((editingSupplier.branchIds || []).includes('all') || (!editingSupplier.branchIds?.length && editingSupplier.branchId === 'all'))
            : activeBranchId === 'all'
    });

    const { branches: allBranches } = useMenuStore();
    const branches = isSuperAdmin ? allBranches : allBranches.filter(b => branchAccess.includes(b.id));
    const canSeeGlobal = isSuperAdmin;

    useEffect(() => {
        if (editingSupplier) {
            setFormData({
                name: editingSupplier.name,
                contactPerson: editingSupplier.contactPerson || '',
                phone: editingSupplier.phone || '',
                category: editingSupplier.category || 'General',
                initialBalance: 0,
                branchIds: (editingSupplier.branchIds || (editingSupplier.branchId ? [editingSupplier.branchId] : [])) as string[],
                showOnAllBranches: (editingSupplier.branchIds || []).includes('all') || editingSupplier.branchId === 'all'
            });
        }
    }, [editingSupplier]);

    const isContactPickerSupported = typeof window !== 'undefined' &&
        window.isSecureContext &&
        'contacts' in navigator;

    useEffect(() => {
        if (typeof window !== 'undefined') {
            console.log("Contact Picker Check:", {
                secure: window.isSecureContext,
                contactsInNavigator: 'contacts' in navigator,
                supported: isContactPickerSupported
            });
        }
    }, [isContactPickerSupported]);

    const handlePickContact = async () => {
        // @ts-ignore - Contact Picker API is a newer web standard
        const supported = 'contacts' in navigator && 'ContactsManager' in window;

        if (!supported) {
            alert("Contact Picker is not supported on this browser/device. This feature works best on mobile Chrome.");
            return;
        }

        try {
            const props = ['name', 'tel'];
            const options = { multiple: false };
            // @ts-ignore
            const contacts = await navigator.contacts.select(props, options);

            if (contacts && contacts.length > 0) {
                const contact = contacts[0];
                const name = contact.name && contact.name[0] ? contact.name[0] : '';
                const tel = contact.tel && contact.tel[0] ? contact.tel[0] : '';

                // Clean the phone number (remove spaces, etc.)
                const cleanPhone = tel.replace(/[\s\-\(\)]/g, '');

                setFormData(prev => ({
                    ...prev,
                    contactPerson: name || prev.contactPerson,
                    phone: cleanPhone || prev.phone,
                    // If business name is empty, we can use contact name as a fallback
                    name: prev.name || name
                }));
            }
        } catch (err) {
            console.error("Contact picker error:", err);
        }
    };

    const categories = ['General', 'Meat', 'Vegetables', 'Beverages', 'Grocery', 'Packaging', 'Utility', 'Maintenance', 'Other'];

    const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();
    const [isOnline, setIsOnline] = useState(navigator.onLine);

    useEffect(() => {
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            const supplierId = editingSupplier?.id || `supplier_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            
            const dataToSave: any = {
                id: supplierId,
                name: formData.name,
                contactPerson: formData.contactPerson,
                phone: formData.phone,
                category: formData.category,
                updatedAt: (isMongoLocalEnabled || isSqliteLocalEnabled) ? new Date().toISOString() : Timestamp.now()
            };

            dataToSave.businessId = isFirebaseLegacy ? null : (editingSupplier?.businessId || businessId);

            if (formData.showOnAllBranches) {
                dataToSave.branchIds = ['all'];
                dataToSave.branchId = 'all';
            } else {
                // Remove 'all' (case-insensitive and trimmed) to ensure no conflicts
                dataToSave.branchIds = (formData.branchIds || []).filter((id: any) => 
                    id && String(id).trim().toLowerCase() !== 'all'
                );
                dataToSave.branchId = dataToSave.branchIds[0] || (activeBranchId !== 'all' ? activeBranchId : '');
            }

            if (dataToSave.branchIds.length === 0) {
                alert("Please select at least one branch.");
                setIsSubmitting(false);
                return;
            }

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    let currentBalance = Number(formData.initialBalance);
                    let createdAt = new Date().toISOString();

                    if (editingSupplier) {
                        const rows = await sqliteService.query('SELECT data FROM suppliers WHERE id = ?', [editingSupplier.id]);
                        if (rows.length > 0) {
                            const oldData = JSON.parse(rows[0].data);
                            currentBalance = oldData.currentBalance || 0;
                            createdAt = oldData.createdAt || oldData.updatedAt || new Date().toISOString();
                        }
                    }

                    const finalData = {
                        ...dataToSave,
                        currentBalance,
                        createdAt
                    };

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const { doc, setDoc, Timestamp } = await import('firebase/firestore');
                            const fbData = { ...finalData };
                            fbData.updatedAt = Timestamp.now();
                            fbData.createdAt = editingSupplier 
                                ? (editingSupplier.createdAt ? (typeof editingSupplier.createdAt.toDate === 'function' ? editingSupplier.createdAt : Timestamp.fromDate(new Date(editingSupplier.createdAt))) : Timestamp.now())
                                : Timestamp.now();
                            
                            await setDoc(doc(db, 'suppliers', supplierId), fbData, { merge: true });
                            syncStatus = 'synced';
                        } catch (err) {
                            console.error("[SupplierForm SQLite Sync] Firestore set failed:", err);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO suppliers (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [supplierId, JSON.stringify(finalData), new Date().toISOString(), syncStatus]
                    );

                    onSuccess();
                    onClose();
                } catch (err: any) {
                    console.error("SQLite supplier write error:", err);
                    alert(`Failed to save supplier to SQLite: ${err.message || err}`);
                } finally {
                    setIsSubmitting(false);
                }
                return;
            }

            if (isMongoLocalEnabled) {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        if (editingSupplier) {
                            await mongoService.updateOne('suppliers', { id: editingSupplier.id }, dataToSave, true);
                        } else {
                            await mongoService.updateOne('suppliers', { id: supplierId }, {
                                ...dataToSave,
                                currentBalance: Number(formData.initialBalance),
                                createdAt: new Date().toISOString()
                            }, true);
                        }
                    } else {
                        if (editingSupplier) {
                            await axios.put(`${localServerUrl}/api/suppliers/${editingSupplier.id}`, dataToSave);
                        } else {
                            await axios.post(`${localServerUrl}/api/suppliers`, {
                                ...dataToSave,
                                currentBalance: Number(formData.initialBalance),
                                createdAt: new Date().toISOString()
                            });
                        }
                    }
                    onSuccess();
                    onClose();
                } catch (err: any) {
                    console.error("Local supplier write error:", err);
                    alert(`Failed to save supplier to local server: ${err.response?.data?.error || err.message || err}`);
                } finally {
                    setIsSubmitting(false);
                }
                return;
            } else {
                if (editingSupplier) {
                    await updateDoc(doc(db, 'suppliers', editingSupplier.id), dataToSave);
                } else {
                    await addDoc(collection(db, 'suppliers'), {
                        ...dataToSave,
                        currentBalance: Number(formData.initialBalance),
                        createdAt: Timestamp.now()
                    });
                }
            }
            onSuccess();
            onClose();
        } catch (error) {
            console.error("Error saving supplier:", error);
            alert(`Failed to save supplier: ${error instanceof Error ? error.message : 'Unknown error'}`);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative w-full max-w-lg bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300">
                <div className="p-6 sm:p-8 border-b border-border-subtle flex items-center justify-between bg-surface-light/20">
                    <h2 className="text-2xl font-black text-text-main uppercase tracking-tighter">
                        {editingSupplier ? 'Edit Supplier' : 'New Supplier'}
                    </h2>
                    <button onClick={onClose} className="size-10 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5 h-full max-h-[80vh] overflow-y-auto thin-scrollbar">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Business Name</label>
                            <div className="relative group">
                                <Building2 className="absolute left-5 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-primary transition-colors" size={18} />
                                <input
                                    required
                                    type="text"
                                    placeholder="Enter business legal name"
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl pl-14 pr-5 py-4 text-sm focus:outline-none focus:border-primary transition-all placeholder:text-text-muted/40"
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Category</label>
                            <div className="relative group">
                                <Tag className="absolute left-5 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-primary transition-colors pointer-events-none" size={18} />
                                <select
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl pl-14 pr-5 py-4 text-sm focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer"
                                    value={formData.category}
                                    onChange={e => setFormData({ ...formData, category: e.target.value })}
                                >
                                    {categories.map(cat => (
                                        <option key={cat} value={cat} className="bg-surface">{cat}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Contact Person</label>
                            <div className="relative group">
                                <User className="absolute left-5 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-primary transition-colors" size={18} />
                                <input
                                    type="text"
                                    placeholder="Full name"
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl pl-14 pr-5 py-4 text-sm focus:outline-none focus:border-primary transition-all placeholder:text-text-muted/40"
                                    value={formData.contactPerson}
                                    onChange={e => setFormData({ ...formData, contactPerson: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Phone Number</label>
                            <div className="relative group">
                                <Phone className="absolute left-5 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-primary transition-colors" size={18} />
                                <input
                                    type="tel"
                                    placeholder="Enter phone number"
                                    className={`w-full bg-surface-light border border-border-subtle rounded-2xl pl-14 ${isContactPickerSupported ? 'pr-20' : 'pr-5'} py-4 text-sm focus:outline-none focus:border-primary transition-all placeholder:text-text-muted/40`}
                                    value={formData.phone}
                                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                />
                                {isContactPickerSupported && (
                                    <button
                                        type="button"
                                        onClick={handlePickContact}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-black transition-all cursor-pointer group/pick"
                                    >
                                        <Contact2 size={12} className="group-hover/pick:scale-110 transition-transform" />
                                        <span className="text-[10px] font-black uppercase tracking-tighter">Pick</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4 p-5 bg-surface-light/30 rounded-3xl border border-border-subtle shadow-inner">
                        <div className="flex items-center justify-between">
                            <div className="flex flex-col gap-0.5">
                                <label className="text-[10px] font-black text-text-main uppercase tracking-widest leading-none flex items-center gap-1.5">
                                    <Globe size={10} className="text-primary" />
                                    Global Coverage
                                </label>
                                <p className="text-[9px] text-text-muted font-bold uppercase tracking-tighter">Availability across all branches</p>
                            </div>
                            {canSeeGlobal && (
                                 <label className="inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="sr-only peer"
                                        checked={formData.showOnAllBranches}
                                        onChange={e => {
                                            const isGlobal = e.target.checked;
                                            setFormData(prev => ({
                                                ...prev,
                                                showOnAllBranches: isGlobal,
                                                branchIds: isGlobal ? ['all'] : prev.branchIds.filter((id: string) => id !== 'all')
                                            }));
                                        }}
                                    />
                                    <div className="relative w-9 h-5 bg-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            )}
                        </div>

                        {(!formData.showOnAllBranches || !canSeeGlobal) && (
                            <div className="space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-300">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1 flex items-center gap-1.5">
                                    <Store size={10} />
                                    Target Branches
                                </label>
                                <div className="grid grid-cols-2 gap-2 mt-1 max-h-40 overflow-y-auto no-scrollbar p-1">
                                    {branches.map(b => (
                                        <label key={b.id} className={`flex items-center gap-2 p-3 bg-surface border rounded-2xl cursor-pointer hover:border-primary/50 transition-all ${formData.branchIds.includes(b.id) ? 'border-primary bg-primary/5' : 'border-border-subtle'} `}>
                                            <input
                                                type="checkbox"
                                                className="sr-only"
                                                checked={formData.branchIds.includes(b.id)}
                                                 onChange={(e) => {
                                                    const newIds = e.target.checked
                                                        ? [...formData.branchIds.filter((id: string) => id !== 'all'), b.id]
                                                        : formData.branchIds.filter((id: string) => id !== b.id && id !== 'all');
                                                    setFormData({ ...formData, branchIds: newIds });
                                                }}
                                            />
                                            <div className={`size-3.5 rounded border flex items-center justify-center transition-all ${formData.branchIds.includes(b.id) ? 'bg-primary border-primary' : 'bg-surface border-border-subtle'} `}>
                                                {formData.branchIds.includes(b.id) && <X size={10} className="text-black rotate-45" />}
                                            </div>
                                            <span className="text-[10px] font-black text-text-main uppercase tracking-tight line-clamp-1">{b.name}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {!editingSupplier && (
                        <div className="p-4 bg-primary/5 border border-primary/10 rounded-2xl space-y-2">
                            <label className="text-[10px] font-black text-primary uppercase tracking-widest ml-1 flex justify-between">
                                <span>Opening Balance</span>
                            </label>
                            <div className="relative group">
                                <Wallet className="absolute left-4 top-1/2 -translate-y-1/2 text-primary/50 group-focus-within:text-primary transition-colors" size={16} />
                                <input
                                    type="number"
                                    placeholder="0.00"
                                    className="w-full bg-dark/40 border border-border-subtle rounded-xl pl-12 pr-5 py-3 text-sm focus:outline-none focus:border-primary transition-all font-mono"
                                    value={formData.initialBalance}
                                    onChange={e => setFormData({ ...formData, initialBalance: Number(e.target.value) })}
                                />
                            </div>
                            <p className="text-[9px] text-text-muted italic px-1">
                                Enter existing debt if any. Usually 0 for new suppliers.
                            </p>
                        </div>
                    )}

                    <button
                        disabled={isSubmitting}
                        type="submit"
                        className="w-full py-5 bg-primary text-black rounded-full font-black uppercase tracking-widest hover:scale-[1.01] active:scale-[0.99] transition-all shadow-xl shadow-primary/20 mt-4 disabled:opacity-70 disabled:cursor-wait cursor-pointer"
                    >
                        {isSubmitting ? 'Processing...' : (editingSupplier ? 'Update' : 'Create')}
                    </button>
                </form>
            </div>
        </div>
    );
}
