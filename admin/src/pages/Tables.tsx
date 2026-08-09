import { useState, useMemo, useEffect, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { db } from '../firebase';
import {
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    collection,
    serverTimestamp,
    setDoc,
    getDoc,
    query,
    where,
    limit,
    getDocs
} from 'firebase/firestore';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import type { Table, MockupConfig } from '../components/tables/types';
import TableCard from '../components/tables/TableCard';
import TableFormModal from '../components/tables/TableFormModal';
import UrlEditModal from '../components/tables/UrlEditModal';
import DomainConfig from '../components/tables/DomainConfig';
import QRDesignModal from '../components/tables/QRDesignModal';
import { LayoutGrid, QrCode, Image as ImageIcon, Copy, Paintbrush, Plus, Loader2, SearchX } from 'lucide-react';
import { useSearch } from '../context/SearchContext';
import { useAuth } from '../context/AuthContext';
import { useMenuStore } from '../store/useMenuStore';
import { useNotificationStore } from '../store/useNotificationStore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import axios from 'axios';

export default function Tables() {
    const { searchQuery } = useSearch();
    const { activeBranchId, businessId, isFirebaseLegacy } = useAuth();
    const {
        tables,
        branches,
        loading: storeLoading,
        sync: syncMenu,
        unsync: unsyncMenu
    } = useMenuStore();
    const addNotification = useNotificationStore((state) => state.addNotification);

    const loading = storeLoading;
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingTable, setEditingTable] = useState<Table | null>(null);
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

    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        tableId: string;
        title: string;
        message: string;
    }>({
        isOpen: false,
        tableId: '',
        title: '',
        message: ''
    });

    const [urlEditModal, setUrlEditModal] = useState<{
        isOpen: boolean;
        tableId: string;
        url: string;
    }>({
        isOpen: false,
        tableId: '',
        url: ''
    });

    const [mockupConfig, setMockupConfig] = useState<MockupConfig | null>(() => {
        const cached = localStorage.getItem('qr_mockup_cache');
        return cached ? JSON.parse(cached) : null;
    });
    const [baseDomain, setBaseDomain] = useState(() => {
        const cached = localStorage.getItem('qr_mockup_cache');
        if (cached) {
            const parsed = JSON.parse(cached);
            return parsed.baseDomain || '';
        }
        return '';
    });
    const [isDesignModalOpen, setIsDesignModalOpen] = useState(false);
    const [isDownloading, setIsDownloading] = useState<string | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);

    useEffect(() => {
        syncMenu('tables-page', activeBranchId, businessId, isFirebaseLegacy);
        return () => unsyncMenu('tables-page');
    }, [syncMenu, unsyncMenu, activeBranchId, businessId, isFirebaseLegacy]);

    useEffect(() => {
        const fetchConfig = async () => {
            const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore.getState();
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);

            if (isMongoLocalEnabled) {
                try {
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        const rows = await mongoService.find('qrmockups', {}).catch(() => []);
                        if (rows && rows.length > 0) {
                            const data = rows[0] as MockupConfig;
                            setMockupConfig(data);
                            localStorage.setItem('qr_mockup_cache', JSON.stringify(data));
                            if (data.baseDomain) setBaseDomain(data.baseDomain);
                            return;
                        }
                    } else {
                        const activeIp = mongoIp || '127.0.0.1';
                        const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                        const res = await axios.get(`http://${targetIp}:3001/api/qrmockups`).catch(() => null);
                        if (res && res.data && res.data.data && res.data.data.length > 0) {
                            const data = res.data.data[0] as MockupConfig;
                            setMockupConfig(data);
                            localStorage.setItem('qr_mockup_cache', JSON.stringify(data));
                            if (data.baseDomain) setBaseDomain(data.baseDomain);
                            return;
                        }
                    }
                } catch (err) {
                    console.error('Mongo fetchConfig failed:', err);
                }
            }

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT data FROM settings WHERE id = ?', ['qr_mockup']);
                    if (rows.length > 0) {
                        const data = JSON.parse(rows[0].data);
                        setMockupConfig(data);
                        localStorage.setItem('qr_mockup_cache', JSON.stringify(data));
                        if (data.baseDomain) setBaseDomain(data.baseDomain);
                        return;
                    }
                } catch (err) {
                    console.error('SQLite fetchConfig failed:', err);
                }
            }

            try {
                // Try from new collection first
                const q = businessId && !isFirebaseLegacy
                    ? query(collection(db, 'qrMockups'), where('businessId', '==', businessId), limit(1))
                    : query(collection(db, 'qrMockups'), limit(1));
                    
                const snap = await getDocs(q);
                if (!snap.empty) {
                    const data = { ...snap.docs[0].data(), _docId: snap.docs[0].id } as MockupConfig;
                    setMockupConfig(data as any);
                    localStorage.setItem('qr_mockup_cache', JSON.stringify(data));
                    if (data.baseDomain) setBaseDomain(data.baseDomain);
                    return;
                }

                // Fallback to legacy
                const docRef = doc(db, 'settings', 'qr_mockup');
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    setMockupConfig(data as any);
                    localStorage.setItem('qr_mockup_cache', JSON.stringify(data));
                    if (data.baseDomain) setBaseDomain(data.baseDomain);
                }
            } catch (err) {
                console.warn('Firestore fetchConfig skipped or failed:', err);
            }
        };
        fetchConfig();
    }, [businessId, isFirebaseLegacy]);

    const filteredTables = useMemo(() => {
        if (!searchQuery.trim()) return tables;
        const queryTerm = searchQuery.toLowerCase().trim();
        return tables.filter((table: Table) =>
            table.number.toLowerCase().includes(queryTerm) ||
            table.status.toLowerCase().includes(queryTerm) ||
            table.capacity.toString().includes(queryTerm)
        );
    }, [tables, searchQuery]);

    const getEncryptedUrl = useCallback((number: string, branchId?: string | null, branchName?: string | null) => {
        let branchStr = '';
        if (branchId && branchId !== 'all') {
            branchStr = `-branch-${branchId}`;
        }
        const token = btoa(`hs-table-${number}${branchStr}`);
        const cleanDomain = baseDomain.endsWith('/') ? baseDomain.slice(0, -1) : baseDomain;

        let url = `${cleanDomain}/menu?t=${token}`;
        if (branchId && branchId !== 'all') {
            url += `&bid=${branchId}`;
        }
        if (branchName) {
            url += `&branch=${encodeURIComponent(branchName)}`;
        }
        return url;
    }, [baseDomain]);

    const handleFormSubmit = async (data: { number: string; capacity: number; branchId: string; branchIds: string[]; showOnAllBranches: boolean }) => {
        const targetBranchId = data.showOnAllBranches ? null : (data.branchIds[0] || activeBranchId);
        const targetBranchName = targetBranchId ? branches.find(b => b.id === targetBranchId)?.name : null;
        const qrUrl = getEncryptedUrl(data.number, targetBranchId, targetBranchName);
        
        const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
        const { sync: refetchMenu } = useMenuStore.getState();

        if (isSqliteLocalEnabled) {
            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const tableId = editingTable?.id || `table_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const tableData = {
                    id: tableId,
                    number: data.number,
                    capacity: Number(data.capacity),
                    status: editingTable?.status || 'available',
                    isActive: editingTable ? editingTable.isActive : true,
                    qrUrl,
                    branchId: data.branchId,
                    branchIds: data.branchIds,
                    businessId: isFirebaseLegacy ? null : (editingTable?.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                    updatedAt: new Date().toISOString(),
                    createdAt: editingTable?.createdAt || new Date().toISOString()
                };

                let syncStatus = 'pending';
                if (isSqliteCloudSyncEnabled && isOnline) {
                    try {
                        const fbData = {
                            number: data.number,
                            capacity: Number(data.capacity),
                            qrUrl,
                            branchId: data.branchId,
                            branchIds: data.branchIds,
                            businessId: isFirebaseLegacy ? null : (editingTable?.businessId || businessId),
                            firebaseLegacy: isFirebaseLegacy,
                        };
                        if (editingTable) {
                            await updateDoc(doc(db, 'tables', editingTable.id), fbData);
                        } else {
                            await setDoc(doc(db, 'tables', tableId), {
                                ...fbData,
                                status: 'available',
                                isActive: true,
                                createdAt: serverTimestamp(),
                            });
                        }
                        syncStatus = 'synced';
                    } catch (fbErr) {
                        console.error('[Tables SQLite Sync] Firestore save failed, leaving pending:', fbErr);
                    }
                }

                await sqliteService.run(
                    'INSERT INTO tables (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [tableId, JSON.stringify(tableData), new Date().toISOString(), syncStatus]
                );

                // Trigger an immediate refetch to sync UI
                refetchMenu('tables-page', activeBranchId, businessId, isFirebaseLegacy, true);
                
                setIsModalOpen(false);
                addNotification({ 
                    title: editingTable ? 'Table Updated' : 'Table Created', 
                    message: `Table ${data.number} saved successfully to local SQLite database.`, 
                    type: 'success' 
                });
                return;
            } catch (err: any) {
                console.error("SQLite table save failed:", err);
                addNotification({ 
                    title: 'Local Save Failed', 
                    message: `Failed to save table locally: ${err.message}`, 
                    type: 'error' 
                });
                return;
            }
        }

        if (isMongoLocalEnabled) {
            try {
                const localData = {
                    number: data.number,
                    capacity: Number(data.capacity),
                    status: editingTable?.status || 'available',
                    isActive: editingTable ? editingTable.isActive : true,
                    qrUrl,
                    branchId: data.branchId,
                    branchIds: data.branchIds,
                    businessId: isFirebaseLegacy ? null : (editingTable?.businessId || businessId),
                    firebaseLegacy: isFirebaseLegacy,
                    id: editingTable?.id || `table_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                    updatedAt: new Date().toISOString(),
                    createdAt: editingTable?.createdAt || new Date().toISOString()
                };

                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    await mongoService.updateOne('tables', { id: localData.id }, localData, true);
                } else {
                    if (editingTable) {
                        await axios.put(`${localServerUrl}/api/tables/${editingTable.id}`, localData);
                    } else {
                        await axios.post(`${localServerUrl}/api/tables`, localData);
                    }
                }
                
                // Trigger an immediate refetch to sync UI
                refetchMenu('tables-page', activeBranchId, businessId, isFirebaseLegacy, true);
                
                setIsModalOpen(false);
                addNotification({ 
                    title: editingTable ? 'Table Updated' : 'Table Created', 
                    message: `Table ${data.number} saved successfully to local server.`, 
                    type: 'success' 
                });
                return;
            } catch (err: any) {
                console.error("Local server table save failed:", err);
                addNotification({ 
                    title: 'Local Save Failed', 
                    message: `Failed to save table locally: ${err.message || 'Server offline'}`, 
                    type: 'error' 
                });
                return;
            }
        }

        if (editingTable) {
            await updateDoc(doc(db, 'tables', editingTable.id), {
                number: data.number,
                capacity: Number(data.capacity),
                qrUrl,
                branchId: data.branchId,
                branchIds: data.branchIds,
                businessId: isFirebaseLegacy ? null : (editingTable?.businessId || businessId),
                firebaseLegacy: isFirebaseLegacy,
            });
        } else {
            await addDoc(collection(db, 'tables'), {
                number: data.number,
                capacity: Number(data.capacity),
                status: 'available',
                isActive: true,
                qrUrl,
                createdAt: serverTimestamp(),
                branchId: data.branchId,
                branchIds: data.branchIds,
                businessId: isFirebaseLegacy ? null : businessId,
                firebaseLegacy: isFirebaseLegacy,
            });
        }
    };

    const handleDelete = async () => {
        setIsProcessing(true);

        try {
            const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
            const { sync: refetchMenu } = useMenuStore.getState();

            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    if (confirmModal.title === "Delete Table") {
                        let syncStatus = 'pending';
                        if (isSqliteCloudSyncEnabled && isOnline) {
                            try {
                                await deleteDoc(doc(db, 'tables', confirmModal.tableId));
                                syncStatus = 'synced';
                            } catch (fbErr) {
                                console.error('[Tables SQLite Delete Sync] Firestore delete failed:', fbErr);
                            }
                        }

                        if (syncStatus === 'synced') {
                            await sqliteService.run('DELETE FROM tables WHERE id = ?', [confirmModal.tableId]);
                        } else {
                            await sqliteService.run('DELETE FROM tables WHERE id = ?', [confirmModal.tableId]);
                        }
                        addNotification({ title: 'Deleted', message: 'Table removed from local SQLite database.', type: 'info' });
                    } else {
                        // Activate / Deactivate
                        const table = tables.find((t: Table) => t.id === confirmModal.tableId);
                        if (table) {
                            const newStatus = !table.isActive;
                            const tableData = {
                                ...table,
                                isActive: newStatus,
                                businessId: isFirebaseLegacy ? null : (table.businessId || businessId),
                                firebaseLegacy: isFirebaseLegacy,
                                updatedAt: new Date().toISOString()
                            };

                            let syncStatus = 'pending';
                            if (isSqliteCloudSyncEnabled && isOnline) {
                                try {
                                    await updateDoc(doc(db, 'tables', table.id), {
                                        isActive: newStatus,
                                        businessId: isFirebaseLegacy ? null : (table.businessId || businessId),
                                        firebaseLegacy: isFirebaseLegacy,
                                    });
                                    syncStatus = 'synced';
                                } catch (fbErr) {
                                    console.error('[Tables SQLite Status Sync] Firestore status update failed:', fbErr);
                                }
                            }

                            await sqliteService.run(
                                'INSERT INTO tables (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                                [table.id, JSON.stringify(tableData), new Date().toISOString(), syncStatus]
                            );
                            addNotification({ title: 'Status Updated', message: `Table ${table.number} ${newStatus ? 'activated' : 'deactivated'} locally in SQLite.`, type: 'info' });
                        }
                    }

                    // Trigger refetch
                    refetchMenu('tables-page', activeBranchId, businessId, isFirebaseLegacy, true);
                    setConfirmModal({ ...confirmModal, isOpen: false });
                    return;
                } catch (err: any) {
                    console.error("SQLite table action failed:", err);
                    addNotification({ 
                        title: 'Local Action Failed', 
                        message: `Failed to execute table action locally: ${err.message}`, 
                        type: 'error' 
                    });
                    setConfirmModal({ ...confirmModal, isOpen: false });
                    return;
                }
            }

            if (isMongoLocalEnabled) {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        if (confirmModal.title === "Delete Table") {
                            await mongoService.deleteOne('tables', { id: confirmModal.tableId });
                            addNotification({ title: 'Deleted', message: 'Table removed from local server.', type: 'info' });
                        } else {
                            const table = tables.find((t: Table) => t.id === confirmModal.tableId);
                            if (table) {
                                const newStatus = !table.isActive;
                                await mongoService.updateOne('tables', { id: table.id }, {
                                    ...table,
                                    isActive: newStatus,
                                    businessId: isFirebaseLegacy ? null : (table.businessId || businessId),
                                    firebaseLegacy: isFirebaseLegacy,
                                    updatedAt: new Date().toISOString()
                                }, true);
                                addNotification({ title: 'Status Updated', message: `Table ${table.number} ${newStatus ? 'activated' : 'deactivated'} locally.`, type: 'info' });
                            }
                        }
                    } else {
                        if (confirmModal.title === "Delete Table") {
                            await axios.delete(`${localServerUrl}/api/tables/${confirmModal.tableId}`);
                            addNotification({ title: 'Deleted', message: 'Table removed from local server.', type: 'info' });
                        } else {
                            const table = tables.find((t: Table) => t.id === confirmModal.tableId);
                            if (table) {
                                const newStatus = !table.isActive;
                                await axios.put(`${localServerUrl}/api/tables/${table.id}`, {
                                    isActive: newStatus,
                                    businessId: isFirebaseLegacy ? null : (table.businessId || businessId),
                                    firebaseLegacy: isFirebaseLegacy,
                                    updatedAt: new Date().toISOString()
                                });
                                addNotification({ title: 'Status Updated', message: `Table ${table.number} ${newStatus ? 'activated' : 'deactivated'} locally.`, type: 'info' });
                            }
                        }
                    }
                    
                    // Trigger refetch
                    refetchMenu('tables-page', activeBranchId, businessId, isFirebaseLegacy, true);
                    setConfirmModal({ ...confirmModal, isOpen: false });
                    return;
                } catch (err: any) {
                    console.error("Local server table action failed:", err);
                    addNotification({ 
                        title: 'Local Action Failed', 
                        message: `Failed to execute table action locally: ${err.message || 'Server offline'}`, 
                        type: 'error' 
                    });
                    setConfirmModal({ ...confirmModal, isOpen: false });
                    return;
                }
            }

            if (confirmModal.title === "Delete Table") {
                await deleteDoc(doc(db, 'tables', confirmModal.tableId));
            } else {
                const table = tables.find((t: Table) => t.id === confirmModal.tableId);
                if (table) {
                    await updateDoc(doc(db, 'tables', table.id), {
                        isActive: !table.isActive,
                        businessId: isFirebaseLegacy ? null : (table.businessId || businessId),
                        firebaseLegacy: isFirebaseLegacy,
                    });
                }
            }
            setConfirmModal({ ...confirmModal, isOpen: false });
        } catch (err) {
            addNotification({ title: 'Action Failed', message: 'Failed to update or delete table.', type: 'error' });
        } finally {
            setIsProcessing(false);
        }
    };

    const handleDownloadRawQR = async (table: Table) => {
        setIsDownloading(table.id + '-raw');
        try {
            const qrSvg = document.getElementById(`qr-${table.id}`) as any;
            if (!qrSvg) throw new Error("QR SVG not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            canvas.width = 1000;
            canvas.height = 1000;
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(qrImg, 50, 50, 900, 900);

            const link = document.createElement('a');
            link.download = `Table-${table.number}-Pure-QR.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err) {
            addNotification({ title: 'Download Failed', message: 'Failed to generate raw QR code.', type: 'error' });
        } finally {
            setIsDownloading(null);
        }
    };

    const handleDownloadBrandedCard = async (table: Table) => {
        if (!mockupConfig) {
            addNotification({ title: 'Mockup Missing', message: 'Please setup QR Design Mockup first!', type: 'warning' });
            setIsDesignModalOpen(true);
            return;
        }

        setIsDownloading(table.id + '-branded');
        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const bgImg = new Image();
            bgImg.crossOrigin = "anonymous";
            bgImg.src = mockupConfig.imageUrl;

            await new Promise((resolve, reject) => {
                bgImg.onload = resolve;
                bgImg.onerror = reject;
            });

            const imgW = bgImg.naturalWidth;
            const imgH = bgImg.naturalHeight;
            canvas.width = imgW;
            canvas.height = imgH;
            ctx.drawImage(bgImg, 0, 0);

            const qrSvg = document.getElementById(`qr-${table.id}`) as any;
            if (!qrSvg) throw new Error("QR SVG not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            const qrW = (mockupConfig.qrSize / 100) * imgW;
            const centerX = (mockupConfig.qrX / 100) * imgW;
            const centerY = (mockupConfig.qrY / 100) * imgH;
            const destX = centerX - (qrW / 2);
            const destY = centerY - (qrW / 2);

            ctx.fillStyle = 'white';
            ctx.fillRect(destX, destY, qrW, qrW);

            const padding = qrW * 0.1;
            const qrSizeWithPadding = qrW - (padding * 2);
            ctx.drawImage(qrImg, destX + padding, destY + padding, qrSizeWithPadding, qrSizeWithPadding);

            const link = document.createElement('a');
            link.download = `Table-${table.number}-Branded.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err: any) {
        } finally {
            setIsDownloading(null);
        }
    };

    const handleDownloadCounterQR = async () => {
        setIsDownloading('counter-qr');
        try {
            const qrSvg = document.getElementById('counter-qr-hidden') as any;
            if (!qrSvg) throw new Error("Hidden QR component not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            canvas.width = 1000;
            canvas.height = 1000;
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(qrImg, 50, 50, 900, 900);

            const link = document.createElement('a');
            link.download = `HafizSons-Counter-QR.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err: any) {
        } finally {
            setIsDownloading(null);
        }
    };

    const handleDownloadCounterBranded = async () => {
        if (!mockupConfig) {
            addNotification({ title: 'Mockup Missing', message: 'Please setup QR Design Mockup first!', type: 'warning' });
            setIsDesignModalOpen(true);
            return;
        }

        setIsDownloading('counter-branded');
        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const bgImg = new Image();
            bgImg.crossOrigin = "anonymous";
            bgImg.src = mockupConfig.imageUrl;

            await new Promise((resolve, reject) => {
                bgImg.onload = resolve;
                bgImg.onerror = reject;
            });

            const imgW = bgImg.naturalWidth;
            const imgH = bgImg.naturalHeight;
            canvas.width = imgW;
            canvas.height = imgH;
            ctx.drawImage(bgImg, 0, 0);

            const qrSvg = document.getElementById(`counter-qr-hidden`) as any;
            if (!qrSvg) throw new Error("QR SVG not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            const qrW = (mockupConfig.qrSize / 100) * imgW;
            const centerX = (mockupConfig.qrX / 100) * imgW;
            const centerY = (mockupConfig.qrY / 100) * imgH;
            const destX = centerX - (qrW / 2);
            const destY = centerY - (qrW / 2);

            ctx.fillStyle = 'white';
            ctx.fillRect(destX, destY, qrW, qrW);

            const padding = qrW * 0.1;
            const qrSizeWithPadding = qrW - (padding * 2);
            ctx.drawImage(qrImg, destX + padding, destY + padding, qrSizeWithPadding, qrSizeWithPadding);

            const link = document.createElement('a');
            link.download = `HafizSons-Counter-Kiosk.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err: any) {
        } finally {
            setIsDownloading(null);
        }
    };

    const handleCopyCounterLink = () => {
        const url = baseDomain.endsWith('/') ? `${baseDomain}menu?kiosk=${btoa('hs-counter')}` : `${baseDomain}/menu?kiosk=${btoa('hs-counter')}`;
        navigator.clipboard.writeText(url);
        addNotification({ title: 'Link Copied', message: 'Counter Ordering Link copied to clipboard.', type: 'info' });
    };

    const handleDownloadMenuQR = async () => {
        setIsDownloading('general-menu');
        try {
            const qrSvg = document.getElementById('general-menu-qr-hidden') as any;
            if (!qrSvg) throw new Error("Hidden QR component not found");

            const svgData = new XMLSerializer().serializeToString(qrSvg);
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const qrImg = new Image();
            qrImg.src = 'data:image/svg+xml;base64,' + btoa(svgData);

            await new Promise((resolve) => {
                qrImg.onload = resolve;
            });

            canvas.width = 1000;
            canvas.height = 1000;
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(qrImg, 50, 50, 900, 900);

            const link = document.createElement('a');
            link.download = `HafizSons-General-Menu-QR.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (err) {
            addNotification({ title: 'Download Failed', message: 'Failed to generate Menu QR. Please try again.', type: 'error' });
        } finally {
            setIsDownloading(null);
        }
    };

    return (
        <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full pb-20 md:pb-0">
            <div className="hidden">
                <QRCodeSVG
                    id="general-menu-qr-hidden"
                    value={baseDomain.endsWith('/') ? `${baseDomain}menu` : `${baseDomain}/menu`}
                    size={1000}
                    level="H"
                />
                <QRCodeSVG
                    id="counter-qr-hidden"
                    value={baseDomain.endsWith('/') ? `${baseDomain}menu?kiosk=${btoa('hs-counter')}` : `${baseDomain}/menu?kiosk=${btoa('hs-counter')}`}
                    size={1000}
                    level="H"
                />
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-10 md:size-12 rounded-2xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                        <LayoutGrid className="text-black" size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tight uppercase">Table Management</h1>
                        <p className="text-text-muted text-[10px] md:text-sm font-bold uppercase tracking-widest opacity-60">Manage restaurant layout & QR orders</p>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
                    <DomainConfig
                        baseDomain={baseDomain}
                        setBaseDomain={setBaseDomain}
                        mockupConfig={mockupConfig}
                        businessId={businessId}
                        isFirebaseLegacy={isFirebaseLegacy}
                        setMockupConfig={setMockupConfig}
                    />

                    <button
                        onClick={handleDownloadMenuQR}
                        disabled={isDownloading === 'general-menu'}
                        className="flex items-center gap-2 bg-surface h-10 px-4 rounded-xl border border-border-subtle hover:border-primary/20 transition-all cursor-pointer group disabled:opacity-50"
                    >
                        {isDownloading === 'general-menu' ? (
                            <Loader2 className="text-primary animate-spin" size={18} />
                        ) : (
                            <QrCode className="text-primary" size={18} />
                        )}
                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Menu QR</span>
                    </button>

                    <div className="flex bg-surface rounded-xl border border-border-subtle overflow-hidden">
                        <button
                            onClick={handleDownloadCounterQR}
                            disabled={isDownloading === 'counter-qr'}
                            className="flex items-center gap-2 h-10 px-4 border-r border-border-subtle hover:bg-surface-lighter transition-all cursor-pointer disabled:opacity-50"
                            title="Download Raw QR"
                        >
                            {isDownloading === 'counter-qr' ? (
                                <Loader2 className="text-indigo-400 animate-spin" size={18} />
                            ) : (
                                <QrCode className="text-indigo-400" size={18} />
                            )}
                            <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Kiosk QR</span>
                        </button>
                        <button
                            onClick={handleDownloadCounterBranded}
                            disabled={isDownloading === 'counter-branded'}
                            className="flex items-center justify-center size-10 hover:bg-surface-lighter transition-all cursor-pointer border-r border-border-subtle text-indigo-400"
                            title="Download Branded Card"
                        >
                            {isDownloading === 'counter-branded' ? (
                                <Loader2 className="text-indigo-400 animate-spin" size={18} />
                            ) : (
                                <ImageIcon className="text-indigo-400" size={18} />
                            )}
                        </button>
                        <button
                            onClick={handleCopyCounterLink}
                            className="flex items-center justify-center size-10 hover:bg-surface-lighter transition-all cursor-pointer text-indigo-400"
                            title="Copy Link"
                        >
                            <Copy className="text-indigo-400" size={18} />
                        </button>
                    </div>

                    <button
                        onClick={() => setIsDesignModalOpen(true)}
                        className="flex items-center gap-2 bg-surface h-10 px-4 rounded-xl border border-border-subtle hover:border-primary/20 transition-all cursor-pointer group"
                    >
                        <Paintbrush className="text-primary" size={18} />
                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Mockup</span>
                    </button>

                    <button
                        onClick={() => {
                            setEditingTable(null);
                            setIsModalOpen(true);
                        }}
                        className="flex items-center justify-center gap-2 bg-primary h-10 px-6 rounded-xl hover:scale-105 transition-all text-black cursor-pointer shadow-lg shadow-primary/10"
                    >
                        <Plus className="text-black" size={18} strokeWidth={3} />
                        <span className="text-[10px] font-black uppercase tracking-widest">
                            Add Table
                        </span>
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-pulse">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                        <div key={i} className="h-64 bg-surface border border-border-subtle rounded-3xl"></div>
                    ))}
                </div>
            ) : tables.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 md:py-32 bg-surface rounded-[2.5rem] border border-border-subtle space-y-6 shadow-2xl relative overflow-hidden animate-in fade-in zoom-in duration-500 px-6">
                    <div className="size-20 md:size-24 rounded-[2rem] bg-surface-light flex items-center justify-center text-text-muted rotate-3 group-hover:rotate-0 transition-transform">
                        <LayoutGrid className="size-10 md:size-12" strokeWidth={1} />
                    </div>
                    <div className="text-center space-y-2">
                        <h3 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tight">No Tables Configured</h3>
                        <p className="text-text-muted text-xs md:text-sm max-w-sm mx-auto font-medium">Add your restaurant tables to generate unique QR codes for digital ordering and management.</p>
                    </div>
                    <button
                        onClick={() => {
                            setEditingTable(null);
                            setIsModalOpen(true);
                        }}
                        className="flex items-center gap-3 bg-primary/10 hover:bg-primary/20 text-primary px-8 py-4 rounded-2xl font-black text-[10px] md:text-xs uppercase tracking-[0.2em] transition-all hover:scale-105 active:scale-95 border border-primary/20 cursor-pointer w-full sm:w-auto justify-center"
                    >
                        <Plus size={16} strokeWidth={3} />
                        Add First Table
                    </button>
                </div>
            ) : filteredTables.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 md:py-32 bg-surface rounded-[2.5rem] border border-border-subtle space-y-6 shadow-2xl relative overflow-hidden animate-in fade-in zoom-in duration-500 px-6">
                    <div className="size-20 md:size-24 rounded-[2rem] bg-surface-light flex items-center justify-center text-text-muted rotate-3">
                        <SearchX className="size-10 md:size-12" strokeWidth={1} />
                    </div>
                    <div className="text-center space-y-2">
                        <h3 className="text-xl md:text-2xl font-black text-text-main uppercase tracking-tight">No Matching Tables</h3>
                        <p className="text-text-muted text-xs md:text-sm max-w-sm mx-auto font-medium">
                            We couldn't find any tables matching "{searchQuery}". Try a different search term.
                        </p>
                    </div>
                    <button
                        onClick={() => {
                            setEditingTable(null);
                            setIsModalOpen(true);
                        }}
                        className="flex items-center gap-3 bg-primary/10 hover:bg-primary/20 text-primary px-8 py-4 rounded-2xl font-black text-[10px] md:text-xs uppercase tracking-[0.2em] transition-all hover:scale-105 active:scale-95 border border-primary/20 cursor-pointer w-full sm:w-auto justify-center"
                    >
                        <Plus size={16} strokeWidth={3} />
                        Add New Table
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {filteredTables.map((table: Table) => {
                        // Dynamically compute the QR URL based on the current branch context
                        // This ensures that even global tables generate branch-specific QR codes when viewed in a branch context
                        const contextualBranchId = (activeBranchId && activeBranchId !== 'all')
                            ? activeBranchId
                            : (table.branchIds?.[0] || (table.branchId !== 'all' ? table.branchId : null));

                        const branch = branches.find(b => b.id === contextualBranchId);
                        const contextualBranchName = branch?.name || null;

                        const displayTable = {
                            ...table,
                            qrUrl: getEncryptedUrl(table.number, contextualBranchId, contextualBranchName)
                        };

                        return (
                            <TableCard
                                key={table.id}
                                table={displayTable}
                                isDownloading={isDownloading}
                                onEdit={(t) => { setEditingTable(t); setIsModalOpen(true); }}
                                onToggleActive={(t) => setConfirmModal({
                                    isOpen: true,
                                    tableId: t.id,
                                    title: t.isActive ? "Deactivate?" : "Activate?",
                                    message: t.isActive ? "Disable scanning?" : "Enable scanning?"
                                })}
                                onDelete={(t) => setConfirmModal({
                                    isOpen: true,
                                    tableId: t.id,
                                    title: "Delete Table",
                                    message: `Delete Table ${t.number} and all its data?`
                                })}
                                onEditUrl={(t) => setUrlEditModal({
                                    isOpen: true,
                                    tableId: t.id,
                                    url: t.qrUrl
                                })}
                                onDownloadRaw={handleDownloadRawQR}
                                onDownloadBranded={handleDownloadBrandedCard}
                            />
                        );
                    })}
                </div>
            )}

            <TableFormModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleFormSubmit}
                editingTable={editingTable}
            />

            <UrlEditModal
                isOpen={urlEditModal.isOpen}
                tableId={urlEditModal.tableId}
                url={urlEditModal.url}
                onClose={() => setUrlEditModal({ ...urlEditModal, isOpen: false })}
            />

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                onConfirm={handleDelete}
                title={confirmModal.title}
                message={confirmModal.message}
                isLoading={isProcessing}
                confirmText={confirmModal.title === "Delete Table" ? "Delete" : (confirmModal.title === "Deactivate?" ? "Deactivate" : "Activate")}
                variant={confirmModal.title === "Delete Table" ? "danger" : (confirmModal.title === "Deactivate?" ? "danger" : "primary")}
            />

            {isDesignModalOpen && (
                <QRDesignModal
                    onClose={() => setIsDesignModalOpen(false)}
                    config={mockupConfig}
                    onSave={async (newConfig: MockupConfig) => {
                        const existingId = mockupConfig?._docId || 'default_mockup';
                        const fullConfig = { ...mockupConfig, ...newConfig, baseDomain };
                        
                        const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore.getState();
                        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);

                        if (isSqliteLocalEnabled) {
                            try {
                                const { sqliteService } = await import('../services/sqliteService');
                                await sqliteService.initialize();
                                await sqliteService.run(
                                    'INSERT INTO settings (id, data, updatedAt) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt',
                                    ['qr_mockup', JSON.stringify(fullConfig), new Date().toISOString()]
                                );
                            } catch (err) {
                                console.error('SQLite mockup save failed:', err);
                            }
                        }

                        if (isMongoLocalEnabled) {
                            try {
                                if (isTauri) {
                                    const { mongoService } = await import('../services/mongoService');
                                    await mongoService.updateOne('qrmockups', { id: existingId }, {
                                        id: existingId,
                                        ...fullConfig,
                                        businessId: isFirebaseLegacy ? null : businessId
                                    }, true);
                                } else {
                                    const activeIp = mongoIp || '127.0.0.1';
                                    const targetIp = (activeIp === 'localhost' || activeIp === '127.0.0.1') ? '127.0.0.1' : activeIp;
                                    await axios.post(`http://${targetIp}:3001/api/qrmockups`, {
                                        id: existingId,
                                        ...fullConfig,
                                        businessId: isFirebaseLegacy ? null : businessId
                                    });
                                }
                            } catch (err) {
                                console.error('Mongo mockup save failed:', err);
                            }
                        }

                        if (!isMongoLocalEnabled && !isSqliteLocalEnabled) {
                            if (mockupConfig?._docId) {
                                await setDoc(doc(db, 'qrMockups', mockupConfig._docId), fullConfig, { merge: true });
                            } else {
                                const newDoc = await addDoc(collection(db, 'qrMockups'), {
                                    ...fullConfig,
                                    businessId: isFirebaseLegacy ? null : businessId,
                                });
                                (fullConfig as any)._docId = newDoc.id;
                            }
                        }

                        localStorage.setItem('qr_mockup_cache', JSON.stringify(fullConfig));
                        setMockupConfig({ ...fullConfig, _docId: existingId });
                    }}
                />
            )}
        </div>
    );
}
