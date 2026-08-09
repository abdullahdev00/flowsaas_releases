import { useState, useEffect, type FormEvent } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { X, Edit2, Trash2, Building } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMenuStore } from '../../store/useMenuStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import axios from 'axios';

interface CompanyManagementModalProps {
    onClose: () => void;
}

export default function CompanyManagementModal({ onClose }: CompanyManagementModalProps) {
    const { activeBranchId, businessId } = useAuth();
    const { companies, sync: syncMenu } = useMenuStore();
    const [loading, setLoading] = useState(false);
    const [name, setName] = useState('');
    const [editingCompany, setEditingCompany] = useState<any | null>(null);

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

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;

        setLoading(true);
        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

        try {
            const timestamp = serverTimestamp();
            const companyId = editingCompany?.id || `company_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

            const companyData = {
                name: name.trim(),
                branchId: activeBranchId || 'all',
                branchIds: [activeBranchId || 'all'],
                businessId: editingCompany?.businessId || businessId,
                updatedAt: new Date().toISOString()
            };

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    const localCompanyData = {
                        id: companyId,
                        ...companyData,
                        createdAt: editingCompany?.createdAt || new Date().toISOString()
                    };

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const fbData = {
                                name: companyData.name,
                                businessId: companyData.businessId,
                                branchId: companyData.branchId,
                                branchIds: companyData.branchIds
                            };
                            if (editingCompany?.id) {
                                await updateDoc(doc(db, 'companies', editingCompany.id), fbData);
                            } else {
                                await setDoc(doc(db, 'companies', companyId), {
                                    ...fbData,
                                    createdAt: serverTimestamp()
                                });
                            }
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Companies SQLite Sync] Firestore save failed, leaving pending:', fbErr);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO companies (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [companyId, JSON.stringify(localCompanyData), new Date().toISOString(), syncStatus]
                    );
                } catch (err: any) {
                    console.error("Local SQLite company save failed:", err);
                    alert(`Failed to save company locally: ${err.message}`);
                    setLoading(false);
                    return;
                }
            }

            if (isMongoLocalEnabled) {
                try {
                    const localData = {
                        id: companyId,
                        name: companyData.name,
                        businessId: companyData.businessId,
                        branchId: companyData.branchId,
                        branchIds: companyData.branchIds,
                        updatedAt: new Date().toISOString()
                    };

                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.updateOne('companies', { id: companyId }, localData, true);
                    } else {
                        const activeIp = mongoIp || '127.0.0.1';
                        const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                        await axios.post(`http://${targetIp}:3001/api/companies`, localData, {
                            timeout: 3000
                        });
                    }
                } catch (err: any) {
                    console.error("Failed to save to local MongoDB:", err);
                    alert(`Failed to save company locally: ${err.message}`);
                    setLoading(false);
                    return;
                }
            }

            if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                const fbData = {
                    name: companyData.name,
                    businessId: companyData.businessId,
                    branchId: companyData.branchId,
                    branchIds: companyData.branchIds,
                    updatedAt: timestamp
                };

                if (editingCompany?.id) {
                    await updateDoc(doc(db, 'companies', editingCompany.id), fbData);
                } else {
                    await addDoc(collection(db, 'companies'), {
                        ...fbData,
                        createdAt: timestamp
                    });
                }
            }

            // Sync/Refresh Store
            syncMenu('menu-page', activeBranchId, businessId, false, true);

            setName('');
            setEditingCompany(null);
        } catch (error) {
            console.error("Error saving company:", error);
            alert("Error saving company.");
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (company: any) => {
        const confirmDelete = window.confirm(`Are you sure you want to delete "${company.name}"?`);
        if (!confirmDelete) return;

        setLoading(true);
        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

        try {
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            await deleteDoc(doc(db, 'companies', company.id));
                        } catch (fbErr) {
                            console.error('[Companies SQLite Delete Sync] Firestore delete failed:', fbErr);
                        }
                    }

                    await sqliteService.run('DELETE FROM companies WHERE id = ?', [company.id]);
                } catch (err: any) {
                    console.error("Local SQLite company delete failed:", err);
                    alert(`Failed to delete company locally: ${err.message}`);
                    setLoading(false);
                    return;
                }
            }

            if (isMongoLocalEnabled) {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        await mongoService.deleteOne('companies', { id: company.id });
                    } else {
                        const activeIp = mongoIp || '127.0.0.1';
                        const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                        await axios.delete(`http://${targetIp}:3001/api/companies/${company.id}`, {
                            timeout: 3000
                        });
                    }
                } catch (err: any) {
                    console.error("Failed to delete from local MongoDB:", err);
                    alert(`Failed to delete company locally: ${err.message}`);
                    setLoading(false);
                    return;
                }
            }

            if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                await deleteDoc(doc(db, 'companies', company.id));
            }

            // Sync/Refresh Store
            syncMenu('menu-page', activeBranchId, businessId, false, true);
        } catch (error) {
            console.error("Error deleting company:", error);
            alert("Error deleting company.");
        } finally {
            setLoading(false);
        }
    };

    const startEdit = (company: any) => {
        setEditingCompany(company);
        setName(company.name);
    };

    const cancelEdit = () => {
        setEditingCompany(null);
        setName('');
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 text-text-muted hover:text-text-main hover:bg-surface-light p-1.5 rounded-lg transition-all cursor-pointer"
                >
                    <X size={20} />
                </button>

                <div className="flex items-center gap-3 mb-6">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                        <Building size={20} />
                    </div>
                    <div>
                        <h2 className="text-lg font-black text-text-main uppercase tracking-tight">Companies</h2>
                        <p className="text-[10px] text-text-muted">Manage product brands & suppliers</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 shrink-0 mb-6">
                    <div className="space-y-2">
                        <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">
                            {editingCompany ? 'Edit Company Name' : 'New Company Name'}
                        </label>
                        <div className="flex gap-2">
                            <input
                                required
                                type="text"
                                className="flex-1 bg-surface-lighter border border-border-subtle rounded-xl py-2.5 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                placeholder="e.g. Coca-Cola, PepsiCo"
                            />
                            <button
                                type="submit"
                                disabled={loading || !name.trim()}
                                className="px-6 py-2.5 bg-primary text-black rounded-xl text-[10px] font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer shadow-lg shadow-primary/10"
                            >
                                {editingCompany ? 'Update' : 'Save'}
                            </button>
                        </div>
                    </div>
                    {editingCompany && (
                        <button
                            type="button"
                            onClick={cancelEdit}
                            className="text-[9px] font-black uppercase text-text-muted hover:text-red-500 cursor-pointer ml-1"
                        >
                            Cancel Edit
                        </button>
                    )}
                </form>

                <div className="flex-1 overflow-y-auto no-scrollbar space-y-2">
                    <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1 shrink-0 block">
                        Existing Companies ({companies.length})
                    </label>
                    {companies.length === 0 ? (
                        <div className="text-center py-8 text-text-muted text-xs bg-surface-lighter rounded-xl border border-border-subtle/50">
                            No companies added yet.
                        </div>
                    ) : (
                        companies.map((comp) => (
                            <div
                                key={comp.id}
                                className="flex items-center justify-between p-3.5 bg-surface-lighter hover:bg-surface-light border border-border-subtle rounded-xl transition-all group"
                            >
                                <span className="text-xs font-bold text-text-main uppercase tracking-tight truncate mr-2">
                                    {comp.name}
                                </span>
                                <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                    <button
                                        type="button"
                                        onClick={() => startEdit(comp)}
                                        className="p-1.5 text-text-muted hover:text-primary hover:bg-surface-light rounded-lg transition-colors cursor-pointer"
                                        title="Edit Company"
                                    >
                                        <Edit2 size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(comp)}
                                        className="p-1.5 text-text-muted hover:text-red-500 hover:bg-surface-light rounded-lg transition-colors cursor-pointer"
                                        title="Delete Company"
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
