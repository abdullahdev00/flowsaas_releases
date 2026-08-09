import { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
    doc,
    setDoc,
    deleteDoc,
    serverTimestamp,
    updateDoc
} from 'firebase/firestore';
import axios from 'axios';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { useBranchStore } from '../store/useBranchStore';
import {
    Building2,
    Plus,
    Edit2,
    Trash2,
    MapPin,
    Phone,
    CheckCircle2,
    XCircle,
    Loader2,
    Store,
    Server
} from 'lucide-react';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { usePlan } from '../context/PlanContext';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle } from 'lucide-react';

interface Branch {
    id: string;
    name: string;
    address: string;
    phone: string;
    phone2?: string;
    ipAddress?: string;
    isActive: boolean;
    isOpen?: boolean;
    showInCustomerApp?: boolean;
    googleMapUrl?: string;
    createdAt?: any;
    updatedAt?: any;
    businessId?: string | null;
    firebaseLegacy?: boolean;
}

export default function Branches() {
    const { branches, loading, sync, unsync, refresh } = useBranchStore();
    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore();
    const { plan } = usePlan();
    const { businessId, isFirebaseLegacy } = useAuth();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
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

    const maxBranches = plan?.maxBranches || 1;
    const isLimitReached = branches.length >= maxBranches;
    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        branchId: '',
        title: '',
        message: ''
    });

    const [openConfirmModal, setOpenConfirmModal] = useState({
        isOpen: false,
        branchId: '',
        newState: false,
        branchName: ''
    });

    const [activeConfirmModal, setActiveConfirmModal] = useState({
        isOpen: false,
        branchId: '',
        newState: false,
        branchName: ''
    });

    const [formData, setFormData] = useState({
        name: '',
        address: '',
        phone: '',
        phone2: '',
        ipAddress: '',
        googleMapUrl: '',
        isActive: true,
        isOpen: true,
        showInCustomerApp: true
    });

    useEffect(() => {
        sync('branches_page', businessId, isFirebaseLegacy);
        return () => unsync('branches_page');
    }, [businessId, isFirebaseLegacy, isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled]);

    const handleOpenModal = (branch?: Branch) => {
        if (branch) {
            setEditingBranch(branch);
            setFormData({
                name: branch.name,
                address: branch.address,
                phone: branch.phone,
                phone2: branch.phone2 || '',
                ipAddress: branch.ipAddress || '',
                googleMapUrl: branch.googleMapUrl || '',
                isActive: branch.isActive,
                isOpen: branch.isOpen ?? true,
                showInCustomerApp: branch.showInCustomerApp ?? true
            });
        } else {
            setEditingBranch(null);
            setFormData({
                name: '',
                address: '',
                phone: '',
                phone2: '',
                ipAddress: '',
                googleMapUrl: '',
                isActive: true,
                isOpen: true,
                showInCustomerApp: true
            });
        }
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;

        // Final check for limit if creating new
        if (!editingBranch && branches.length >= maxBranches) {
            alert(`You have reached the maximum limit of ${maxBranches} branches for your plan.`);
            return;
        }

        setIsSubmitting(true);
        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
        try {
            if (isSqliteLocalEnabled) {
                // --- SQLITE MODE ---
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const branchId = editingBranch ? editingBranch.id : `branch_${Date.now()}`;
                const branchData = {
                    ...formData,
                    id: branchId,
                    businessId: isFirebaseLegacy ? null : (editingBranch?.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                    updatedAt: new Date().toISOString(),
                    ...(editingBranch ? {} : { createdAt: new Date().toISOString() })
                };

                let syncStatus = 'pending';
                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        const cloudData = {
                            ...formData,
                            businessId: isFirebaseLegacy ? null : (editingBranch?.businessId || businessId),
                            firebaseLegacy: isFirebaseLegacy,
                            updatedAt: serverTimestamp(),
                            ...(editingBranch ? {} : { createdAt: serverTimestamp() })
                        };
                        await setDoc(doc(db, 'branches', branchId), cloudData, { merge: true });
                        syncStatus = 'synced';
                    } catch (fbErr) {
                        console.error('[Branches SQLite Sync] Firestore save failed, leaving pending:', fbErr);
                    }
                }

                await sqliteService.run(
                    'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [branchId, JSON.stringify(branchData), new Date().toISOString(), syncStatus]
                );

                await refresh(businessId, isFirebaseLegacy);
            } else if (isMongoLocalEnabled) {
                // --- MONGO MODE ---
                const branchId = editingBranch ? editingBranch.id : `branch_${Date.now()}`;
                const localData = {
                    ...formData,
                    id: branchId,
                    businessId: isFirebaseLegacy ? null : (editingBranch?.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                    updatedAt: new Date().toISOString(),
                    ...(editingBranch ? {} : { createdAt: new Date().toISOString() })
                };
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.updateOne('branches', { id: branchId }, localData, true);
                } else if (mongoIp) {
                    if (editingBranch) {
                        await axios.put(`http://${mongoIp}:3001/api/branches/${branchId}`, localData, { timeout: 5000 });
                    } else {
                        await axios.post(`http://${mongoIp}:3001/api/branches`, localData, { timeout: 5000 });
                    }
                }
                await refresh(businessId, isFirebaseLegacy);
            } else {
                // --- CLOUD MODE ---
                const branchData = {
                    ...formData,
                    businessId: isFirebaseLegacy ? null : (editingBranch?.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                    updatedAt: serverTimestamp(),
                    ...(editingBranch ? {} : { createdAt: serverTimestamp() })
                };
                const branchId = editingBranch ? editingBranch.id : `branch_${Date.now()}`;
                await setDoc(doc(db, 'branches', branchId), branchData, { merge: true });
            }
            setIsModalOpen(false);
        } catch (error) {
            console.error("Error saving branch:", error);
            alert("Failed to save branch");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
        try {
            if (isSqliteLocalEnabled) {
                // --- SQLITE MODE ---
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                await sqliteService.run('DELETE FROM branches WHERE id = ?', [confirmModal.branchId]);

                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        await deleteDoc(doc(db, 'branches', confirmModal.branchId));
                    } catch (fbErr) {
                        console.error('[Branches SQLite Delete Sync] Firestore delete failed:', fbErr);
                    }
                }

                await refresh(businessId, isFirebaseLegacy);
            } else if (isMongoLocalEnabled) {
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.deleteOne('branches', { id: confirmModal.branchId });
                } else if (mongoIp) {
                    await axios.delete(`http://${mongoIp}:3001/api/branches/${confirmModal.branchId}`, { timeout: 5000 });
                }
                await refresh(businessId, isFirebaseLegacy);
            } else {
                await deleteDoc(doc(db, 'branches', confirmModal.branchId));
            }
            setConfirmModal({ ...confirmModal, isOpen: false });
        } catch (error) {
            console.error("Error deleting branch:", error);
            alert("Failed to delete branch");
        } finally {
            setIsSubmitting(false);
        }
    };

    const confirmToggleStatus = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
        try {
            const branch = branches.find(b => b.id === activeConfirmModal.branchId);
            if (!branch) throw new Error('Branch not found');
            const payload = {
                ...branch,
                isActive: activeConfirmModal.newState,
                updatedAt: new Date().toISOString()
            };

            if (isSqliteLocalEnabled) {
                // --- SQLITE MODE ---
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                let syncStatus = 'pending';
                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        const cloudPayload = {
                            isActive: activeConfirmModal.newState,
                            businessId: isFirebaseLegacy ? null : (branch.businessId || businessId),
                            firebaseLegacy: isFirebaseLegacy,
                            updatedAt: serverTimestamp()
                        };
                        await updateDoc(doc(db, 'branches', activeConfirmModal.branchId), cloudPayload);
                        syncStatus = 'synced';
                    } catch (fbErr) {
                        console.error('[Branches SQLite Active Sync] Firestore update failed:', fbErr);
                    }
                }

                await sqliteService.run(
                    'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [activeConfirmModal.branchId, JSON.stringify(payload), new Date().toISOString(), syncStatus]
                );

                await refresh(businessId, isFirebaseLegacy);
            } else if (isMongoLocalEnabled) {
                const mongoPayload = {
                    ...branch,
                    isActive: activeConfirmModal.newState,
                    businessId: isFirebaseLegacy ? null : (branch?.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                    updatedAt: new Date().toISOString()
                };
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.updateOne('branches', { id: activeConfirmModal.branchId }, mongoPayload, true);
                } else if (mongoIp) {
                    await axios.put(`http://${mongoIp}:3001/api/branches/${activeConfirmModal.branchId}`, mongoPayload, { timeout: 5000 });
                }
                await refresh(businessId, isFirebaseLegacy);
            } else {
                const cloudPayload = {
                    isActive: activeConfirmModal.newState,
                    businessId: isFirebaseLegacy ? null : (branch?.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                };
                await updateDoc(doc(db, 'branches', activeConfirmModal.branchId), { ...cloudPayload, updatedAt: serverTimestamp() });
            }
            setActiveConfirmModal({ ...activeConfirmModal, isOpen: false });
        } catch (error) {
            console.error("Error toggling status:", error);
            alert("Failed to toggle active status");
        } finally {
            setIsSubmitting(false);
        }
    };

    const confirmToggleOpenStatus = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
        try {
            const branch = branches.find(b => b.id === openConfirmModal.branchId);
            if (!branch) throw new Error('Branch not found');
            const payload = {
                ...branch,
                isOpen: openConfirmModal.newState,
                updatedAt: new Date().toISOString()
            };

            if (isSqliteLocalEnabled) {
                // --- SQLITE MODE ---
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                let syncStatus = 'pending';
                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        const cloudPayload = {
                            isOpen: openConfirmModal.newState,
                            businessId: isFirebaseLegacy ? null : (branch.businessId || businessId),
                            firebaseLegacy: isFirebaseLegacy,
                            updatedAt: serverTimestamp()
                        };
                        await updateDoc(doc(db, 'branches', openConfirmModal.branchId), cloudPayload);
                        syncStatus = 'synced';
                    } catch (fbErr) {
                        console.error('[Branches SQLite Open Sync] Firestore update failed:', fbErr);
                    }
                }

                await sqliteService.run(
                    'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [openConfirmModal.branchId, JSON.stringify(payload), new Date().toISOString(), syncStatus]
                );

                await refresh(businessId, isFirebaseLegacy);
            } else if (isMongoLocalEnabled) {
                const mongoPayload = {
                    ...branch,
                    isOpen: openConfirmModal.newState,
                    businessId: isFirebaseLegacy ? null : (branch?.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                    updatedAt: new Date().toISOString()
                };
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.updateOne('branches', { id: openConfirmModal.branchId }, mongoPayload, true);
                } else if (mongoIp) {
                    await axios.put(`http://${mongoIp}:3001/api/branches/${openConfirmModal.branchId}`, mongoPayload, { timeout: 5000 });
                }
                await refresh(businessId, isFirebaseLegacy);
            } else {
                const cloudPayload = {
                    isOpen: openConfirmModal.newState,
                    businessId: isFirebaseLegacy ? null : (branch?.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                };
                await updateDoc(doc(db, 'branches', openConfirmModal.branchId), { ...cloudPayload, updatedAt: serverTimestamp() });
            }
            setOpenConfirmModal({ ...openConfirmModal, isOpen: false });
        } catch (error) {
            console.error("Error toggling open status:", error);
            alert("Failed to toggle status");
        } finally {
            setIsSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="animate-spin text-primary size-10" />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1">
                    <h1 className="text-xl font-black text-text-main tracking-tight uppercase">
                        Branch Management
                    </h1>
                    <p className="text-text-muted text-[10px] uppercase tracking-widest font-bold opacity-60">
                        Manage your business locations
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                    {isLimitReached && (
                        <div className="flex items-center gap-2 px-4 py-3 bg-orange-500/10 border border-orange-500/20 rounded-2xl text-[10px] font-black uppercase text-orange-500 tracking-widest animate-pulse">
                            <AlertTriangle size={14} />
                            <span>Limit Reached ({branches.length}/{maxBranches})</span>
                        </div>
                    )}

                    <button
                        onClick={() => handleOpenModal()}
                        disabled={isLimitReached}
                        className={`px-6 py-4 rounded-2xl font-black uppercase tracking-widest text-xs transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer ${isLimitReached
                            ? 'bg-surface border border-border-subtle text-text-muted cursor-not-allowed opacity-50 shadow-none'
                            : 'bg-primary text-black hover:scale-[1.02] active:scale-[0.98] shadow-primary/20'
                            }`}
                    >
                        <Plus size={20} />
                        <span>Add New Branch</span>
                    </button>
                </div>
            </div>

            {/* Branch Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {branches.length > 0 ? (
                    branches.map((branch) => (
                        <div
                            key={branch.id}
                            className="bg-surface border border-border-subtle rounded-3xl overflow-hidden hover:border-primary/20 transition-all group flex flex-col relative shadow-xl"
                        >
                            <div className="p-6 space-y-4 flex-1">
                                <div className="flex items-start justify-between">
                                    <div className="size-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                                        <Store size={28} />
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => setOpenConfirmModal({
                                                isOpen: true,
                                                branchId: branch.id,
                                                newState: branch.isOpen === undefined ? false : !branch.isOpen,
                                                branchName: branch.name
                                            })}
                                            className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border transition-all cursor-pointer ${(branch.isOpen ?? true)
                                                ? 'bg-blue-500/10 text-blue-500 border-blue-500/20 hover:bg-blue-500/20'
                                                : 'bg-dark/50 text-text-muted border-border-subtle hover:bg-surface-lighter'
                                                }`}
                                        >
                                            {(branch.isOpen ?? true) ? 'Open' : 'Closed'}
                                        </button>
                                        <button
                                            onClick={() => setActiveConfirmModal({
                                                isOpen: true,
                                                branchId: branch.id,
                                                newState: !branch.isActive,
                                                branchName: branch.name
                                            })}
                                            className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border transition-all cursor-pointer ${branch.isActive
                                                ? 'bg-green-500/10 text-green-500 border-green-500/20 hover:bg-green-500/20'
                                                : 'bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/20'
                                                }`}
                                        >
                                            {branch.isActive ? 'Active' : 'Deactive'}
                                        </button>
                                        <div
                                            className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${(branch.showInCustomerApp ?? true)
                                                ? 'bg-purple-500/10 text-purple-500 border-purple-500/20'
                                                : 'bg-dark/50 text-text-muted border-border-subtle'
                                                }`}
                                            title={(branch.showInCustomerApp ?? true) ? "Visible in Customer App" : "Hidden from Customer App"}
                                        >
                                            {(branch.showInCustomerApp ?? true) ? 'Visible' : 'Hidden'}
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <h3 className="text-xl font-black text-text-main uppercase tracking-tight truncate">
                                            {branch.name}
                                        </h3>
                                        {isMongoLocalEnabled && (
                                            <span
                                                title={(branch as any).isSynced !== false && (branch as any).sync !== false && (branch as any).synced !== false ? 'Synced to Cloud' : 'Sync Pending'}
                                                className={`shrink-0 ${(branch as any).isSynced !== false && (branch as any).sync !== false && (branch as any).synced !== false ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                            >
                                                <Server size={12} className="ml-1" />
                                            </span>
                                        )}
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2 text-text-muted text-xs font-bold leading-relaxed">
                                            <MapPin size={14} className="shrink-0 text-primary" />
                                            <span className="line-clamp-2 uppercase tracking-tight">{branch.address}</span>
                                        </div>
                                        <div className="flex items-center gap-2 text-text-muted text-xs font-bold">
                                            <Phone size={14} className="shrink-0 text-primary" />
                                            <span>{branch.phone}{branch.phone2 ? ` / ${branch.phone2}` : ''}</span>
                                        </div>
                                        {branch.tunnelUrl && (
                                            <div className="flex items-center gap-2 text-text-muted text-xs font-bold pt-1 border-t border-border-subtle/30 mt-1">
                                                <Server size={14} className="shrink-0 text-primary animate-pulse" />
                                                <a 
                                                    href={branch.tunnelUrl} 
                                                    target="_blank" 
                                                    rel="noopener noreferrer" 
                                                    className="font-mono text-primary hover:underline truncate"
                                                    title="Open remote tunnel URL in new tab"
                                                >
                                                    {branch.tunnelUrl}
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="p-4 bg-surface-lighter border-t border-border-subtle flex gap-2">
                                <button
                                    onClick={() => handleOpenModal(branch)}
                                    className="flex-1 flex items-center justify-center gap-2 py-3 bg-surface border border-border-subtle rounded-xl text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-primary hover:bg-surface-light cursor-pointer transition-all"
                                >
                                    <Edit2 size={14} />
                                    Edit
                                </button>
                                <button
                                    onClick={() => setConfirmModal({
                                        isOpen: true,
                                        branchId: branch.id,
                                        title: 'Delete Branch',
                                        message: `Are you sure you want to delete ${branch.name}? This cannot be undone.`
                                    })}
                                    className="px-4 py-3 bg-red-500/10 text-red-500 border border-red-500/20 rounded-xl hover:bg-red-500 hover:text-white cursor-pointer transition-all"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="col-span-full py-20 text-center space-y-4">
                        <div className="size-20 bg-surface-lighter rounded-full flex items-center justify-center mx-auto text-text-muted/20">
                            <Building2 size={40} />
                        </div>
                        <div>
                            <p className="text-text-main font-black uppercase tracking-widest">No Branches Found</p>
                            <p className="text-text-muted text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Add your first location to get started</p>
                        </div>
                    </div>
                )}
            </div>

            {/* Branch Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
                    <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => setIsModalOpen(false)} />
                    <div className="relative bg-surface border border-border-subtle w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 max-h-[95vh] flex flex-col">
                        <div className="p-8 border-b border-border-subtle flex items-center justify-between bg-surface-lighter shrink-0">
                            <div className="flex items-center gap-4">
                                <div className="size-12 rounded-2xl bg-primary/20 flex items-center justify-center text-primary">
                                    <Building2 size={24} />
                                </div>
                                <h2 className="text-2xl font-black text-text-main uppercase tracking-tighter">
                                    {editingBranch ? 'Edit Branch' : 'Add Branch'}
                                </h2>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="size-10 flex items-center justify-center rounded-xl bg-surface-light text-text-muted hover:text-red-500 cursor-pointer">
                                <XCircle size={24} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto no-scrollbar">
                            <div className="space-y-5">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted ml-1">Branch Name</label>
                                    <input
                                        required
                                        type="text"
                                        placeholder="e.g. G-11 Markaz Branch"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-5 py-4 text-sm text-text-main focus:border-primary outline-none transition-all"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted ml-1">Branch Address</label>
                                    <textarea
                                        required
                                        rows={3}
                                        placeholder="Full address of the location"
                                        value={formData.address}
                                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-5 py-4 text-sm text-text-main focus:border-primary outline-none transition-all resize-none"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted ml-1">Phone Number 1</label>
                                    <input
                                        required
                                        type="tel"
                                        placeholder="e.g. 051-1234567"
                                        value={formData.phone}
                                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-5 py-4 text-sm text-text-main focus:border-primary outline-none transition-all"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted ml-1">Phone Number 2 <span className="lowercase text-[8px] opacity-70 italic">(optional)</span></label>
                                    <input
                                        type="tel"
                                        placeholder="e.g. 0300-1234567"
                                        value={formData.phone2}
                                        onChange={(e) => setFormData({ ...formData, phone2: e.target.value })}
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-5 py-4 text-sm text-text-main focus:border-primary outline-none transition-all"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted ml-1">Local Server IP Address <span className="lowercase text-[8px] opacity-70 italic">(e.g. 192.168.1.10)</span></label>
                                    <input
                                        type="text"
                                        placeholder="e.g. 192.168.1.100"
                                        value={formData.ipAddress}
                                        onChange={(e) => setFormData({ ...formData, ipAddress: e.target.value })}
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-5 py-4 text-sm text-text-main focus:border-primary outline-none transition-all"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted ml-1">Google Maps URL (Optional)</label>
                                    <input
                                        type="url"
                                        placeholder="e.g. https://maps.app.goo.gl/..."
                                        value={formData.googleMapUrl}
                                        onChange={(e) => setFormData({ ...formData, googleMapUrl: e.target.value })}
                                        className="w-full bg-dark/40 border border-border-subtle rounded-2xl px-5 py-4 text-sm text-text-main focus:border-primary outline-none transition-all"
                                    />
                                </div>

                                <div className="flex flex-col gap-4 pt-2">
                                    <div className="flex items-center gap-4">
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, isOpen: !formData.isOpen })}
                                            className={`flex-1 flex items-center justify-center gap-2 py-4 rounded-2xl border transition-all cursor-pointer font-black uppercase tracking-widest text-xs ${(formData.isOpen ?? true)
                                                ? 'bg-blue-500/10 text-blue-500 border-blue-500/20 hover:bg-blue-500/20'
                                                : 'bg-dark/50 text-text-muted border-border-subtle hover:bg-surface-lighter'
                                                }`}
                                        >
                                            {(formData.isOpen ?? true) ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                                            {(formData.isOpen ?? true) ? 'Shop Open' : 'Shop Closed'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, isActive: !formData.isActive })}
                                            className={`flex-1 flex items-center justify-center gap-2 py-4 rounded-2xl border transition-all cursor-pointer font-black uppercase tracking-widest text-xs ${formData.isActive
                                                ? 'bg-green-500/10 text-green-500 border-green-500/20 hover:bg-green-500/20'
                                                : 'bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/20'
                                                }`}
                                        >
                                            {formData.isActive ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                                            {formData.isActive ? 'Active Mode' : 'Deactive Mode'}
                                        </button>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setFormData({ ...formData, showInCustomerApp: !formData.showInCustomerApp })}
                                        className={`w-full flex items-center justify-center gap-2 py-4 rounded-2xl border transition-all cursor-pointer font-black uppercase tracking-widest text-xs ${(formData.showInCustomerApp ?? true)
                                            ? 'bg-purple-500/10 text-purple-500 border-purple-500/20 hover:bg-purple-500/20'
                                            : 'bg-dark/50 text-text-muted border-border-subtle hover:bg-surface-lighter'
                                            }`}
                                    >
                                        {(formData.showInCustomerApp ?? true) ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                                        {(formData.showInCustomerApp ?? true) ? 'Visible in Customer App' : 'Hidden from Customer App'}
                                    </button>
                                </div>
                            </div>

                            <div className="pt-4">
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="w-full bg-primary text-black py-5 rounded-2xl font-black uppercase tracking-[0.2em] text-sm hover:scale-[1.02] active:scale-[0.98] transition-all shadow-2xl shadow-primary/20 flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50"
                                >
                                    {isSubmitting ? <Loader2 className="animate-spin" size={20} /> : <Building2 size={20} />}
                                    {editingBranch ? 'Update Branch' : 'Create Branch'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={activeConfirmModal.isOpen}
                onClose={() => setActiveConfirmModal({ ...activeConfirmModal, isOpen: false })}
                onConfirm={confirmToggleStatus}
                title={activeConfirmModal.newState ? "Activate Branch" : "Deactivate Branch"}
                message={`Are you sure you want to ${activeConfirmModal.newState ? "activate" : "deactivate"} ${activeConfirmModal.branchName}?`}
                confirmText={activeConfirmModal.newState ? "Yes, Activate" : "Yes, Deactivate"}
                variant={activeConfirmModal.newState ? "primary" : "warning"}
                isLoading={isSubmitting}
            />

            <ConfirmationModal
                isOpen={openConfirmModal.isOpen}
                onClose={() => setOpenConfirmModal({ ...openConfirmModal, isOpen: false })}
                onConfirm={confirmToggleOpenStatus}
                title={openConfirmModal.newState ? "Open Branch" : "Close Branch"}
                message={`Are you sure you want to ${openConfirmModal.newState ? "open" : "close"} ${openConfirmModal.branchName}?`}
                confirmText={openConfirmModal.newState ? "Yes, Open" : "Yes, Close"}
                variant={openConfirmModal.newState ? "primary" : "warning"}
                isLoading={isSubmitting}
            />

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                onConfirm={handleDelete}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText="Delete Branch"
                variant="danger"
                isLoading={isSubmitting}
            />
        </div>
    );
}
