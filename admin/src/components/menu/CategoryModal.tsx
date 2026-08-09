import { useState, useEffect, type FormEvent } from 'react';
import { db } from '../../firebase';
import { collection, addDoc, updateDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { X, ArrowLeftRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMenuStore } from '../../store/useMenuStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import axios from 'axios';

interface CategoryModalProps {
    onClose: () => void;
    editingCategory: any;
    categories: any[];
}

export default function CategoryModal({ onClose, editingCategory, categories }: CategoryModalProps) {
    const { activeBranchId, businessId } = useAuth();
    const [loading, setLoading] = useState(false);
    const [showConflictConfirm, setShowConflictConfirm] = useState(false);
    const [conflictInfo, setConflictInfo] = useState<{ target: any; newOrder: number; currentOrder: number } | null>(null);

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

    const maxOrder = categories.length + (editingCategory ? 0 : 1);

    const [formData, setFormData] = useState({
        label: editingCategory?.label || '',
        order: editingCategory?.order || (categories.length > 0 ? Math.max(...categories.map(c => c.order || 0)) + 1 : 1),
        branchIds: (editingCategory?.branchIds || (editingCategory?.branchId ? [editingCategory.branchId] : [])) as string[],
        showOnAllBranches: editingCategory
            ? ((editingCategory.branchIds || []).includes('all') || editingCategory.branchId === 'all')
            : true
    });
    const { branches } = useMenuStore();

    const checkConflictAndSubmit = async (e: FormEvent) => {
        e.preventDefault();

        const currentBranchIds = formData.showOnAllBranches ? ['all'] : formData.branchIds;

        if (!formData.showOnAllBranches && currentBranchIds.length === 0) {
            alert("Please select at least one branch for this category, or choose to show on all branches.");
            return;
        }

        // 1. Boundary Check: Ensure order isn't higher than possible
        let finalOrder = formData.order;
        if (finalOrder > maxOrder) finalOrder = maxOrder;
        if (finalOrder < 1) finalOrder = 1;

        // 2. Conflict Check - Only triggers if they share at least one branch
        const conflictingCategory = categories.find(c =>
            c.order === finalOrder &&
            c.id !== editingCategory?.id &&
            formData.order > 0 &&
            (
                (c.branchIds || []).some((bid: string) => currentBranchIds.includes(bid)) ||
                currentBranchIds.includes('all') ||
                (c.branchIds || []).includes('all')
            )
        );

        if (conflictingCategory) {
            setConflictInfo({
                target: conflictingCategory,
                newOrder: finalOrder,
                currentOrder: editingCategory?.order || maxOrder
            });
            setShowConflictConfirm(true);
        } else {
            executeSubmit(finalOrder);
        }
    };

    const executeSubmit = async (finalOrder: number, conflictData?: any) => {
        setLoading(true);
        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();

        try {
            const timestamp = serverTimestamp();
            let savedLocally = false;

            let finalBranchIds = formData.showOnAllBranches ? ['all'] : formData.branchIds;
            
            // Aggressive cleaning to ensure no 'all' conflicts when not global
            if (!formData.showOnAllBranches) {
                finalBranchIds = (finalBranchIds || []).filter((id: any) => 
                    id && String(id).trim().toLowerCase() !== 'all'
                );
            }

            const categoryData = {
                label: formData.label,
                order: finalOrder,
                branchIds: finalBranchIds,
                branchId: formData.showOnAllBranches ? 'all' : (finalBranchIds[0] || (activeBranchId !== 'all' ? activeBranchId : '')),
                businessId: editingCategory?.businessId || businessId,
            };

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();

                    // 1. Swap conflicting category in SQLite and Firestore (if online + sync active)
                    if (conflictData) {
                        const targetId = conflictData.target.id;
                        const rows = await sqliteService.query('SELECT data FROM categories WHERE id = ?', [targetId]);
                        if (rows.length > 0) {
                            const targetData = JSON.parse(rows[0].data);
                            targetData.order = conflictData.currentOrder;
                            targetData.updatedAt = new Date().toISOString();

                            let conflictSyncStatus = 'pending';
                            if (isSqliteCloudSyncEnabled && isOnline) {
                                try {
                                    await updateDoc(doc(db, 'categories', targetId), {
                                        order: conflictData.currentOrder,
                                        updatedAt: serverTimestamp()
                                    });
                                    conflictSyncStatus = 'synced';
                                } catch (fbErr) {
                                    console.error('[Categories SQLite Swap Sync] Firestore swap failed:', fbErr);
                                }
                            }

                            await sqliteService.run(
                                'INSERT INTO categories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [targetId, JSON.stringify(targetData), new Date().toISOString(), conflictSyncStatus]
                            );
                        }
                    }

                    // 2. Insert or update the current category
                    const categoryId = editingCategory?.id || `category_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const localCategoryData = {
                        id: categoryId,
                        ...categoryData,
                        updatedAt: new Date().toISOString(),
                        createdAt: editingCategory?.createdAt || new Date().toISOString()
                    };

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && isOnline) {
                        try {
                            const fbData = {
                                ...categoryData,
                                updatedAt: serverTimestamp()
                            };
                            if (editingCategory) {
                                await updateDoc(doc(db, 'categories', editingCategory.id), fbData);
                            } else {
                                await setDoc(doc(db, 'categories', categoryId), {
                                    ...fbData,
                                    createdAt: serverTimestamp()
                                });
                            }
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Categories SQLite Sync] Firestore save failed, leaving pending:', fbErr);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO categories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [categoryId, JSON.stringify(localCategoryData), new Date().toISOString(), syncStatus]
                    );

                    // Trigger immediate sync/refetch
                    useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);

                    onClose();
                    return;
                } catch (err: any) {
                    console.error("Local SQLite category save failed:", err);
                    alert(`Failed to save category locally: ${err.message}`);
                    setLoading(false);
                    return;
                }
            }

            if (isMongoLocalEnabled) {
                try {
                    const categoryId = editingCategory?.id || `category_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const localCategoryData = {
                        id: categoryId,
                        ...categoryData,
                        name: formData.label,
                        label: formData.label,
                        updatedAt: new Date().toISOString(),
                        createdAt: editingCategory?.createdAt || new Date().toISOString()
                    };

                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../../services/mongoService');
                        if (conflictData) {
                            await mongoService.updateOne('categories', { id: conflictData.target.id }, {
                                order: conflictData.currentOrder,
                                updatedAt: new Date().toISOString()
                            });
                        }

                        await mongoService.updateOne('categories', { id: categoryId }, localCategoryData, true);
                        savedLocally = true;

                        const { categories } = useMenuStore.getState();
                        let newCategories;
                        if (editingCategory) {
                            newCategories = categories.map(c => c.id === localCategoryData.id ? { ...c, ...localCategoryData } : c);
                        } else {
                            newCategories = [...categories, localCategoryData].sort((a, b) => (a.order || 0) - (b.order || 0));
                        }

                        if (conflictData) {
                            newCategories = newCategories.map(c => 
                                c.id === conflictData.target.id ? { ...c, order: conflictData.currentOrder } : c
                            );
                        }

                        useMenuStore.setState({ categories: newCategories });
                        useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);
                    } else {
                        // HTTP API fallback for local-server
                        if (conflictData) {
                            await axios.put(`http://${mongoIp}:3001/api/categories/${conflictData.target.id}`, {
                                order: conflictData.currentOrder,
                                updatedAt: new Date().toISOString()
                            }, { timeout: 3000 }).catch(() => {});
                        }

                        const response = await axios.post(`http://${mongoIp}:3001/api/categories`, localCategoryData, {
                            timeout: 3000
                        });

                        if (response.data && response.data.success) {
                            savedLocally = true;
                            const { categories } = useMenuStore.getState();
                            const updatedCategory = response.data.data || localCategoryData;
                            
                            let newCategories;
                            if (editingCategory) {
                                newCategories = categories.map(c => c.id === updatedCategory.id ? { ...c, ...updatedCategory, label: updatedCategory.label || updatedCategory.name } : c);
                            } else {
                                newCategories = [...categories, { ...updatedCategory, label: updatedCategory.label || updatedCategory.name }].sort((a, b) => (a.order || 0) - (b.order || 0));
                            }

                            if (conflictData) {
                                newCategories = newCategories.map(c => 
                                    c.id === conflictData.target.id ? { ...c, order: conflictData.currentOrder } : c
                                );
                            }

                            useMenuStore.setState({ categories: newCategories });
                            useMenuStore.getState().sync('menu-page', activeBranchId, businessId, false, true);
                        }
                    }
                } catch (err: any) {
                    console.error("Local category save failed:", err);
                    alert(`Failed to save category locally: ${err?.message || 'Connection error'}`);
                    setLoading(false);
                    return;
                }

                if (!savedLocally) {
                    alert("Local server returned failure.");
                    setLoading(false);
                    return;
                }
            }

            if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                // If conflict exists, swap the other category first
                if (conflictData) {
                    await updateDoc(doc(db, 'categories', conflictData.target.id), {
                        order: conflictData.currentOrder,
                        updatedAt: timestamp
                    });
                }

                const firestoreData = {
                    ...categoryData,
                    updatedAt: timestamp
                };

                if (editingCategory) {
                    await updateDoc(doc(db, 'categories', editingCategory.id), firestoreData);
                } else {
                    await addDoc(collection(db, 'categories'), {
                        ...firestoreData,
                        createdAt: timestamp
                    });
                }
            }

            onClose();
        } catch (error) {
            console.error("Error saving category:", error);
            alert("Error saving category.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-2xl overflow-y-auto max-h-[90vh] no-scrollbar">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-lg sm:text-2xl font-black text-text-main uppercase tracking-widest">
                        {editingCategory ? 'Edit Category' : 'Add New Category'}
                    </h2>
                    <button onClick={onClose} className="size-8 rounded-full bg-surface-lighter flex items-center justify-center text-text-muted hover:text-text-main transition-all cursor-pointer hover:bg-surface-light">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={checkConflictAndSubmit} className="space-y-4 sm:space-y-6">
                    <div className="space-y-2">
                        <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Category Name</label>
                        <input
                            required
                            className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none placeholder:text-text-muted/50"
                            value={formData.label}
                            onChange={e => setFormData({ ...formData, label: e.target.value })}
                            placeholder="e.g. Pasta"
                        />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-between items-center ml-1">
                            <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Display Order</label>
                            <span className="text-[9px] text-text-muted font-mono">Max: {maxOrder}</span>
                        </div>
                        <input
                            required
                            type="number"
                            min="1"
                            max={maxOrder}
                            className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-text-main text-sm focus:ring-1 focus:ring-primary outline-none"
                            value={formData.order}
                            onChange={e => {
                                let val = parseInt(e.target.value);
                                if (isNaN(val)) val = 1;
                                if (val > maxOrder) val = maxOrder;
                                setFormData({ ...formData, order: val });
                            }}
                        />
                        <p className="text-[9px] text-text-muted/70 ml-1 italic">Controls the position in the menu bar.</p>
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between bg-surface-lighter p-3 rounded-xl border border-border-subtle">
                            <div className="flex flex-col gap-0.5">
                                <label className="text-[10px] font-black text-text-main uppercase tracking-widest leading-none">Show on All Branches</label>
                                <p className="text-[9px] text-text-muted font-bold uppercase tracking-tighter">Will be visible at every location</p>
                            </div>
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
                        </div>

                        {!formData.showOnAllBranches && (
                            <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                                <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1 text-primary">Target Branches</label>
                                <div className="grid grid-cols-2 gap-2 mt-1 max-h-40 overflow-y-auto no-scrollbar p-1">
                                    {branches.map(b => (
                                        <label key={b.id} className={`flex items-center gap-2 p-3 bg-surface-lighter border rounded-xl cursor-pointer hover:border-primary/50 transition-all ${formData.branchIds.includes(b.id) ? 'border-primary bg-primary/5' : 'border-border-subtle'} `}>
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
                                            <span className="text-[10px] font-bold text-text-main uppercase tracking-tight line-clamp-1">{b.name}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {showConflictConfirm && conflictInfo && (
                        <div className="p-4 bg-primary/5 border border-primary/20 rounded-2xl animate-in fade-in zoom-in-95 duration-200">
                            <div className="flex gap-3">
                                <ArrowLeftRight className="w-5 h-5 text-primary" />
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-text-main mb-1">Position Swap Required</p>
                                    <p className="text-[10px] text-text-muted leading-relaxed">
                                        Position <span className="text-primary">#{conflictInfo.newOrder}</span> is currently held by <span className="text-text-main">"{conflictInfo.target.label}"</span>.
                                        They will move to position <span className="text-primary">#{conflictInfo.currentOrder}</span>.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => executeSubmit(conflictInfo.newOrder, conflictInfo)}
                                        className="mt-3 text-[10px] font-black uppercase text-primary hover:underline cursor-pointer"
                                    >
                                        I Understand, Confirm Swap
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4 sm:pt-6 border-t border-border-subtle">
                        {!showConflictConfirm && (
                            <>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="w-full sm:w-auto px-6 py-3 rounded-xl border border-border-subtle text-text-muted font-bold hover:text-text-main hover:bg-surface-lighter transition-all text-xs sm:text-sm cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={loading || (activeBranchId === 'all' && !formData.showOnAllBranches && formData.branchIds.length === 0)}
                                    className="w-full sm:w-auto px-8 py-3 bg-primary text-black font-black rounded-xl shadow-lg hover:shadow-primary/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 text-xs sm:text-sm"
                                >
                                    {loading && <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>}
                                    {(activeBranchId === 'all' && !formData.showOnAllBranches && formData.branchIds.length === 0) ? 'Select Branch' : (editingCategory ? 'Update' : 'Create')}
                                </button>
                            </>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}
