import { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    addDoc,
    deleteDoc,
    writeBatch,
    doc,
    query,
    orderBy,
    Timestamp,
    getDocs,
    where,
    limit
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { ChevronDown, PlusSquare, Edit2, Trash2, X, Package, Globe, Store, CheckCircle2, History } from 'lucide-react';
import { useMenuStore } from '../store/useMenuStore';
import { logInventoryTransaction, type InventoryLog } from '../utils/inventory_control';
import InventoryHistoryModal from '../components/inventory/InventoryHistoryModal';
import StockAdjustModal from '../components/inventory/StockAdjustModal';
import { useConfig } from '../context/ConfigContext';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { HardDrive, Cloud, RefreshCcw, Server } from 'lucide-react';

interface InventoryItem {
    id: string;
    name: string;
    quantity: number;
    stockIn?: number;  // Added: Total units added over time
    stockOut?: number; // Added: Total units removed/sold
    unit: string;
    minStock: number;
    alertDays: number;
    unitCost?: number;
    expiryDate: Timestamp | null;
    updatedAt: Timestamp;
    branchId: string;
    branchIds?: string[];
    createdAt?: Timestamp | string | any;
    businessId?: string | null;
}

export default function Inventory() {
    const { activeBranchId, role, branchAccess, businessId, isFirebaseLegacy, user, name: userName } = useAuth();
    const isSuperAdmin = role === 'superadmin';
    const { branches, sync: syncMenu, unsync: unsyncMenu } = useMenuStore();
    const [items, setItems] = useState<InventoryItem[]>(() => {
        const cached = localStorage.getItem('inventory_cache');
        return cached ? JSON.parse(cached) : [];
    });
    const [loading, setLoading] = useState(!localStorage.getItem('inventory_cache'));
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const { searchQuery } = useSearch();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
    const [statusFilter, setStatusFilter] = useState('All');
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);
    const [historySearchTerm, setHistorySearchTerm] = useState('');
    const [stockAdjustItem, setStockAdjustItem] = useState<InventoryItem | null>(null);
    const { settings } = useConfig();

    // Helper to safely convert Firebase Timestamp to Date (handles serialized objects from cache)
    const safeToDate = (timestamp: any): Date | null => {
        if (!timestamp) return null;
        if (typeof timestamp.toDate === 'function') return timestamp.toDate();
        if (timestamp.seconds !== undefined) return new Date(timestamp.seconds * 1000);
        return new Date(timestamp);
    };

    // Delete Confirmation State
    const [confirmAction, setConfirmAction] = useState<{
        isOpen: boolean;
        itemId: string;
    }>({
        isOpen: false,
        itemId: ''
    });

    function getStatus(item: InventoryItem) {
        const badges: { label: string, color: string }[] = [];

        // Expiry Status
        const expiryDate = safeToDate(item.expiryDate);
        const isExpired = expiryDate && expiryDate < new Date();
        const alertThreshold = (item.alertDays || 7) * 24 * 60 * 60 * 1000;
        const isExpiringSoon = expiryDate && !isExpired &&
            expiryDate < new Date(Date.now() + alertThreshold);

        if (isExpired) badges.push({ label: 'Expired', color: 'bg-red-500/20 text-red-500 border-red-500/20' });
        else if (isExpiringSoon) badges.push({ label: 'Expiring Soon', color: 'bg-orange-500/20 text-orange-500 border-orange-500/20' });

        // Stock Status
        if (item.quantity <= 0) badges.push({ label: 'Out of Stock', color: 'bg-red-500/20 text-red-500 border-red-500/20' });
        else if (item.quantity <= item.minStock) badges.push({ label: 'Low Stock', color: 'bg-yellow-500/20 text-yellow-500 border-yellow-500/20' });

        if (badges.length === 0) badges.push({ label: 'Normal', color: 'bg-green-500/20 text-green-500 border-green-500/20' });

        return badges;
    }

    const [formData, setFormData] = useState({
        name: '',
        quantity: 0,
        unit: 'kg',
        minStock: 5,
        alertDays: 7,
        unitCost: 0,
        expiryDate: '',
        branchIds: activeBranchId === 'all' ? [] : (activeBranchId ? [activeBranchId] : []),
        showOnAllBranches: activeBranchId === 'all',
        branchOverrides: {} as Record<string, any>, // Store per-branch full config
    });

    const { isLocalFirst, localServerIp, isServerOnline, isMongoLocalEnabled, mongoIp, isMongoOnline, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();
    const [pendingSyncCount, setPendingSyncCount] = useState(0);

    const isAnyLocalMode = isLocalFirst || isMongoLocalEnabled;
    const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
    const isAnyOnline = isMongoLocalEnabled ? isMongoOnline : isServerOnline;

    const fetchLocalInventory = async () => {
        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
        if (isTauri && isMongoLocalEnabled) {
            try {
                const { mongoService } = await import('../services/mongoService');
                const allData = await mongoService.find('inventory', {}).catch(() => []);
                const filtered = activeBranchId && activeBranchId !== 'all'
                    ? allData.filter((item: any) =>
                        item.branchId === activeBranchId || 
                        item.branchId === 'all' || 
                        item.branchId === 'global' ||
                        (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(activeBranchId) || item.branchIds.includes('all')))
                    )
                    : allData;
                
                setItems(filtered);
                localStorage.setItem('inventory_cache', JSON.stringify(filtered));
                setLoading(false);
                return;
            } catch (err) {
                console.error("Native Tauri Mongo inventory fetch error:", err);
            }
        }

        if (!isAnyOnline) return;
        try {
            const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : (activeIp || '127.0.0.1');
            const res = await fetch(`http://${targetIp}:3001/api/inventory`);
            const data = await res.json();
            if (data.success) {
                const allData = data.data as InventoryItem[];
                const filtered = activeBranchId && activeBranchId !== 'all'
                    ? allData.filter((item: any) =>
                        item.branchId === activeBranchId || 
                        item.branchId === 'all' || 
                        item.branchId === 'global' ||
                        (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(activeBranchId) || item.branchIds.includes('all')))
                    )
                    : allData;
                
                setItems(filtered);
                localStorage.setItem('inventory_cache', JSON.stringify(filtered));
                setLoading(false);
            }
        } catch (err) {
            console.error("Local fetch error:", err);
        }
    };

    // --- SQLITE FETCH ---
    const fetchSqliteInventory = async () => {
        try {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();
            const rows = await sqliteService.query('SELECT id, data FROM inventories');
            const allData = rows.map((r: any) => ({ id: r.id, ...JSON.parse(r.data) })) as InventoryItem[];
            const filtered = activeBranchId && activeBranchId !== 'all'
                ? allData.filter((item: any) =>
                    item.branchId === activeBranchId ||
                    item.branchId === 'all' ||
                    item.branchId === 'global' ||
                    (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(activeBranchId) || item.branchIds.includes('all')))
                )
                : allData;
            setItems(filtered);
            localStorage.setItem('inventory_cache', JSON.stringify(filtered));
            setLoading(false);
        } catch (err) {
            console.error('SQLite inventory fetch error:', err);
            setLoading(false);
        }
    };

    const fetchSyncQueue = async () => {
        if (!isAnyOnline) return;
        try {
            const res = await fetch(`http://${activeIp}:3001/api/sync/queue`);
            const result = await res.json();
            if (result.success && result.queue) {
                const count = result.queue.filter((q: any) => 
                    q.entityType === 'inventory_history' || 
                    q.entityType === 'inventory'
                ).length;
                setPendingSyncCount(count);
            }
        } catch(e) {}
    };

    useEffect(() => {
        // --- SQLITE MODE ---
        if (isSqliteLocalEnabled) {
            fetchSqliteInventory();
            const interval = setInterval(fetchSqliteInventory, 4000);
            return () => clearInterval(interval);
        }

        if (isAnyLocalMode) {
            fetchLocalInventory();
            fetchSyncQueue();
            
            const invInterval = setInterval(fetchLocalInventory, 5000); 
            const syncInterval = setInterval(fetchSyncQueue, 3000);
            
            return () => {
                clearInterval(invInterval);
                clearInterval(syncInterval);
            };
        }

        // CLOUD MODE - Only if NOT in any local mode
        setLoading(true);
        syncMenu('inventory-page', activeBranchId, businessId, isFirebaseLegacy);

        const q = query(collection(db, 'inventory'), orderBy('name', 'asc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const allData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as InventoryItem[];

            const filtered = activeBranchId && activeBranchId !== 'all'
                ? allData.filter((item: any) =>
                    item.branchId === activeBranchId || 
                    item.branchId === 'all' || 
                    item.branchId === 'global' ||
                    (item.branchIds && Array.isArray(item.branchIds) && (item.branchIds.includes(activeBranchId) || item.branchIds.includes('all')))
                )
                : allData;

            setItems(filtered);
            localStorage.setItem('inventory_cache', JSON.stringify(filtered));
            setLoading(false);
        }, (err) => {
            console.error("Firestore error:", err);
            setLoading(false);
        });

        return () => {
            unsubscribe();
            unsyncMenu('inventory-page');
        };
    }, [activeBranchId, isLocalFirst, isMongoLocalEnabled, isServerOnline, isMongoOnline, localServerIp, mongoIp, isSqliteLocalEnabled]);

    const filteredItems = useMemo(() => {
        return items.filter(item => {
            const name = item?.name || '';
            const matchesSearch = name.toLowerCase().includes(searchQuery.toLowerCase());
            if (!matchesSearch) return false;

            if (statusFilter === 'All') return true;

            const badges = getStatus(item);
            return badges.some(b => b.label === statusFilter);
        });
    }, [items, searchQuery, statusFilter]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const safeDate = (d: string) => {
                if (!d) return null;
                const date = new Date(d);
                return isNaN(date.getTime()) ? null : Timestamp.fromDate(date);
            };

            const baseData: any = { ...formData };
            delete baseData.showOnAllBranches;
            delete baseData.branchOverrides;

            // Determine local/mongo state
            const isAnyLocalMode = isLocalFirst || isMongoLocalEnabled;
            const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
            const isAnyOnline = isMongoLocalEnabled ? isMongoOnline : isServerOnline;

            // Prepare primary data
            const primaryData: any = {
                ...baseData,
                minStock: Number(formData.minStock),
                alertDays: Number(formData.alertDays),
                unitCost: Number(formData.unitCost),
                expiryDate: isAnyLocalMode ? (formData.expiryDate ? new Date(formData.expiryDate).toISOString() : null) : safeDate(formData.expiryDate),
                updatedAt: isAnyLocalMode ? new Date().toISOString() : Timestamp.now(),
                branchIds: formData.showOnAllBranches ? ['all'] : formData.branchIds,
                branchId: formData.showOnAllBranches ? 'all' : (formData.branchIds[0] || (editingItem ? editingItem.branchId : activeBranchId)),
                businessId: isFirebaseLegacy ? null : (editingItem?.businessId || businessId),
            };

            // --- SQLITE MODE ---
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const now = new Date().toISOString();
                    const itemId = editingItem?.id || `inv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

                    const saveData: any = {
                        ...primaryData,
                        id: itemId,
                        quantity: Number(formData.quantity),
                        createdAt: editingItem ? editingItem.createdAt : now,
                        stockIn: editingItem ? editingItem.stockIn : Number(formData.quantity),
                        stockOut: editingItem ? editingItem.stockOut : 0,
                        expiryDate: formData.expiryDate ? new Date(formData.expiryDate).toISOString() : null,
                        updatedAt: now,
                    };

                    let syncStatus = 'pending';
                    if (isSqliteCloudSyncEnabled && navigator.onLine) {
                        try {
                            if (editingItem) {
                                const batch = writeBatch(db);
                                const cloudData = { ...saveData, updatedAt: Timestamp.now(), expiryDate: formData.expiryDate ? Timestamp.fromDate(new Date(formData.expiryDate)) : null };
                                delete cloudData.id;
                                batch.update(doc(db, 'inventory', editingItem.id), cloudData);
                                await batch.commit();
                            } else {
                                const cloudData = { ...saveData, createdAt: Timestamp.now(), updatedAt: Timestamp.now(), expiryDate: formData.expiryDate ? Timestamp.fromDate(new Date(formData.expiryDate)) : null };
                                delete cloudData.id;
                                await addDoc(collection(db, 'inventory'), cloudData);
                            }
                            syncStatus = 'synced';
                        } catch (fbErr) {
                            console.error('[Inventory] Firestore cloud sync failed:', fbErr);
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO inventories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [itemId, JSON.stringify(saveData), now, syncStatus]
                    );

                    if (!editingItem) {
                        await logInventoryTransaction({
                            itemId,
                            itemName: formData.name,
                            type: 'add',
                            quantity: Number(formData.quantity),
                            previousQuantity: 0,
                            newQuantity: Number(formData.quantity),
                            branchId: primaryData.branchId,
                            userId: user?.uid,
                            userName: userName || user?.displayName || user?.email?.split('@')[0],
                            notes: 'Initial stock registration',
                            businessDate: settings?.businessDate || new Date().toISOString().split('T')[0]
                        });
                    }

                    await fetchSqliteInventory();
                    setIsModalOpen(false);
                    resetForm();
                } catch (sqlErr: any) {
                    console.error('SQLite save error:', sqlErr);
                    alert(`Failed to save locally: ${sqlErr.message || sqlErr}`);
                } finally {
                    setIsSaving(false);
                }
                return;
            }

            if (isAnyLocalMode) {
                if (!isAnyOnline) {
                    alert('Local server is offline. Cannot save changes.');
                    setIsSaving(false);
                    return;
                }
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    const itemId = editingItem ? editingItem.id : `inv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    const localPayload = {
                        ...primaryData,
                        createdAt: editingItem ? editingItem.createdAt : new Date().toISOString(),
                        stockIn: editingItem ? editingItem.stockIn : Number(formData.quantity),
                        stockOut: editingItem ? editingItem.stockOut : 0,
                        quantity: Number(formData.quantity),
                        id: itemId,
                        updatedAt: new Date().toISOString()
                    };

                    if (isTauri && isMongoLocalEnabled) {
                        const { mongoService } = await import('../services/mongoService');
                        await mongoService.updateOne('inventory', { id: itemId }, localPayload, true);
                    } else {
                        const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : (activeIp || '127.0.0.1');
                        const LOCAL_API = `http://${targetIp}:3001/api/inventory`;
                        const method = editingItem ? 'PUT' : 'POST';
                        const url = editingItem ? `${LOCAL_API}/${editingItem.id}` : LOCAL_API;

                        const res = await fetch(url, {
                            method,
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(localPayload)
                        });

                        if (!res.ok) throw new Error('Local save failed');
                    }
                    
                    // Create history log for the new/updated item
                    const savedItemId = itemId;
                    
                    if (!editingItem) {
                        // New item → log initial stock registration
                        await logInventoryTransaction({
                            itemId: savedItemId,
                            itemName: formData.name,
                            type: 'add',
                            quantity: Number(formData.quantity),
                            previousQuantity: 0,
                            newQuantity: Number(formData.quantity),
                            branchId: primaryData.branchId,
                            userId: user?.uid,
                            userName: userName || user?.displayName || user?.email?.split('@')[0],
                            notes: 'Initial stock registration',
                            businessDate: settings?.businessDate || new Date().toISOString().split('T')[0]
                        });
                    }

                    await fetchLocalInventory();
                    setIsModalOpen(false);
                    resetForm();
                } catch (mongoErr: any) {
                    console.error("Local save error:", mongoErr);
                    alert(`Failed to save to local server: ${mongoErr.message || mongoErr}`);
                } finally {
                    setIsSaving(false);
                }
                return;
            } else {
                // CLOUD MODE
                if (editingItem) {
                    const batch = writeBatch(db);
                    
                    // Cloud timestamp
                    primaryData.updatedAt = Timestamp.now();
                    primaryData.expiryDate = safeDate(formData.expiryDate);

                    batch.update(doc(db, 'inventory', editingItem.id), primaryData);

                    // BULK PROPAGATION (Cloud only usually)
                    if (!formData.showOnAllBranches && formData.branchIds.length > 1) {
                        formData.branchIds.forEach(bId => {
                            if (bId === editingItem.branchId) return;
                            const sibling = items.find(it => it.name === editingItem.name && it.branchId === bId);
                            const override = formData.branchOverrides[bId] || {};
                            const bData: any = {
                                ...formData,
                                quantity: sibling ? sibling.quantity : 0,
                                minStock: override.minStock !== undefined ? Number(override.minStock) : Number(formData.minStock),
                                unitCost: override.unitCost !== undefined ? Number(override.unitCost) : Number(formData.unitCost),
                                alertDays: override.alertDays !== undefined ? Number(override.alertDays) : Number(formData.alertDays),
                                expiryDate: safeDate(override.expiryDate || formData.expiryDate),
                                updatedAt: Timestamp.now(),
                                branchId: bId,
                                branchIds: [bId]
                            };
                            delete bData.showOnAllBranches;
                            delete bData.branchOverrides;

                            if (sibling) {
                                batch.update(doc(db, 'inventory', sibling.id), bData);
                            } else {
                                const newRef = doc(collection(db, 'inventory'));
                                bData.createdAt = Timestamp.now();
                                bData.stockIn = 0;
                                bData.stockOut = 0;
                                batch.set(newRef, bData);
                                
                                const newSiblingLog: InventoryLog = {
                                    itemId: newRef.id,
                                    itemName: bData.name,
                                    type: 'add',
                                    quantity: 0,
                                    previousQuantity: 0,
                                    newQuantity: 0,
                                    timestamp: new Date(),
                                    branchId: bId,
                                    userId: user?.uid,
                                    userName: userName || user?.displayName || user?.email?.split('@')[0],
                                    notes: 'New asset established via bulk propagation',
                                    businessDate: settings?.businessDate || new Date().toISOString().split('T')[0]
                                };
                                batch.set(doc(collection(db, 'inventory_history')), newSiblingLog);
                            }
                        });
                    }
                    await batch.commit();
                } else {
                    // NEW ITEM CLOUD
                    if (!formData.showOnAllBranches && formData.branchIds.length > 1) {
                        const batch = writeBatch(db);
                        formData.branchIds.forEach(bId => {
                            const override = formData.branchOverrides[bId] || {};
                            const bQty = override.quantity !== undefined ? override.quantity : Number(formData.quantity);
                            const newRef = doc(collection(db, 'inventory'));
                            batch.set(newRef, {
                                ...primaryData,
                                quantity: Number(bQty),
                                minStock: override.minStock !== undefined ? Number(override.minStock) : Number(formData.minStock),
                                unitCost: override.unitCost !== undefined ? Number(override.unitCost) : Number(formData.unitCost),
                                alertDays: override.alertDays !== undefined ? Number(override.alertDays) : Number(formData.alertDays),
                                expiryDate: safeDate(override.expiryDate || formData.expiryDate),
                                updatedAt: Timestamp.now(),
                                createdAt: Timestamp.now(),
                                branchId: bId,
                                branchIds: [bId],
                                stockIn: Number(bQty),
                                stockOut: 0
                            });

                            const log: InventoryLog = {
                                itemId: newRef.id,
                                itemName: formData.name,
                                type: 'add',
                                quantity: Number(bQty),
                                previousQuantity: 0,
                                newQuantity: Number(bQty),
                                timestamp: new Date(),
                                branchId: bId,
                                userId: user?.uid,
                                userName: userName || user?.displayName || user?.email?.split('@')[0],
                                notes: 'Initial stock registration (Bulk)',
                                businessDate: settings?.businessDate || new Date().toISOString().split('T')[0]
                            };
                            batch.set(doc(collection(db, 'inventory_history')), log);
                        });
                        await batch.commit();
                    } else {
                        const data: any = {
                            ...primaryData,
                            quantity: Number(formData.quantity),
                            createdAt: Timestamp.now(),
                            updatedAt: Timestamp.now(),
                            stockIn: Number(formData.quantity),
                            stockOut: 0
                        };
                        const newDoc = await addDoc(collection(db, 'inventory'), data);
                        await logInventoryTransaction({
                            itemId: newDoc.id,
                            itemName: formData.name,
                            type: 'add',
                            quantity: Number(formData.quantity),
                            previousQuantity: 0,
                            newQuantity: Number(formData.quantity),
                            branchId: data.branchId,
                            userId: user?.uid,
                            userName: userName || user?.displayName || user?.email?.split('@')[0],
                            notes: 'Initial stock registration',
                            businessDate: settings?.businessDate || new Date().toISOString().split('T')[0]
                        });
                    }
                }
            }

            setIsModalOpen(false);
            resetForm();
        } catch (error) {
            console.error("Error saving item:", error);
            alert("Failed to save item. Check connection.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!confirmAction.itemId) return;
        setIsDeleting(true);
        try {
            const isAnyLocalMode = isLocalFirst || isMongoLocalEnabled;
            const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
            const isAnyOnline = isMongoLocalEnabled ? isMongoOnline : isServerOnline;

            // --- SQLITE MODE ---
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    if (isSqliteCloudSyncEnabled && navigator.onLine) {
                        try {
                            await deleteDoc(doc(db, 'inventory', confirmAction.itemId));
                        } catch (fbErr) {
                            console.error('[Inventory] Cloud delete failed, continuing locally:', fbErr);
                        }
                    }

                    await sqliteService.run('DELETE FROM inventories WHERE id = ?', [confirmAction.itemId]);
                    await fetchSqliteInventory();
                } catch (sqlErr) {
                    console.error('SQLite delete error:', sqlErr);
                    alert('Failed to delete item locally');
                }
                setConfirmAction({ isOpen: false, itemId: '' });
                setIsDeleting(false);
                return;
            }

            if (isAnyLocalMode) {
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri && isMongoLocalEnabled) {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.deleteOne('inventory', { id: confirmAction.itemId });
                    await fetchLocalInventory();
                    setConfirmAction({ isOpen: false, itemId: '' });
                    return;
                }

                if (!isAnyOnline) {
                    alert('Local server is offline. Cannot delete item.');
                    setIsDeleting(false);
                    return;
                }
                const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : (activeIp || '127.0.0.1');
                const res = await fetch(`http://${targetIp}:3001/api/inventory/${confirmAction.itemId}`, {
                    method: 'DELETE'
                });
                if (!res.ok) throw new Error('Local delete failed');
                await fetchLocalInventory();
                setConfirmAction({ isOpen: false, itemId: '' });
                return;
            } else {
                await deleteDoc(doc(db, 'inventory', confirmAction.itemId));
            }
            setConfirmAction({ isOpen: false, itemId: '' });
        } catch (error) {
            console.error("Error deleting item:", error);
            alert("Failed to delete item");
        } finally {
            setIsDeleting(false);
        }
    };

    const resetForm = () => {
        setFormData({
            name: '',
            quantity: 0,
            unit: 'kg',
            minStock: 5,
            alertDays: 7,
            unitCost: 0,
            expiryDate: '',
            branchIds: activeBranchId === 'all' ? [] : (activeBranchId ? [activeBranchId] : []),
            showOnAllBranches: activeBranchId === 'all',
            branchOverrides: {},
        });
        setEditingItem(null);
    };


    return (
        <div className="flex flex-col gap-6 md:gap-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 mb-2">
                <div className="space-y-1.5 w-full xl:w-auto">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tight leading-none mr-1">Inventory Control</h1>
                        <div className={`flex items-center gap-1.5 px-3 py-1 shrink-0 rounded-full text-[8px] font-black uppercase tracking-widest border ${isLocalFirst ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-orange-500/10 text-orange-400 border-orange-500/20'}`}>
                            {isLocalFirst ? <HardDrive className="w-3 h-3 shrink-0" /> : <Cloud className="w-3 h-3 shrink-0" />}
                            {isLocalFirst ? 'Local' : 'Cloud'}
                        </div>
                        {(isLocalFirst || isMongoLocalEnabled) && (
                            <div className={`flex items-center gap-1.5 px-3 py-1 shrink-0 rounded-full text-[8px] font-black uppercase tracking-widest border transition-all ${pendingSyncCount > 0 ? 'bg-orange-500/10 text-orange-400 border-orange-500/20' : 'bg-green-500/10 text-green-400 border-green-500/20'}`}>
                                <RefreshCcw className={`w-3 h-3 shrink-0 ${pendingSyncCount > 0 ? 'animate-spin' : ''}`} />
                                {pendingSyncCount > 0 ? `Syncing (${pendingSyncCount})` : 'Synced'}
                            </div>
                        )}
                        {(isLocalFirst || isMongoLocalEnabled) && (
                            <button
                                onClick={async () => {
                                    const { localServerIp, mongoIp, isMongoLocalEnabled } = useLocalServerStore.getState();
                                    const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
                                    const LOCAL_API = `http://${activeIp}:3001/api`;
                                    
                                    try {
                                        // 1. Sync Inventory Items
                                        const q = activeBranchId === 'all' 
                                            ? query(collection(db, 'inventory'))
                                            : query(collection(db, 'inventory'), 
                                                where('branchId', 'in', [activeBranchId, 'global', 'all', ''])
                                              );
                                        
                                        const snap = await getDocs(q);
                                        const { Timestamp } = await import('firebase/firestore');
                                        const items = snap.docs.map(doc => {
                                            const data = doc.data();
                                            const processData = (obj: any) => {
                                                const newObj: any = { ...obj };
                                                for (const key in newObj) {
                                                    if (newObj[key] instanceof Timestamp) {
                                                        newObj[key] = newObj[key].toDate().toISOString();
                                                    } else if (newObj[key] && typeof newObj[key] === 'object' && newObj[key].seconds) {
                                                         newObj[key] = new Date(newObj[key].seconds * 1000).toISOString();
                                                    }
                                                }
                                                return newObj;
                                            };
                                            return { id: doc.id, ...processData(data) };
                                        });
                                        
                                        if (items.length > 0) {
                                            await fetch(`${LOCAL_API}/sync/inventory`, {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ items })
                                            });
                                        }

                                        // 2. Sync Recent Inventory History (Last 200 logs)
                                        const hq = activeBranchId === 'all'
                                            ? query(collection(db, 'inventory_history'), orderBy('timestamp', 'desc'), limit(200))
                                            : query(collection(db, 'inventory_history'), 
                                                where('branchId', 'in', [activeBranchId, 'global', 'all', '']),
                                                orderBy('timestamp', 'desc'),
                                                limit(200)
                                              );
                                        
                                        const hSnap = await getDocs(hq);
                                        const logs = hSnap.docs.map(doc => {
                                            const data = doc.data();
                                            return {
                                                id: doc.id,
                                                ...data,
                                                // Convert Firestore timestamp to ISO string for PouchDB
                                                timestamp: data.timestamp instanceof Timestamp ? data.timestamp.toDate().toISOString() : data.timestamp
                                            };
                                        });

                                        if (logs.length > 0) {
                                            await fetch(`${LOCAL_API}/sync/history`, {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ logs })
                                            });
                                        }

                                        // 3. Sync Products (needed for recipes)
                                        const pq = activeBranchId === 'all'
                                            ? query(collection(db, 'products'))
                                            : query(collection(db, 'products'), where('branchId', 'in', [activeBranchId, 'global', 'all', '']));
                                        
                                        const pSnap = await getDocs(pq);
                                        const products = pSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

                                        if (products.length > 0) {
                                            await fetch(`${LOCAL_API}/sync/products`, {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ products })
                                            });
                                        }
                                        
                                        alert("✅ Cloud Data Swiped to Local Successfully!");
                                        window.location.reload(); 
                                    } catch (err) {
                                        console.error("Force Sync Error:", err);
                                        alert("❌ Sync Failed: " + (err as any).message);
                                    }
                                }}
                                className="flex items-center gap-1.5 px-3 py-1 shrink-0 rounded-full text-[8px] font-black uppercase tracking-widest border bg-purple-500/10 text-purple-400 border-purple-500/20 hover:bg-purple-500/20 transition-all cursor-pointer"
                                title="Force Refresh Local Data from Cloud"
                            >
                                <RefreshCcw className="w-3 h-3 shrink-0" />
                                Force Sync
                            </button>
                        )}
                    </div>
                    <p className="text-text-muted text-[10px] md:text-xs font-bold uppercase tracking-widest opacity-60">Resource & Stock Management</p>
                </div>
                <div className="flex flex-row flex-wrap sm:flex-nowrap items-center gap-3 w-full xl:w-auto">
                    <div className="relative w-full sm:w-36 md:w-44 shrink-0">
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="appearance-none w-full bg-dark/40 border border-border-subtle text-text-main text-[10px] font-black uppercase tracking-[0.2em] rounded-full pl-5 pr-8 py-3.5 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-xl"
                        >
                            {['All', 'Normal', 'Low Stock', 'Expiring Soon', 'Expired', 'Out of Stock'].map(status => (
                                <option key={status} value={status} className="bg-surface">{status}</option>
                            ))}
                        </select>
                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none w-5 h-5 opacity-50" />
                    </div>
                    
                    <button
                        onClick={() => {
                            setHistorySearchTerm('');
                            setIsHistoryOpen(true);
                        }}
                        className="px-5 py-3.5 bg-surface-light border border-border-subtle text-text-main rounded-full text-[10px] md:text-xs font-black uppercase tracking-widest hover:border-primary/50 transition-all shadow-xl cursor-pointer flex items-center gap-2 w-full sm:w-auto justify-center shrink-0"
                    >
                        <History className="w-5 h-5" />
                        History
                    </button>

                    <button
                        onClick={() => { resetForm(); setIsModalOpen(true); }}
                        className="px-5 py-3.5 bg-primary text-black rounded-full text-[10px] md:text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/10 cursor-pointer flex items-center gap-2 w-full sm:w-auto justify-center shrink-0"
                    >
                        <PlusSquare className="w-5 h-5" />
                        Add Asset
                    </button>
                </div>
            </div>

            {/* Inventory List - Responsive Layout */}
            <div className="bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden min-w-0">
                {/* Desktop Table View (Visible on lg and above) */}
                <div className="hidden lg:block overflow-x-auto no-scrollbar">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="text-text-muted text-[10px] font-black uppercase tracking-[0.2em] border-b border-border-subtle bg-dark/20">
                                <th className="p-6 pl-10">Asset Identification</th>
                                <th className="p-6">Current Stock</th>
                                <th className="p-6">Expiry Protocol</th>
                                <th className="p-6">Status Matrix</th>
                                <th className="p-6 text-right pr-10">Operations</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center text-gray-600 font-black uppercase tracking-widest animate-pulse">Synchronizing Data...</td>
                                </tr>
                            ) : filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center opacity-30 grayscale flex flex-col items-center">
                                        <Package className="w-16 h-16 mb-3" />
                                        <p className="text-[10px] font-black uppercase tracking-[0.2em]">Asset Database Empty</p>
                                    </td>
                                </tr>
                            ) : (
                                filteredItems.map((item) => {
                                    const status = getStatus(item);
                                    return (
                                        <tr key={item.id} className="group hover:bg-surface-light transition-all">
                                            <td className="p-6 pl-10">
                                                <div className="flex items-center gap-4">
                                                    <div className="size-10 rounded-xl bg-surface-light border border-border-subtle flex items-center justify-center text-primary group-hover:bg-primary/10 transition-all">
                                                        <Package className="w-5 h-5" />
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-black text-text-main text-sm uppercase tracking-tight group-hover:text-primary transition-colors flex items-center gap-1.5">
                                                                <span>{item.name}</span>
                                                                {isAnyLocalMode && (
                                                                    <span
                                                                        title={((item as any).isSynced !== false && (item as any).sync !== false && (item as any).synced !== false) ? 'Synced to Cloud' : 'Sync Pending'}
                                                                        className={`shrink-0 ${((item as any).isSynced !== false && (item as any).sync !== false && (item as any).synced !== false) ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                                                    >
                                                                        <Server size={12} />
                                                                    </span>
                                                                )}
                                                            </span>
                                                            <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[7px] font-black uppercase tracking-widest border ${item.branchId === 'all'
                                                                ? 'bg-primary/10 text-primary border-primary/20'
                                                                : 'bg-surface-lighter text-text-muted border-border-subtle'}`}>
                                                                {item.branchId === 'all' ? <Globe className="w-2 h-2" /> : <Store className="w-2 h-2" />}
                                                                {item.branchId === 'all' ? 'Global' : branches.find(b => b.id === item.branchId)?.name || 'Local'}
                                                            </div>
                                                        </div>
                                                        <span className="text-[8px] text-text-muted font-bold uppercase tracking-[0.2em]">Asset ID: {item.id.slice(-6).toUpperCase()}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="p-6">
                                                <div className="flex flex-col">
                                                    <div className="flex items-end gap-1 mb-1">
                                                        <span className="text-sm font-black text-text-main">{item.quantity}</span>
                                                        <span className="text-[10px] text-text-muted font-bold uppercase pb-0.5">{item.unit}</span>
                                                    </div>
                                                    <div className="w-24 h-1 bg-surface-lighter rounded-full overflow-hidden mb-1">
                                                        <div
                                                            className={`h-full transition-all duration-1000 ${(item.quantity / (item.stockIn || item.quantity)) < 0.2 ? 'bg-red-500' : 'bg-primary'
                                                                }`}
                                                            style={{ width: `${Math.min(100, (item.quantity / (item.stockIn || item.quantity)) * 100)}%` }}
                                                        />
                                                    </div>
                                                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                                                        <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest">Initial: {item.stockIn || item.quantity}</span>
                                                        <span className="text-[7px] text-text-muted opacity-30">•</span>
                                                        <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest">Limit: {item.minStock}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="p-6">
                                                <div className="flex flex-col">
                                                    <span className={`text-[10px] font-bold uppercase tracking-widest ${item.expiryDate ? 'text-text-muted' : 'text-text-muted italic'}`}>
                                                        {item.expiryDate ? safeToDate(item.expiryDate)?.toLocaleDateString() : 'N/A'}
                                                    </span>
                                                    {item.expiryDate && (
                                                        <span className="text-[8px] text-text-muted font-bold uppercase tracking-widest">Alert: {item.alertDays} Days Prev</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="p-6">
                                                <div className="flex flex-wrap gap-2">
                                                    {status.map((s, idx) => (
                                                        <div key={idx} className={`inline-flex items-center px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest ${s.color}`}>
                                                            {s.label}
                                                        </div>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="p-6 text-right pr-10">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => {
                                                            // Auto-detect siblings for batch editing
                                                            const siblings = items.filter(it => (it.name || '').trim().toLowerCase() === (item.name || '').trim().toLowerCase());
                                                            const allBranchIds = Array.from(new Set(siblings.map(s => s.branchId).filter(Boolean)));
                                                            const overrides: any = {};
                                                            siblings.forEach(s => {
                                                                overrides[s.branchId] = {
                                                                    quantity: s.quantity,
                                                                    minStock: s.minStock,
                                                                    unitCost: s.unitCost || 0,
                                                                    expiryDate: s.expiryDate ? safeToDate(s.expiryDate)?.toISOString().split('T')[0] || '' : ''
                                                                };
                                                            });

                                                            setEditingItem(item);
                                                            setFormData({
                                                                name: item.name,
                                                                quantity: item.quantity,
                                                                unit: item.unit,
                                                                minStock: item.minStock,
                                                                alertDays: item.alertDays || 7,
                                                                unitCost: item.unitCost || 0,
                                                                expiryDate: item.expiryDate ? safeToDate(item.expiryDate)?.toISOString().split('T')[0] || '' : '',
                                                                branchIds: allBranchIds,
                                                                showOnAllBranches: item.branchId === 'all',
                                                                branchOverrides: overrides,
                                                            });
                                                            setIsModalOpen(true);
                                                        }}
                                                        className="size-9 rounded-full border border-border-subtle hover:border-primary/30 hover:bg-primary/10 text-text-muted hover:text-primary transition-all flex items-center justify-center cursor-pointer"
                                                    >
                                                        <Edit2 className="w-5 h-5" />
                                                    </button>
                                                    <button
                                                        onClick={() => setStockAdjustItem(item)}
                                                        className="size-9 rounded-full border border-border-subtle hover:border-green-500/30 hover:bg-green-500/10 text-text-muted hover:text-green-500 transition-all flex items-center justify-center cursor-pointer"
                                                        title="Adjust Stock (+/-)"
                                                    >
                                                        <PlusSquare className="w-5 h-5" />
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            setHistorySearchTerm(item.name);
                                                            setIsHistoryOpen(true);
                                                        }}
                                                        className="size-9 rounded-full border border-border-subtle hover:border-blue-500/30 hover:bg-blue-500/10 text-text-muted hover:text-blue-500 transition-all flex items-center justify-center cursor-pointer"
                                                        title="View History"
                                                    >
                                                        <History className="w-5 h-5" />
                                                    </button>
                                                    <button
                                                        onClick={() => setConfirmAction({ isOpen: true, itemId: item.id })}
                                                        className="size-9 rounded-full border border-border-subtle hover:border-red-500/30 hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-all flex items-center justify-center cursor-pointer"
                                                    >
                                                        <Trash2 className="w-5 h-5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile/Tablet Card View (Visible on screens smaller than lg) */}
                <div className="lg:hidden p-4 space-y-4">
                    {loading ? (
                        <div className="p-10 text-center text-gray-600 font-black uppercase tracking-widest animate-pulse">Synchronizing Data...</div>
                    ) : filteredItems.length === 0 ? (
                        <div className="p-10 text-center opacity-30 grayscale flex flex-col items-center">
                            <Package className="w-16 h-16 mb-3" />
                            <p className="text-[10px] font-black uppercase tracking-[0.2em]">Asset Database Empty</p>
                        </div>
                    ) : (
                        filteredItems.map((item) => {
                            const status = getStatus(item);
                            return (
                                <div key={item.id} className="bg-dark/20 border border-border-subtle rounded-3xl p-5 space-y-4">
                                    <div className="flex items-start justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="size-10 rounded-xl bg-surface-light border border-border-subtle flex items-center justify-center text-primary shrink-0">
                                                <Package className="w-5 h-5" />
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <div className="flex items-center gap-2 truncate">
                                                    <span className="font-black text-text-main text-sm uppercase tracking-tight truncate flex items-center gap-1.5">
                                                        <span>{item.name}</span>
                                                        {isAnyLocalMode && (
                                                            <span
                                                                title={((item as any).isSynced !== false && (item as any).sync !== false && (item as any).synced !== false) ? 'Synced to Cloud' : 'Sync Pending'}
                                                                className={`shrink-0 ${((item as any).isSynced !== false && (item as any).sync !== false && (item as any).synced !== false) ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                                            >
                                                                <Server size={10} />
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[6px] font-black uppercase tracking-tighter border shrink-0 ${item.branchId === 'all'
                                                        ? 'bg-primary/10 text-primary border-primary/20'
                                                        : 'bg-surface-lighter text-text-muted border-border-subtle'}`}>
                                                        {item.branchId === 'all' ? <Globe className="w-1.5 h-1.5" /> : <Store className="w-1.5 h-1.5" />}
                                                        {item.branchId === 'all' ? 'Global' : branches.find(b => b.id === item.branchId)?.name || 'Local'}
                                                    </span>
                                                </div>
                                                <span className="text-[7px] text-text-muted font-bold uppercase tracking-[0.2em]">ID: {item.id.slice(-8).toUpperCase()}</span>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 justify-end">
                                            <button
                                                onClick={() => {
                                                    // Auto-detect siblings for batch editing (Mobile)
                                                    const siblings = items.filter(it => (it.name || '').trim().toLowerCase() === (item.name || '').trim().toLowerCase());
                                                    const allBranchIds = Array.from(new Set(siblings.map(s => s.branchId)));
                                                    const overrides: any = {};
                                                    siblings.forEach(s => {
                                                        overrides[s.branchId] = {
                                                            quantity: s.quantity,
                                                            minStock: s.minStock,
                                                            unitCost: s.unitCost || 0,
                                                            expiryDate: s.expiryDate ? safeToDate(s.expiryDate)?.toISOString().split('T')[0] || '' : ''
                                                        };
                                                    });

                                                    setEditingItem(item);
                                                    setFormData({
                                                        name: item.name,
                                                        quantity: item.quantity,
                                                        unit: item.unit,
                                                        minStock: item.minStock,
                                                        alertDays: item.alertDays || 7,
                                                        unitCost: item.unitCost || 0,
                                                        expiryDate: item.expiryDate ? safeToDate(item.expiryDate)?.toISOString().split('T')[0] || '' : '',
                                                        branchIds: allBranchIds,
                                                        showOnAllBranches: item.branchId === 'all',
                                                        branchOverrides: overrides,
                                                    });
                                                    setIsModalOpen(true);
                                                }}
                                                className="size-8 rounded-full border border-border-subtle bg-surface-light text-text-muted flex items-center justify-center"
                                            >
                                                <Edit2 className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => setStockAdjustItem(item)}
                                                className="size-8 rounded-full border border-border-subtle bg-surface-light text-text-muted flex items-center justify-center hover:text-green-500 hover:border-green-500/30 transition-all cursor-pointer"
                                                title="Adjust Stock (+/-)"
                                            >
                                                <PlusSquare className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setHistorySearchTerm(item.name);
                                                    setIsHistoryOpen(true);
                                                }}
                                                className="size-8 rounded-full border border-border-subtle bg-surface-light text-text-muted flex items-center justify-center hover:text-blue-500 hover:border-blue-500/30 transition-all"
                                                title="View History"
                                            >
                                                <History className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => setConfirmAction({ isOpen: true, itemId: item.id })}
                                                className="size-8 rounded-full border border-border-subtle bg-surface-light text-text-muted flex items-center justify-center hover:text-red-500 hover:border-red-500/30 transition-all"
                                            >
                                                <Trash2 className="w-4 h-4 text-red-500/70" />
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex flex-col pt-2 border-t border-border-subtle">
                                        <div className="flex flex-wrap justify-between items-end mb-2 gap-2">
                                            <div className="flex flex-col">
                                                <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest mb-1">Stock Status</span>
                                                <div className="flex items-baseline gap-1">
                                                    <span className="text-text-main font-black text-xs">{item.quantity}</span>
                                                    <span className="text-[8px] text-text-muted font-bold uppercase">{item.unit}</span>
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-end text-right">
                                                <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest mb-1">Inflow Stats</span>
                                                <span className="text-[9px] text-primary font-black">Rem: {item.quantity} / Total: {item.stockIn || item.quantity}</span>
                                            </div>
                                        </div>
                                        <div className="w-full h-1 bg-surface-lighter rounded-full overflow-hidden">
                                            <div
                                                className={`h-full transition-all duration-1000 ${(item.quantity / (item.stockIn || item.quantity)) < 0.2 ? 'bg-red-500' : 'bg-primary'
                                                    }`}
                                                style={{ width: `${Math.min(100, (item.quantity / (item.stockIn || item.quantity)) * 100)}%` }}
                                            />
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 sm:gap-4 mt-3">
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest mb-1 truncate">Threshold</span>
                                                <span className="text-text-main font-black text-[10px] uppercase truncate">Alert at {item.minStock} {item.unit}</span>
                                            </div>
                                            <div className="flex flex-col items-end text-right min-w-0">
                                                <span className="text-[7px] text-text-muted font-bold uppercase tracking-widest mb-1 truncate">Expiry Date</span>
                                                <span className="text-text-main font-black text-[10px] uppercase truncate">{item.expiryDate ? safeToDate(item.expiryDate)?.toLocaleDateString() : 'NO EXPIRY'}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5 pt-2">
                                        {status.map((s, idx) => (
                                            <div key={idx} className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[7px] font-black uppercase tracking-widest ${s.color}`}>
                                                {s.label}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Registration Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-dark/90 backdrop-blur-md" onClick={() => setIsModalOpen(false)}></div>
                    <div className="relative w-full max-w-xl bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in duration-300">
                        <div className="p-5 sm:p-8 border-b border-border-subtle flex items-center justify-between bg-surface-light/20">
                            <h2 className="text-xl sm:text-2xl font-black text-text-main uppercase tracking-tighter">
                                {editingItem ? 'Modify Asset' : 'Register New Asset'}
                            </h2>
                            <button onClick={() => !isSaving && setIsModalOpen(false)} className="size-10 rounded-full flex items-center justify-center text-text-muted hover:text-text-main hover:bg-surface-light transition-all cursor-pointer">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-5 sm:p-8 space-y-4 sm:space-y-6 max-h-[70vh] overflow-y-auto no-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                                <div className="md:col-span-2 space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Asset Name</label>
                                    <input
                                        required
                                        type="text"
                                        placeholder="e.g. Chicken breast, Garlic, Sugar..."
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all"
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Measurement Unit</label>
                                    <input
                                        required
                                        type="text"
                                        placeholder="kg, packets, pcs..."
                                        className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all"
                                        value={formData.unit}
                                        onChange={e => setFormData({ ...formData, unit: e.target.value })}
                                    />
                                </div>
                                {!(formData.branchIds.length > 1 && !formData.showOnAllBranches) && (
                                    <>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Initial Quantity</label>
                                            <input
                                                required
                                                type="number"
                                                disabled={!!editingItem}
                                                className={`w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all ${editingItem ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                value={formData.quantity}
                                                onChange={e => setFormData({ ...formData, quantity: Number(e.target.value) })}
                                                title={editingItem ? 'Use the ± Button on the item card to Adjust Stock' : ''}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Minimum Alert Level</label>
                                            <input
                                                required
                                                type="number"
                                                className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all"
                                                value={formData.minStock}
                                                onChange={e => setFormData({ ...formData, minStock: Number(e.target.value) })}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Cost Price (Per Unit)</label>
                                            <input
                                                required
                                                type="number"
                                                step="any"
                                                placeholder="e.g. 1500"
                                                className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all"
                                                value={formData.unitCost}
                                                onChange={e => setFormData({ ...formData, unitCost: Number(e.target.value) })}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Expiry Alert (Days Before)</label>
                                            <input
                                                required
                                                type="number"
                                                placeholder="e.g. 7"
                                                className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all"
                                                value={formData.alertDays}
                                                onChange={e => setFormData({ ...formData, alertDays: Number(e.target.value) })}
                                            />
                                        </div>
                                        <div className="md:col-span-2 space-y-2">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Expiry Protocol (Optional)</label>
                                            <input
                                                type="date"
                                                style={{ colorScheme: 'dark' }}
                                                className="w-full bg-surface-light border border-border-subtle rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-text-main focus:outline-none focus:border-primary transition-all cursor-pointer"
                                                value={formData.expiryDate}
                                                onChange={e => setFormData({ ...formData, expiryDate: e.target.value })}
                                            />
                                        </div>
                                    </>
                                )}

                                {/* Branch Selection Logic */}
                                <div className="md:col-span-2 space-y-4 pt-4 border-t border-border-subtle/50 mt-2">
                                    {isSuperAdmin && (
                                        <div className="flex items-center justify-between px-1">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                                                    <Globe className="w-4 h-4" />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Global Accessibility</span>
                                                    <span className="text-[8px] text-text-muted font-bold uppercase tracking-tight">Show this asset in all branches</span>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setFormData(p => {
                                                    const newVal = !p.showOnAllBranches;
                                                    return {
                                                        ...p,
                                                        showOnAllBranches: newVal,
                                                        // If turning off global, default to current branch or empty
                                                        branchIds: newVal ? ['all'] : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : [])
                                                    };
                                                })}
                                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${formData.showOnAllBranches ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                            >
                                                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${formData.showOnAllBranches ? 'translate-x-6' : 'translate-x-1'}`} />
                                            </button>
                                        </div>
                                    )}

                                    {(!formData.showOnAllBranches || !isSuperAdmin) && (
                                        <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1 flex items-center gap-2">
                                                <Store className="w-3 h-3 text-primary" />
                                                Select Active Branches
                                            </label>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                {(() => {
                                                    const uniqueBranches = Array.from(new Map(branches.map(b => [b.id, b])).values());
                                                    return (isSuperAdmin ? uniqueBranches : uniqueBranches.filter(b => branchAccess.includes(b.id)))
                                                        .filter(b => b.isActive)
                                                        .map((branch, idx) => {
                                                            const isSelected = formData.branchIds.includes(branch.id);
                                                            return (
                                                                <button
                                                                    key={`${branch.id}_${idx}`}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setFormData(prev => ({
                                                                            ...prev,
                                                                            branchIds: isSelected
                                                                                ? prev.branchIds.filter(id => id !== branch.id)
                                                                                : [...prev.branchIds, branch.id]
                                                                        }));
                                                                    }}
                                                                    className={`flex items-center justify-between p-3 rounded-xl border transition-all text-left ${isSelected
                                                                        ? 'bg-primary/10 border-primary text-text-main'
                                                                        : 'bg-surface-light/50 border-border-subtle text-text-muted hover:border-border-subtle hover:bg-surface-light'
                                                                        }`}
                                                                >
                                                                    <div className="flex flex-col">
                                                                        <span className="text-[10px] font-black uppercase tracking-tight">{branch.name}</span>
                                                                        <span className="text-[7px] font-bold uppercase opacity-50 tracking-widest">{branch.location || 'Retail Hub'}</span>
                                                                    </div>
                                                                    {isSelected ? (
                                                                        <CheckCircle2 className="w-4 h-4 text-primary" />
                                                                    ) : (
                                                                        <div className="size-4 rounded-full border border-border-subtle" />
                                                                    )}
                                                                </button>
                                                            );
                                                        });
                                                })()}
                                            </div>
                                            {formData.branchIds.length === 0 && (
                                                <p className="text-[8px] text-red-500 font-bold uppercase tracking-widest ml-1 animate-pulse">
                                                    ⚠️ At least one branch must be selected
                                                </p>
                                            )}

                                            {/* Branch-Specific Details (Expanded for complete data) */}
                                            {formData.branchIds.length > 1 && (
                                                <div className="mt-6 space-y-4">
                                                    <div className="flex items-center gap-2 mb-2 px-1">
                                                        <Store size={16} className="text-primary" />
                                                        <h4 className="text-[10px] font-black uppercase tracking-widest text-text-main">Branch Specific Operations</h4>
                                                    </div>

                                                    {Array.from(new Set(formData.branchIds)).filter(Boolean).map(bId => {
                                                        const b = branches.find(branch => branch.id === bId);
                                                        const override = formData.branchOverrides[bId] || {};

                                                        return (
                                                            <div key={bId} className="p-5 bg-surface-light border border-border-subtle rounded-3xl space-y-4 hover:border-primary/30 transition-colors">
                                                                <div className="flex items-center justify-between border-b border-border-subtle/50 pb-3">
                                                                    <span className="text-xs font-black uppercase tracking-tight text-primary">{b?.name}</span>
                                                                    <span className="text-[8px] font-bold text-text-muted uppercase tracking-widest">Branch Settings</span>
                                                                </div>

                                                                <div className="grid grid-cols-2 gap-4">
                                                                    <div className="space-y-1.5">
                                                                        <label className="text-[8px] font-black text-text-muted uppercase tracking-widest">Quantity</label>
                                                                        <input
                                                                            type="number"
                                                                            disabled={!!editingItem}
                                                                            title={editingItem ? "Use Adjust Stock (+/-) for Quantity updates" : ''}
                                                                            placeholder="Enter Quantity"
                                                                            value={override.quantity !== undefined ? override.quantity : ''}
                                                                            onChange={(e) => setFormData({
                                                                                ...formData,
                                                                                branchOverrides: {
                                                                                    ...formData.branchOverrides,
                                                                                    [bId]: { ...override, quantity: e.target.value === '' ? undefined : Number(e.target.value) }
                                                                                }
                                                                            })}
                                                                            className={`w-full bg-dark/40 border border-border-subtle rounded-xl py-2 px-3 text-xs outline-none focus:ring-1 focus:ring-primary/50 ${editingItem ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <label className="text-[8px] font-black text-text-muted uppercase tracking-widest">Cost/Unit</label>
                                                                        <input
                                                                            type="number"
                                                                            placeholder={formData.unitCost.toString()}
                                                                            value={override.unitCost !== undefined ? override.unitCost : ''}
                                                                            onChange={(e) => setFormData({
                                                                                ...formData,
                                                                                branchOverrides: {
                                                                                    ...formData.branchOverrides,
                                                                                    [bId]: { ...override, unitCost: e.target.value === '' ? undefined : Number(e.target.value) }
                                                                                }
                                                                            })}
                                                                            className="w-full bg-dark/40 border border-border-subtle rounded-xl py-2 px-3 text-xs outline-none focus:ring-1 focus:ring-primary/50"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <label className="text-[8px] font-black text-text-muted uppercase tracking-widest">Low Stock Alert</label>
                                                                        <input
                                                                            type="number"
                                                                            placeholder={formData.minStock.toString()}
                                                                            value={override.minStock !== undefined ? override.minStock : ''}
                                                                            onChange={(e) => setFormData({
                                                                                ...formData,
                                                                                branchOverrides: {
                                                                                    ...formData.branchOverrides,
                                                                                    [bId]: { ...override, minStock: e.target.value === '' ? undefined : Number(e.target.value) }
                                                                                }
                                                                            })}
                                                                            className="w-full bg-dark/40 border border-border-subtle rounded-xl py-2 px-3 text-xs outline-none focus:ring-1 focus:ring-primary/50"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <label className="text-[8px] font-black text-text-muted uppercase tracking-widest">Expiry Date</label>
                                                                        <input
                                                                            type="date"
                                                                            style={{ colorScheme: 'dark' }}
                                                                            value={override.expiryDate !== undefined ? override.expiryDate : ''}
                                                                            onChange={(e) => setFormData({
                                                                                ...formData,
                                                                                branchOverrides: {
                                                                                    ...formData.branchOverrides,
                                                                                    [bId]: { ...override, expiryDate: e.target.value === '' ? undefined : e.target.value }
                                                                                }
                                                                            })}
                                                                            className="w-full bg-dark/40 border border-border-subtle rounded-xl py-2 px-3 text-[10px] outline-none focus:ring-1 focus:ring-primary/50"
                                                                        />
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                    <p className="px-2 text-[8px] text-text-muted italic bg-primary/5 py-2 rounded-lg border border-primary/10">
                                                        💡 Tip: Any empty fields will automatically use the "Default Values" set at the top.
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                            </div>
                            <button
                                disabled={isSaving}
                                type="submit"
                                className={`w-full py-4 sm:py-5 bg-primary text-black rounded-full font-black uppercase tracking-widest hover:scale-[1.01] active:scale-[0.99] transition-all shadow-xl shadow-primary/20 cursor-pointer mt-2 sm:mt-4 flex items-center justify-center gap-3 ${isSaving ? 'opacity-70 cursor-wait' : ''}`}
                            >
                                {isSaving ? (
                                    <>
                                        <div className="size-4 border-2 border-black/20 border-t-black rounded-full animate-spin"></div>
                                        Processing...
                                    </>
                                ) : (
                                    editingItem ? 'Update' : 'Finalize'
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={confirmAction.isOpen}
                onClose={() => setConfirmAction({ isOpen: false, itemId: '' })}
                onConfirm={handleDelete}
                title="Delete Asset"
                message="Are you sure you want to permanently delete this inventory item? This action cannot be undone."
                confirmText="Delete Asset"
                variant="danger"
                isLoading={isDeleting}
            />

            {isHistoryOpen && (
                <InventoryHistoryModal 
                    isOpen={isHistoryOpen}
                    onClose={() => setIsHistoryOpen(false)}
                    activeBranchId={activeBranchId || 'all'}
                    initialSearch={historySearchTerm}
                />
            )}
            
            <StockAdjustModal 
                isOpen={!!stockAdjustItem}
                onClose={() => setStockAdjustItem(null)}
                item={stockAdjustItem}
                activeBranchId={activeBranchId || 'all'}
                onSuccess={fetchLocalInventory}
            />
        </div>
    );
}
