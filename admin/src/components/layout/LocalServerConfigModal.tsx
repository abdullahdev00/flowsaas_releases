import { useState, useEffect, useRef } from 'react';
import { Database, X, Zap, Cloud, Monitor, Wifi, RefreshCcw, CloudDownload, DatabaseBackup, Check, Package, ShoppingCart, Tag, Layers, UtensilsCrossed, Table2, Users, CalendarCheck, Wallet, ArrowLeftRight, Clock, Receipt, FileText, BarChart3, QrCode, ScanLine, Printer, Building2, Ticket, ChefHat, Sliders, Settings, Lock, Share2, Trash2, Navigation } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { Html5Qrcode } from 'html5-qrcode';
import { collection, getDocs, query, where, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useNotificationStore } from '../../store/useNotificationStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { useConfig } from '../../context/ConfigContext';
import { useAuth } from '../../context/AuthContext';
import LocalServerSyncModal from './LocalServerSyncModal';
import ConfirmationModal from '../ui/ConfirmationModal';
import { backupDatabaseToCloud, listCloudBackups, restoreFromCloudBackup, type BackupRecord } from '../../services/cloudBackupService';
import { VideoIconButton } from '../common/VideoIconButton';


// Global utility: Kill ALL active camera tracks in the browser
function killAllCameraTracks() {
    try {
        document.querySelectorAll('video').forEach(v => {
            if (v.srcObject instanceof MediaStream) {
                v.srcObject.getTracks().forEach(t => t.stop());
                v.srcObject = null;
            }
        });
    } catch (_) {}
}

interface LocalServerConfigModalProps {
    isOpen: boolean;
    onClose: () => void;
    isLocalServerOnline: boolean;
    isMongoOnline: boolean;
    isLocalServerEnabled: boolean;
    setLocalServerEnabled: (val: boolean) => void;
    isLocalFirst: boolean;
    handleModeToggle: (val: boolean) => void;
    isElectron: boolean;
    tempIp: string;
    setTempIp: (val: string) => void;
    setLocalServerIp: (val: string) => void;
    autoSync: boolean;
    setAutoSync: (val: boolean) => void;
    isMongoLocalEnabled: boolean;
    setMongoLocalEnabled: (val: boolean) => void;
    mongoIp: string;
    setMongoIp: (val: string) => void;
    setMongoOnline: (val: boolean) => void;
    setServerOnline: (val: boolean) => void;
    localServerIp: string;
    storeDetectedIps: Array<{ name: string, address: string }>;
    setBroadcastedIp: (val: string) => void;
    setLastBroadcastTime: (val: string) => void;
    activeBranchId: string;
}

export default function LocalServerConfigModal({
    isOpen,
    onClose,
    isLocalServerOnline,
    isMongoOnline,
    isLocalServerEnabled,
    setLocalServerEnabled,
    isLocalFirst,
    handleModeToggle,
    isElectron,
    tempIp,
    setTempIp,
    setLocalServerIp,
    isMongoLocalEnabled,
    setMongoLocalEnabled,
    mongoIp,
    setMongoIp,
    setMongoOnline,
    setLastBroadcastTime,
    activeBranchId
}: LocalServerConfigModalProps) {
    const { businessId, isFirebaseLegacy, user } = useAuth();
    const { 
        isMongoOnline: storeMongoOnline, 
        detectedIps: storeDetectedIps,
        setBroadcastedIp,
        isPrintBridgeEnabled,
        printBridgeIp,
        isPrintBridgeOnline,
        setPrintBridgeEnabled,
        setPrintBridgeIp,
        setPrintBridgeOnline,
        isSqliteLocalEnabled,
        setSqliteLocalEnabled,
        isSqliteCloudSyncEnabled,
        setSqliteCloudSyncEnabled,
        connectionMode,
        setConnectionMode,
        databaseType,
        setDatabaseType
    } = useLocalServerStore();
    const { features } = useConfig();
    const [showSyncViewer, setShowSyncViewer] = useState(false);
    const [isSyncingIp, setIsSyncingIp] = useState(false);
    const [isPerformingFullSync, setIsPerformingFullSync] = useState(false);
    const [syncProgress, setSyncProgress] = useState({ current: 0, total: 0, stage: '' });
    const [tempMongoIp, setTempMongoIp] = useState(mongoIp);
    const [hostIps, setHostIps] = useState<Array<{ name: string, address: string }>>([]);
    const [selectedQrIp, setSelectedQrIp] = useState<string>('');
    const [isValidatingMongo, setIsValidatingMongo] = useState(false);
    const [tempPrintBridgeIp, setTempPrintBridgeIp] = useState(printBridgeIp);
    const [isValidatingPrintBridge, setIsValidatingPrintBridge] = useState(false);
    const [showSyncSelector, setShowSyncSelector] = useState(false);
    const [showQrConnector, setShowQrConnector] = useState(false);
    const [qrMode, setQrMode] = useState<'show' | 'scan'>('show');
    const [isStartingMongo, setIsStartingMongo] = useState(false);

    const [customTunnelUrl, setCustomTunnelUrl] = useState(() => localStorage.getItem('techdine_custom_tunnel_url') || '');
    const [activeTunnelUrl, setActiveTunnelUrl] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen && activeBranchId && activeBranchId !== 'all') {
            const fetchActiveTunnel = async () => {
                const targetIp = tempMongoIp || mongoIp || tempIp || 'localhost';
                try {
                    const res = await fetch(`http://${targetIp}:3001/status?branchId=${activeBranchId}&databaseType=${databaseType}`, { signal: AbortSignal.timeout(1500) });
                    if (res.ok) {
                        const data = await res.json();
                        if (data.tunnelUrl) {
                            setActiveTunnelUrl(data.tunnelUrl);
                            return;
                        }
                    }
                } catch (_) {
                    // Ignore and fallback to Firestore
                }

                try {
                    const docSnap = await getDoc(doc(db, 'branches', activeBranchId));
                    if (docSnap.exists()) {
                        const data = docSnap.data();
                        if (data.tunnelUrl) {
                            setActiveTunnelUrl(data.tunnelUrl);
                        }
                    }
                } catch (e) {
                    console.error('Failed to fetch active tunnel url:', e);
                }
            };
            fetchActiveTunnel();
        }
    }, [isOpen, activeBranchId, tempMongoIp, mongoIp, tempIp]);

    const [restoreFile, setRestoreFile] = useState<File | null>(null);
    const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
    const [isRestoring, setIsRestoring] = useState(false);
    const restoreFileInputRef = useRef<HTMLInputElement | null>(null);

    const [localServerRestoreFile, setLocalServerRestoreFile] = useState<File | null>(null);
    const [showLocalServerRestoreConfirm, setShowLocalServerRestoreConfirm] = useState(false);
    const [isLocalServerRestoring, setIsLocalServerRestoring] = useState(false);
    const localServerRestoreFileInputRef = useRef<HTMLInputElement | null>(null);

    const [showSqliteBackupOptions, setShowSqliteBackupOptions] = useState(false);
    const [backupLoadingState, setBackupLoadingState] = useState<'download' | 'share' | null>(null);

    const [cloudBackups, setCloudBackups] = useState<BackupRecord[]>([]);
    const [isLoadingCloudBackups, setIsLoadingCloudBackups] = useState(false);
    const [isPerformingCloudBackup, setIsPerformingCloudBackup] = useState(false);
    const [confirmRestoreRecord, setConfirmRestoreRecord] = useState<BackupRecord | null>(null);
    const [showClearDbConfirm, setShowClearDbConfirm] = useState(false);
    const [isClearingDb, setIsClearingDb] = useState(false);

    const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    const fetchCloudBackups = async () => {
        if (!businessId) return;
        setIsLoadingCloudBackups(true);
        try {
            const list = await listCloudBackups(businessId);
            setCloudBackups(list);
        } catch (err: any) {
            console.error("Failed to load cloud backups:", err);
        } finally {
            setIsLoadingCloudBackups(false);
        }
    };

    useEffect(() => {
        if (isOpen && businessId && features?.cloudBackupStorage) {
            fetchCloudBackups();
        }
    }, [isOpen, businessId, features?.cloudBackupStorage]);

    useEffect(() => {
        if (isOpen && features && !features.cloudBackup) {
            if (isSqliteCloudSyncEnabled) {
                setSqliteCloudSyncEnabled(false);
            }
        }
    }, [isOpen, features?.cloudBackup, isSqliteCloudSyncEnabled]);

    const handleCloudBackup = async () => {
        if (!businessId) return;
        setIsPerformingCloudBackup(true);
        try {
            const isLocalServerMode = isMongoLocalEnabled;
            const targetIp = tempMongoIp || mongoIp || 'localhost';

            await backupDatabaseToCloud(businessId, user?.email || 'system', {
                isLocalServer: isLocalServerMode,
                localServerIp: targetIp
            });
            addNotification({
                title: 'Cloud Backup Success ✅',
                message: isLocalServerMode
                    ? 'Local Server database backup successfully archived to Flowsaas Cloud.'
                    : 'SQLite database backup successfully archived to Flowsaas Cloud.',
                type: 'success'
            });
            await fetchCloudBackups();
        } catch (err: any) {
            console.error("Cloud Backup Error:", err);
            addNotification({
                title: 'Cloud Backup Failed ❌',
                message: err.message || 'Could not complete cloud backup.',
                type: 'error'
            });
        } finally {
            setIsPerformingCloudBackup(false);
        }
    };

    const handleConfirmCloudRestore = async () => {
        if (!confirmRestoreRecord) return;
        setIsRestoring(true);
        try {
            const isLocalServerMode = isMongoLocalEnabled;
            const targetIp = tempMongoIp || mongoIp || 'localhost';

            await restoreFromCloudBackup(confirmRestoreRecord, {
                isLocalServer: isLocalServerMode,
                localServerIp: targetIp
            });
            addNotification({
                title: 'Cloud Restore Success 🎉',
                message: isLocalServerMode
                    ? 'Local Server database has been restored from cloud backup. Reloading application...'
                    : 'SQLite database has been restored from cloud backup. Reloading application...',
                type: 'success'
            });
            setTimeout(() => {
                window.location.reload();
            }, 2000);
        } catch (err: any) {
            setIsRestoring(false);
            setConfirmRestoreRecord(null);
            addNotification({
                title: 'Cloud Restore Failed ❌',
                message: err.message || 'Could not restore database from cloud backup.',
                type: 'error'
            });
        }
    };

    const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            setRestoreFile(e.target.files[0]);
            setShowRestoreConfirm(true);
        }
    };

    const handleConfirmRestore = async () => {
        if (!restoreFile) return;
        setIsRestoring(true);
        try {
            const { sqliteService } = await import('../../services/sqliteService');
            await sqliteService.restoreDatabase(restoreFile);
            addNotification({
                title: 'Database Restored successfully! 🎉',
                message: 'Your SQLite database has been restored. Reloading the application...',
                type: 'success'
            });
            setTimeout(() => {
                window.location.reload();
            }, 2000);
        } catch (err: any) {
            setIsRestoring(false);
            setRestoreFile(null);
            if (restoreFileInputRef.current) {
                restoreFileInputRef.current.value = '';
            }
            addNotification({
                title: 'Restore Failed ❌',
                message: err.message || 'Could not restore database file.',
                type: 'error'
            });
        }
    };

    const handleLocalServerRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            setLocalServerRestoreFile(e.target.files[0]);
            setShowLocalServerRestoreConfirm(true);
        }
    };

    const handleLocalServerConfirmRestore = async () => {
        if (!localServerRestoreFile) return;
        setIsLocalServerRestoring(true);
        const targetIp = tempMongoIp || mongoIp || 'localhost';
        try {
            const res = await fetch(`http://${targetIp}:3001/api/system/db/restore`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/octet-stream' },
                body: localServerRestoreFile
            });
            if (res.ok) {
                addNotification({
                    title: 'Local Server Restored! 🎉',
                    message: 'SQLite database restored successfully on the local server.',
                    type: 'success'
                });
                setShowLocalServerRestoreConfirm(false);
                setLocalServerRestoreFile(null);
            } else {
                const data = await res.json();
                throw new Error(data.error || 'Server rejected the database restore.');
            }
        } catch (err: any) {
            addNotification({
                title: 'Restore Failed ❌',
                message: err.message || 'Could not restore local server database.',
                type: 'error'
            });
        } finally {
            setIsLocalServerRestoring(false);
            if (localServerRestoreFileInputRef.current) {
                localServerRestoreFileInputRef.current.value = '';
            }
        }
    };

    const handleStartMongoService = async () => {
        if (isStartingMongo) return;
        setIsStartingMongo(true);
        const targetIp = tempMongoIp || 'localhost';
        try {
            const res = await fetch(`http://${targetIp}:3001/api/system/start-mongo`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            const data = await res.json();
            if (data.success) {
                addNotification({
                    title: 'MongoDB Service Started ✅',
                    message: data.message || 'MongoDB service has been started successfully.',
                    type: 'success'
                });
                setMongoOnline(true);
            } else {
                throw new Error(data.error || 'Failed to start service');
            }
        } catch (err: any) {
            console.error("Start Mongo Service Error:", err);
            addNotification({
                title: 'Start Service Failed ❌',
                message: err.message || 'Could not connect to local server or permissions issue.',
                type: 'error'
            });
        } finally {
            setIsStartingMongo(false);
        }
    };

    // Fetch actual host IP from local server
    useEffect(() => {
        if (isOpen) {
            fetch(`http://localhost:3001/api/system/info`)
                .then(res => res.json())
                .then(data => {
                    if (data.success && data.ips) {
                        setHostIps(data.ips);
                        const saved = localStorage.getItem('last_selected_qr_ip');
                        const defaultIp = data.ips.find((i: any) => i.address === saved)?.address || data.ips[0]?.address || 'localhost';
                        setSelectedQrIp(defaultIp);
                    }
                })
                .catch(err => console.warn("Could not fetch host IP from local server:", err));
        }
    }, [isOpen]);

    // 🔥 CAMERA KILL-SWITCH: Kill camera whenever modal closes
    useEffect(() => {
        if (!isOpen) {
            killAllCameraTracks();
            setShowQrConnector(false);
        }
    }, [isOpen]);

    // 🔥 CAMERA KILL-SWITCH: Kill camera when QR connector hides or switches to 'show' mode
    useEffect(() => {
        if (!showQrConnector || qrMode !== 'scan') {
            killAllCameraTracks();
        }
    }, [showQrConnector, qrMode]);

    const [selectedSyncItems, setSelectedSyncItems] = useState<Record<string, boolean>>({
        inventory: true, history: true, products: true, categories: true,
        deals: true, tables: true, orders: true, counter: true,
        suppliers: true, supplier_transactions: true, ledger_settlements: true, expenses: true,
        admins: true, attendance: true, finance_accounts: true,
        finance_transactions: true, shifts: true, receipt_settings: true,
        branches: true, coupons: true, kitchen_sections: true,
        client_configs: true, restaurant_settings: true, security_configs: true,
        customers: true, analytics_vault: true
    });
    const { addNotification } = useNotificationStore();

    const SYNC_ITEMS = [
        { key: 'inventory', label: 'Inventory', icon: Package },
        { key: 'history', label: 'Inventory History', icon: Clock },
        { key: 'products', label: 'Products / Menu', icon: UtensilsCrossed },
        { key: 'categories', label: 'Categories', icon: Tag },
        { key: 'deals', label: 'Deals', icon: Layers },
        { key: 'tables', label: 'Tables', icon: Table2 },
        { key: 'orders', label: 'Orders (Last 500)', icon: ShoppingCart },
        { key: 'counter', label: 'Order Counter', icon: BarChart3 },
        { key: 'suppliers', label: 'Suppliers', icon: Users },
        { key: 'customers', label: 'Customers', icon: Users },
        { key: 'supplier_transactions', label: 'Supplier Ledger', icon: ArrowLeftRight },
        { key: 'ledger_settlements', label: 'Ledger Settlements', icon: ArrowLeftRight },
        { key: 'expenses', label: 'Expenses', icon: FileText },
        { key: 'admins', label: 'Staff / Admins', icon: Users },
        { key: 'attendance', label: 'Staff Attendance', icon: CalendarCheck },
        { key: 'finance_accounts', label: 'Finance Accounts', icon: Wallet },
        { key: 'finance_transactions', label: 'Finance Transactions', icon: ArrowLeftRight },
        { key: 'shifts', label: 'Shifts', icon: Clock },
        { key: 'receipt_settings', label: 'Receipt Settings', icon: Receipt },
        { key: 'branches', label: 'Branches', icon: Building2 },
        { key: 'coupons', label: 'Coupons / Promos', icon: Ticket },
        { key: 'kitchen_sections', label: 'Kitchen Sections', icon: ChefHat },
        { key: 'client_configs', label: 'Client Configs', icon: Sliders },
        { key: 'restaurant_settings', label: 'Restaurant Settings', icon: Settings },
        { key: 'security_configs', label: 'Security Configs', icon: Lock },
        { key: 'analytics_vault', label: 'Shift Reports', icon: FileText }
    ];

    const handleFullSync = async () => {
        if (isPerformingFullSync) return;

        if (!isSqliteLocalEnabled) {
            const activeIp = isMongoLocalEnabled ? mongoIp : useLocalServerStore.getState().localServerIp;
            if (!activeIp) {
                addNotification({ title: 'Error', message: 'Set an IP first!', type: 'error' });
                return;
            }
        }

        const activeIp = isSqliteLocalEnabled ? '' : (isMongoLocalEnabled ? mongoIp : useLocalServerStore.getState().localServerIp);
        const LOCAL_API = isSqliteLocalEnabled ? '' : `http://${activeIp}:3001/api`;
        setIsPerformingFullSync(true);

        try {
            const selectedKeys = Object.entries(selectedSyncItems).filter(([, v]) => v).map(([k]) => k);
            const totalSteps = selectedKeys.length;
            let stepIdx = 0;

            const { Timestamp } = await import('firebase/firestore');
            const processData = (obj: any) => {
                const newObj: any = { ...obj };
                for (const key in newObj) {
                    if (newObj[key] instanceof Timestamp) {
                        newObj[key] = newObj[key].toDate().toISOString();
                    } else if (newObj[key] && typeof newObj[key] === 'object' && newObj[key].seconds && typeof newObj[key].seconds === 'number') {
                        newObj[key] = new Date(newObj[key].seconds * 1000).toISOString();
                    }
                }
                return newObj;
            };

            const upsertToSqlite = async (table: string, items: any[]) => {
                if (!items || items.length === 0) return;
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();
                const now = new Date().toISOString();
                await sqliteService.transaction(async (dbInstance) => {
                    for (const item of items) {
                        const id = item.id;
                        const dataStr = JSON.stringify(item);
                        await dbInstance.run(
                            `INSERT INTO ${table} (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus`,
                            [id, dataStr, now, 'synced']
                        );
                    }
                });
            };

            // Fetch branches first to get myBranchIds for tenant branch-scoped filtering
            let myBranchIds: string[] = [];
            if (businessId && !isFirebaseLegacy) {
                const myBranchesSnap = await getDocs(query(collection(db, 'branches'), where('businessId', '==', businessId)));
                myBranchIds = myBranchesSnap.docs.map(d => d.id);
            }

            let items: any[] = [], products: any[] = [], suppliers: any[] = [], expenses: any[] = [], admins: any[] = [];

            if (selectedSyncItems.inventory) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Fetching Inventory...' });
                let q = query(collection(db, 'inventory'));
                if (businessId && !isFirebaseLegacy) {
                    q = query(q, where('businessId', '==', businessId));
                } else if (activeBranchId !== 'all') {
                    q = query(q, where('branchId', 'in', [activeBranchId, 'global', 'all', '']));
                }
                const snap = await getDocs(q);
                items = snap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy && activeBranchId !== 'all') {
                    items = items.filter(item => [activeBranchId, 'global', 'all', ''].includes(item.branchId));
                }
                if (items.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('inventories', items);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/inventory`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) });
                        if (!res.ok) throw new Error(`Inventory sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.history) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing History...' });
                let branchFilterList = [activeBranchId, 'global', 'all', ''];
                if (businessId && !isFirebaseLegacy) {
                    branchFilterList = activeBranchId === 'all'
                        ? [...myBranchIds, 'global', 'all', '']
                        : [activeBranchId, 'global', 'all', ''].filter(b => b === '' || b === 'global' || b === 'all' || myBranchIds.includes(b));
                }
                const hq = (activeBranchId === 'all' && (isFirebaseLegacy || !businessId))
                    ? query(collection(db, 'inventory_history'), orderBy('timestamp', 'desc'), limit(200))
                    : query(collection(db, 'inventory_history'), where('branchId', 'in', branchFilterList.slice(0, 10)), orderBy('timestamp', 'desc'), limit(200));
                const hSnap = await getDocs(hq);
                const logs = hSnap.docs.map(doc => { const data = doc.data(); return { id: doc.id, ...data, timestamp: data.timestamp instanceof Timestamp ? data.timestamp.toDate().toISOString() : data.timestamp }; });
                if (logs.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('inventoryhistories', logs);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/history`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ logs }) });
                        if (!res.ok) throw new Error(`History sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.products) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Pushing Products...' });
                let pq = query(collection(db, 'products'));
                if (businessId && !isFirebaseLegacy) {
                    pq = query(pq, where('businessId', '==', businessId));
                }
                const pSnap = await getDocs(pq);
                products = pSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (products.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('products', products);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/products`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ products }) });
                        if (!res.ok) throw new Error(`Product sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.categories) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Categories...' });
                let cq = query(collection(db, 'categories'));
                if (businessId && !isFirebaseLegacy) {
                    cq = query(cq, where('businessId', '==', businessId));
                } else {
                    cq = query(cq, orderBy('order', 'asc'));
                }
                const cSnap = await getDocs(cq);
                let categories = cSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy) {
                    categories.sort((a, b) => (a.order || 0) - (b.order || 0));
                }
                if (categories.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('categories', categories);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/categories`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ categories }) });
                        if (!res.ok) throw new Error(`Category sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.deals) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Deals...' });
                let dq = query(collection(db, 'deals'));
                if (businessId && !isFirebaseLegacy) {
                    dq = query(dq, where('businessId', '==', businessId));
                } else {
                    dq = query(dq, orderBy('createdAt', 'desc'));
                }
                const dSnap = await getDocs(dq);
                let deals = dSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy) {
                    deals.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
                }
                if (deals.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('deals', deals);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/deals`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deals }) });
                        if (!res.ok) throw new Error(`Deals sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.tables) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Tables...' });
                let tq = query(collection(db, 'tables'));
                if (businessId && !isFirebaseLegacy) {
                    tq = query(tq, where('businessId', '==', businessId));
                } else if (activeBranchId !== 'all') {
                    tq = query(tq, where('branchId', '==', activeBranchId));
                }
                const tSnap = await getDocs(tq);
                let tables = tSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy && activeBranchId !== 'all') {
                    tables = tables.filter(t => t.branchId === activeBranchId);
                }
                if (tables.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('tables', tables);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/tables`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tables }) });
                        if (!res.ok) throw new Error(`Tables sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.orders) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Orders...' });
                try {
                    let oq;
                    let skipOrdersQuery = false;
                    if (businessId && !isFirebaseLegacy) {
                        if (activeBranchId === 'all') {
                            if (myBranchIds.length > 0) {
                                oq = query(collection(db, 'orders'), where('branchId', 'in', myBranchIds.slice(0, 10)), orderBy('createdAt', 'desc'), limit(500));
                            } else {
                                skipOrdersQuery = true;
                            }
                        } else {
                            oq = query(collection(db, 'orders'), where('branchId', '==', activeBranchId), orderBy('createdAt', 'desc'), limit(500));
                        }
                    } else {
                        oq = activeBranchId === 'all' 
                            ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(500)) 
                            : query(collection(db, 'orders'), where('branchId', '==', activeBranchId), orderBy('createdAt', 'desc'), limit(500));
                    }

                    if (!skipOrdersQuery && oq) {
                        const oSnap = await getDocs(oq);
                        const orders = oSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                        if (orders.length > 0) {
                            if (isSqliteLocalEnabled) {
                                await upsertToSqlite('orders', orders);
                            } else {
                                const chunkSize = 100;
                                for (let i = 0; i < orders.length; i += chunkSize) {
                                    const chunk = orders.slice(i, i + chunkSize);
                                    await fetch(`${LOCAL_API}/sync/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orders: chunk }) });
                                    setSyncProgress({ current: stepIdx - 1, total: totalSteps, stage: `Orders (${Math.min(i + chunkSize, orders.length)}/${orders.length})` });
                                }
                            }
                        }
                    }
                } catch (orderErr) { console.warn("Orders sync skipped:", orderErr); }
            }

            if (selectedSyncItems.counter) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Aligning Counters...' });
                try {
                    const { getDoc } = await import('firebase/firestore');
                    const targetBranchIds = (businessId && !isFirebaseLegacy)
                        ? (activeBranchId === 'all' ? myBranchIds : [activeBranchId])
                        : [activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'default'];

                    for (const bId of targetBranchIds) {
                        const counterRef = doc(db, 'branch_counters', bId);
                        const counterSnap = await getDoc(counterRef);
                        if (counterSnap.exists()) {
                            const cloudVal = counterSnap.data().lastOrderNumber || 0;
                            if (isSqliteLocalEnabled) {
                                const cData = counterSnap.data();
                                await upsertToSqlite('counters', [{
                                    id: bId,
                                    lastOrderNumber: cloudVal,
                                    lastResetAt: cData.lastResetAt || null,
                                    localSessionStartDate: cData.localSessionStartDate || null,
                                    updatedAt: new Date().toISOString()
                                }]);
                            } else {
                                await fetch(`${LOCAL_API}/orders/counter/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ branchId: bId, lastOrderNumber: cloudVal }) });
                            }
                        }
                    }
                } catch (cErr) { console.warn("Counter sync skipped:", cErr); }
            }

            if (selectedSyncItems.suppliers) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Suppliers...' });
                let supQ = query(collection(db, 'suppliers'));
                if (businessId && !isFirebaseLegacy) {
                    supQ = query(supQ, where('businessId', '==', businessId));
                } else if (activeBranchId !== 'all') {
                    supQ = query(supQ, where('branchId', 'in', [activeBranchId, 'global', 'all', '']));
                }
                const supSnap = await getDocs(supQ);
                suppliers = supSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy && activeBranchId !== 'all') {
                    suppliers = suppliers.filter(s => [activeBranchId, 'global', 'all', ''].includes(s.branchId));
                }
                if (suppliers.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('suppliers', suppliers);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/suppliers`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ suppliers }) });
                        if (!res.ok) throw new Error(`Suppliers sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.customers) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Customers...' });
                try {
                    let uq;
                    let skipUsersQuery = false;
                    if (businessId && !isFirebaseLegacy) {
                        if (activeBranchId === 'all') {
                            if (myBranchIds.length > 0) {
                                uq = query(collection(db, 'users'), where('branchId', 'in', myBranchIds.slice(0, 10)));
                            } else {
                                skipUsersQuery = true;
                            }
                        } else {
                            uq = query(collection(db, 'users'), where('branchId', '==', activeBranchId));
                        }
                    } else {
                        uq = query(collection(db, 'users'));
                    }

                    if (!skipUsersQuery && uq) {
                        const snap = await getDocs(uq);
                        const customers = snap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                        if (customers.length > 0) {
                            if (isSqliteLocalEnabled) {
                                await upsertToSqlite('customers', customers);
                            } else {
                                const res = await fetch(`${LOCAL_API}/sync/customers`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ customers })
                                });
                                if (!res.ok) throw new Error(`Customers sync failed: ${res.statusText}`);
                            }
                        }
                    }
                } catch (custErr) { console.warn("Customers sync skipped:", custErr); }
            }

            if (selectedSyncItems.supplier_transactions) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Ledger...' });
                let txQ = query(collection(db, 'supplier_transactions'));
                if (businessId && !isFirebaseLegacy) {
                    txQ = query(txQ, where('businessId', '==', businessId));
                } else {
                    txQ = query(txQ, orderBy('date', 'desc'), limit(500));
                }
                const txSnap = await getDocs(txQ);
                let transactions = txSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy) {
                    transactions.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
                    transactions = transactions.slice(0, 500);
                }
                if (transactions.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('suppliertransactions', transactions);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/supplier_transactions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transactions }) });
                        if (!res.ok) throw new Error(`Supplier transactions sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.ledger_settlements) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Ledger Settlements...' });
                try {
                    let lsSnap;
                    if (businessId && !isFirebaseLegacy) {
                        lsSnap = await getDocs(query(collection(db, 'ledger_settlements'), where('businessId', '==', businessId)));
                    } else {
                        try {
                            lsSnap = await getDocs(query(collection(db, 'ledger_settlements'), orderBy('at', 'desc'), limit(500)));
                        } catch (indexErr) {
                            console.warn("Ledger settlements orderBy('at') failed, falling back to unordered query:", indexErr);
                            lsSnap = await getDocs(query(collection(db, 'ledger_settlements'), limit(500)));
                        }
                    }
                    let settlements = lsSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                    if (businessId && !isFirebaseLegacy) {
                        settlements.sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime());
                        settlements = settlements.slice(0, 500);
                    }
                    if (settlements.length > 0) {
                        if (isSqliteLocalEnabled) {
                            await upsertToSqlite('ledgersettlements', settlements);
                        } else {
                            const res = await fetch(`${LOCAL_API}/sync/ledger_settlements`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settlements }) });
                            if (!res.ok) throw new Error(`Ledger Settlements sync failed: ${res.statusText}`);
                        }
                    }
                } catch (lsErr) {
                    console.error("Ledger settlements sync skipped/failed:", lsErr);
                }
            }

            if (selectedSyncItems.expenses) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Expenses...' });
                let expQ = query(collection(db, 'expenses'));
                if (businessId && !isFirebaseLegacy) {
                    expQ = query(expQ, where('businessId', '==', businessId));
                } else {
                    expQ = activeBranchId === 'all'
                        ? query(expQ, orderBy('date', 'desc'), limit(500))
                        : query(expQ, where('branchId', '==', activeBranchId), orderBy('date', 'desc'), limit(500));
                }
                const expSnap = await getDocs(expQ);
                expenses = expSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy) {
                    if (activeBranchId !== 'all') {
                        expenses = expenses.filter(e => e.branchId === activeBranchId);
                    }
                    expenses.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
                    expenses = expenses.slice(0, 500);
                }
                if (expenses.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('expenses', expenses);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/expenses`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expenses }) });
                        if (!res.ok) throw new Error(`Expenses sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.admins) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Staff...' });
                let adminQ = query(collection(db, 'admins'));
                if (businessId && !isFirebaseLegacy) {
                    adminQ = query(adminQ, where('businessId', '==', businessId));
                }
                const adminSnap = await getDocs(adminQ);
                admins = adminSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (admins.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('admins', admins);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/admins`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ admins }) });
                        if (!res.ok) throw new Error(`Staff sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.attendance) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Attendance...' });
                let attQ = query(collection(db, 'staff_attendance'));
                if (businessId && !isFirebaseLegacy) {
                    attQ = query(attQ, where('businessId', '==', businessId));
                } else {
                    attQ = activeBranchId === 'all'
                        ? query(attQ, orderBy('date', 'desc'), limit(500))
                        : query(attQ, where('branchId', '==', activeBranchId), orderBy('date', 'desc'), limit(500));
                }
                const attSnap = await getDocs(attQ);
                let attendance = attSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy) {
                    if (activeBranchId !== 'all') {
                        attendance = attendance.filter(a => a.branchId === activeBranchId);
                    }
                    attendance.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
                    attendance = attendance.slice(0, 500);
                }
                if (attendance.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('staffattendances', attendance);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/staff_attendance`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ attendance }) });
                        if (!res.ok) throw new Error(`Attendance sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.finance_accounts) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Accounts...' });
                let accQ = query(collection(db, 'finance_accounts'));
                if (businessId && !isFirebaseLegacy) {
                    accQ = query(accQ, where('businessId', '==', businessId));
                } else if (activeBranchId !== 'all') {
                    accQ = query(accQ, where('branchId', '==', activeBranchId));
                }
                const accSnap = await getDocs(accQ);
                let accounts = accSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy && activeBranchId !== 'all') {
                    accounts = accounts.filter(a => a.branchId === activeBranchId);
                }
                if (accounts.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('financeaccounts', accounts);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/finance_accounts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accounts }) });
                        if (!res.ok) throw new Error(`Finance accounts sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.finance_transactions) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Transactions...' });
                let ftxQ = query(collection(db, 'finance_transactions'));
                if (businessId && !isFirebaseLegacy) {
                    ftxQ = query(ftxQ, where('businessId', '==', businessId));
                } else {
                    ftxQ = activeBranchId === 'all'
                        ? query(ftxQ, orderBy('date', 'desc'), limit(500))
                        : query(ftxQ, where('branchId', '==', activeBranchId), orderBy('date', 'desc'), limit(500));
                }
                const ftxSnap = await getDocs(ftxQ);
                let ftx = ftxSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy) {
                    if (activeBranchId !== 'all') {
                        ftx = ftx.filter(f => f.branchId === activeBranchId);
                    }
                    ftx.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
                    ftx = ftx.slice(0, 500);
                }
                if (ftx.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('financetransactions', ftx);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/finance_transactions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transactions: ftx }) });
                        if (!res.ok) throw new Error(`Finance transactions sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.shifts) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Shifts...' });
                let shiftQ = query(collection(db, 'shifts'));
                if (businessId && !isFirebaseLegacy) {
                    shiftQ = query(shiftQ, where('businessId', '==', businessId));
                } else if (activeBranchId !== 'all') {
                    shiftQ = query(shiftQ, where('branchId', '==', activeBranchId));
                }
                const shiftSnap = await getDocs(shiftQ);
                let shifts = shiftSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy && activeBranchId !== 'all') {
                    shifts = shifts.filter(s => s.branchId === activeBranchId);
                }
                if (shifts.length > 0 && !isSqliteLocalEnabled) {
                    const res = await fetch(`${LOCAL_API}/sync/shifts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shifts }) });
                    if (!res.ok) throw new Error(`Shifts sync failed: ${res.statusText}`);
                }
            }

            if (selectedSyncItems.receipt_settings) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Receipt Settings...' });
                let rsQ = query(collection(db, 'receiptSettings'));
                if (businessId && !isFirebaseLegacy) {
                    rsQ = query(rsQ, where('businessId', '==', businessId));
                }
                const rsSnap = await getDocs(rsQ);
                const receiptSettings = rsSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (receiptSettings.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('receiptsettings', receiptSettings);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/receipt_settings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings: receiptSettings }) });
                        if (!res.ok) throw new Error(`Receipt settings sync failed: ${res.statusText}`);
                    }
                }
            }

            // Phase 1: New collections
            if (selectedSyncItems.branches) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Branches...' });
                let branchQ = query(collection(db, 'branches'));
                if (businessId && !isFirebaseLegacy) {
                    branchQ = query(branchQ, where('businessId', '==', businessId));
                }
                const branchSnap = await getDocs(branchQ);
                const branches = branchSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (branches.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('branches', branches);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/branches`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ branches }) });
                        if (!res.ok) throw new Error(`Branches sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.coupons) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Coupons...' });
                let couponQ = query(collection(db, 'coupons'));
                if (businessId && !isFirebaseLegacy) {
                    couponQ = query(couponQ, where('businessId', '==', businessId));
                }
                const couponSnap = await getDocs(couponQ);
                const coupons = couponSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (coupons.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('coupons', coupons);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/coupons`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ coupons }) });
                        if (!res.ok) throw new Error(`Coupons sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.kitchen_sections) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Kitchen Sections...' });
                let ksQ = query(collection(db, 'kitchen_sections'));
                if (businessId && !isFirebaseLegacy) {
                    ksQ = query(ksQ, where('businessId', '==', businessId));
                } else {
                    ksQ = query(ksQ, orderBy('order', 'asc'));
                }
                const ksSnap = await getDocs(ksQ);
                let sections = ksSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy) {
                    sections.sort((a, b) => (a.order || 0) - (b.order || 0));
                }
                if (sections.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('kitchensections', sections);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/kitchen_sections`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sections }) });
                        if (!res.ok) throw new Error(`Kitchen sections sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.client_configs) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Client Configs...' });
                let ccQ = query(collection(db, 'clientConfigs'));
                if (businessId && !isFirebaseLegacy) {
                    ccQ = query(ccQ, where('businessId', '==', businessId));
                }
                const ccSnap = await getDocs(ccQ);
                const configs = ccSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (configs.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('clientconfigs', configs);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/client_configs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ configs }) });
                        if (!res.ok) throw new Error(`Client configs sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.restaurant_settings) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Restaurant Settings...' });
                let restQ = query(collection(db, 'restaurantSettings'));
                if (businessId && !isFirebaseLegacy) {
                    restQ = query(restQ, where('businessId', '==', businessId));
                }
                const rsSnap = await getDocs(restQ);
                const settings = rsSnap.docs.map(doc => {
                    const data = processData(doc.data());
                    return {
                        ...data,
                        id: data.businessId || doc.id || 'default'
                    };
                });
                if (settings.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('restaurantsettings', settings);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/restaurant_settings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings }) });
                        if (!res.ok) throw new Error(`Restaurant settings sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.security_configs) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Security Configs...' });
                let scQ = query(collection(db, 'securityConfigs'));
                if (businessId && !isFirebaseLegacy) {
                    scQ = query(scQ, where('businessId', '==', businessId));
                }
                const scSnap = await getDocs(scQ);
                const configs = scSnap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (configs.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('securityconfigs', configs);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/security_configs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ configs: configs }) });
                        if (!res.ok) throw new Error(`Security configs sync failed: ${res.statusText}`);
                    }
                }
            }

            if (selectedSyncItems.analytics_vault) {
                setSyncProgress({ current: stepIdx++, total: totalSteps, stage: 'Syncing Shift Reports...' });
                let vaultQ = query(collection(db, 'analytics_vault'));
                if (businessId && !isFirebaseLegacy) {
                    vaultQ = query(vaultQ, where('businessId', '==', businessId));
                } else {
                    vaultQ = activeBranchId === 'all'
                        ? query(vaultQ, orderBy('metadata.date', 'desc'), limit(100))
                        : query(vaultQ, where('branchId', '==', activeBranchId), orderBy('metadata.date', 'desc'), limit(100));
                }
                const snap = await getDocs(vaultQ);
                let reports = snap.docs.map(doc => ({ id: doc.id, ...processData(doc.data()) }));
                if (businessId && !isFirebaseLegacy) {
                    if (activeBranchId !== 'all') {
                        reports = reports.filter(r => r.branchId === activeBranchId);
                    }
                    reports.sort((a, b) => new Date(b.metadata?.date || 0).getTime() - new Date(a.metadata?.date || 0).getTime());
                    reports = reports.slice(0, 100);
                }
                if (reports.length > 0) {
                    if (isSqliteLocalEnabled) {
                        await upsertToSqlite('analyticsvaults', reports);
                    } else {
                        const res = await fetch(`${LOCAL_API}/sync/analytics_vault`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ reports })
                        });
                        if (!res.ok) throw new Error(`Shift Reports sync failed: ${res.statusText}`);
                    }
                }
            }

            const syncedCount = Object.values(selectedSyncItems).filter(Boolean).length;
            addNotification({
                title: 'Sync Complete ✅',
                message: `Successfully synced ${syncedCount} collections to local.`,
                type: 'success'
            });
            setShowSyncSelector(false);
        } catch (err) {
            console.error("Full Sync Error:", err);
            addNotification({ title: 'Sync Failed', message: (err as any).message, type: 'error' });
        } finally {
            setIsPerformingFullSync(false);
            setSyncProgress({ current: 0, total: 0, stage: '' });
        }
    };

    const handleClearSqliteDatabase = async () => {
        setIsClearingDb(true);
        try {
            if (isMongoLocalEnabled && databaseType === 'sqlite') {
                const targetIp = tempMongoIp || mongoIp || 'localhost';
                const res = await fetch(`http://${targetIp}:3001/api/system/db/clear`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' }
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || 'Failed to clear local server database');
                }
                addNotification({
                    title: 'Local Server DB Cleared 🗑️',
                    message: 'All tables cleared in the local server SQLite database.',
                    type: 'success'
                });
            } else {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();
                await sqliteService.clearAllTables();
                addNotification({
                    title: 'Database Cleared 🗑️',
                    message: 'All SQLite tables cleared successfully. Reloading application...',
                    type: 'success'
                });
                setTimeout(() => {
                    window.location.reload();
                }, 1500);
            }
            setShowClearDbConfirm(false);
        } catch (err: any) {
            console.error("Clear DB Error:", err);
            addNotification({
                title: 'Clear DB Failed ❌',
                message: err.message || 'Could not clear SQLite database.',
                type: 'error'
            });
        } finally {
            setIsClearingDb(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
            <div className="w-full max-w-md max-h-[90vh] bg-surface border border-border-subtle rounded-[2.5rem] shadow-[0_32px_128px_-32px_rgba(0,0,0,0.4)] overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col">
                {/* Glass Header */}
                <div className="px-6 py-5 border-b border-border-subtle flex items-center justify-between bg-surface-lighter/50">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary ring-1 ring-primary/20">
                            <Database size={20} />
                        </div>
                        <div>
                            <h3 className="text-xs font-black uppercase tracking-widest text-text-main">Server Configuration</h3>
                            <p className="text-[9px] font-medium text-text-muted mt-0.5">Manage local protocols & cloud sync</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <VideoIconButton videoId="local_server_install_guide" size="sm" title="Local Server EXE Setup Tutorial" />
                        <button
                            onClick={onClose}
                            className="p-2 hover:bg-surface-light rounded-full transition-colors text-text-muted hover:text-text-main"
                        >
                            <X size={18} />
                        </button>
                    </div>

                </div>
                <div className="p-6 space-y-6 flex-1 overflow-y-auto custom-scrollbar">

                    {/* Simple Health Section */}
                    <div className="p-4 rounded-2xl bg-surface-lighter/50 border border-border-subtle space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">TechDine Server</span>
                            <div className="flex items-center gap-2">
                                <div className={`size-2 rounded-full ${isLocalServerOnline ? 'bg-green-500' : 'bg-red-500 animate-pulse'}`} />
                                <span className={`text-[10px] font-black uppercase ${isLocalServerOnline ? 'text-green-500' : 'text-red-500'}`}>
                                    {isLocalServerOnline ? 'Online' : 'Offline'}
                                </span>
                            </div>
                        </div>
                        <div className="h-px bg-border-subtle/50" />
                        {isMongoLocalEnabled ? (
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Database Server</span>
                                <div className="flex items-center gap-2">
                                    <div className={`size-2 rounded-full ${isMongoOnline ? 'bg-green-500' : 'bg-red-500 animate-pulse'}`} />
                                    <span className={`text-[10px] font-black uppercase ${isMongoOnline ? 'text-green-500' : 'text-red-500'}`}>
                                        {isMongoOnline ? 'Online' : 'Offline'}
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between opacity-50">
                                <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Database Server</span>
                                <div className="flex items-center gap-2">
                                    <div className="size-2 rounded-full bg-text-muted" />
                                    <span className="text-[10px] font-black uppercase text-text-muted">
                                        Cloud Mode (Disabled)
                                    </span>
                                </div>
                            </div>
                        )}
                        {isSqliteLocalEnabled && (
                            <>
                                <div className="h-px bg-border-subtle/50" />
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">SQLite Database</span>
                                    <div className="flex items-center gap-2">
                                        <div className="size-2 rounded-full bg-green-500 animate-pulse" />
                                        <span className="text-[10px] font-black uppercase text-green-500">
                                            Embedded Active
                                        </span>
                                    </div>
                                </div>
                            </>
                        )}
                        {isPrintBridgeEnabled && (
                            <>
                                <div className="h-px bg-border-subtle/50" />
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Print Bridge</span>
                                    <div className="flex items-center gap-2">
                                        <div className={`size-2 rounded-full ${isPrintBridgeOnline ? 'bg-green-500' : 'bg-amber-500 animate-pulse'}`} />
                                        <span className={`text-[10px] font-black uppercase ${isPrintBridgeOnline ? 'text-green-500' : 'text-amber-500'}`}>
                                            {isPrintBridgeOnline ? 'Online' : 'Pending'}
                                        </span>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Protocol Selector - The "Brain" */}
                    <div className="space-y-4">
                        <div className="flex items-center justify-between px-2">
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Active Protocols</span>
                            <div className="flex items-center gap-2">
                                {isSqliteLocalEnabled && (
                                    <div className="flex items-center gap-1">
                                        <div className="size-1.5 rounded-full bg-green-500 animate-pulse" />
                                        <span className="text-[8px] font-black uppercase text-text-muted font-bold">SQLite</span>
                                    </div>
                                )}
                                {isMongoLocalEnabled && (
                                    <div className={`flex items-center gap-1 ${isSqliteLocalEnabled ? 'border-l border-border-subtle pl-2' : ''}`}>
                                        <div className={`size-1.5 rounded-full ${storeMongoOnline ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                                        <span className="text-[8px] font-black uppercase text-text-muted">Mongo</span>
                                    </div>
                                )}
                                {isPrintBridgeEnabled && (
                                    <div className="flex items-center gap-1 border-l border-border-subtle pl-2">
                                        <div className={`size-1.5 rounded-full ${isPrintBridgeOnline ? 'bg-green-500 animate-pulse' : 'bg-amber-500'}`} />
                                        <span className="text-[8px] font-black uppercase text-text-muted">Print</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Mode Cards - Compact Style */}
                        <div className="grid gap-2">
                            {/* 1. Dedicated MongoDB Mode */}
                            {!features.lockProtocolMode && features.mongoProtocolAllowed !== false && (
                                <div className={`p-3 rounded-2xl border transition-all ${isMongoLocalEnabled && databaseType === 'mongodb' ? 'bg-primary/5 border-primary/20' : 'bg-surface border-border-subtle'}`}>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className={`size-8 rounded-xl flex items-center justify-center ${isMongoLocalEnabled && databaseType === 'mongodb' ? 'bg-primary text-black' : 'bg-surface-light text-text-muted'}`}>
                                                <Database size={16} />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-1.5">
                                                    <h4 className="text-xs font-black uppercase tracking-tight text-text-main">Mongoose Protocol</h4>
                                                </div>
                                                <p className="text-[9px] font-medium text-text-muted">Direct MongoDB Integration</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => {
                                                const isActive = isMongoLocalEnabled && databaseType === 'mongodb';
                                                if (isActive) {
                                                    setMongoLocalEnabled(false);
                                                } else {
                                                    setMongoLocalEnabled(true);
                                                    setDatabaseType('mongodb');
                                                setSqliteLocalEnabled(false);
                                                setLocalServerEnabled(false);
                                                setPrintBridgeEnabled(false);
                                                handleModeToggle(true);
                                            }
                                        }}
                                        className={`relative w-8 h-4 rounded-full transition-all ${
                                            features.lockProtocolMode || !features.mongoProtocolAllowed
                                                ? 'opacity-40 cursor-not-allowed'
                                                : 'cursor-pointer active:scale-95'
                                        } ${isMongoLocalEnabled && databaseType === 'mongodb' ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                    >
                                        <div className={`absolute top-[2px] transition-all size-3 rounded-full ${isMongoLocalEnabled && databaseType === 'mongodb' ? 'left-[1.1rem] bg-black' : 'left-[2px] bg-text-muted'}`} />
                                    </button>
                                </div>
                                {isMongoLocalEnabled && databaseType === 'mongodb' && (
                                    <>
                                        <div className="mt-3 flex items-center gap-2 w-full">
                                            <div className="flex-1 space-y-1">
                                                <div className="bg-surface-lighter rounded-lg border border-border-subtle px-3 py-1.5 flex items-center gap-2 group/input">
                                                    <Monitor size={10} className="text-text-muted" />
                                                    <input
                                                        type="text"
                                                        value={tempMongoIp}
                                                        onChange={(e) => setTempMongoIp(e.target.value)}
                                                        className="bg-transparent border-none outline-none text-[10px] font-mono font-bold text-text-main w-full"
                                                        placeholder="localhost"
                                                    />
                                                    <button 
                                                        type="button"
                                                        onClick={() => {
                                                            const isLinked = isLocalServerOnline || isMongoOnline;
                                                            setQrMode(isLinked ? 'show' : 'scan');
                                                            setShowQrConnector(true);
                                                        }}
                                                        className="p-1.5 rounded-lg hover:bg-primary/10 text-text-muted hover:text-primary transition-all cursor-pointer"
                                                        title="Connect via QR"
                                                    >
                                                        <QrCode size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                             <button
                                                disabled={isValidatingMongo}
                                                onClick={async () => {
                                                    setIsValidatingMongo(true);
                                                    const targetIp = tempMongoIp || 'localhost';
                                                    try {
                                                        const res = await fetch(`http://${targetIp}:3001/api/system/info`, { signal: AbortSignal.timeout(3000) });
                                                        if (res.ok) {
                                                            setMongoIp(targetIp);
                                                            setMongoOnline(true);
                                                            addNotification({ title: 'Protocol Linked', message: `Connected to MongoDB at ${targetIp}`, type: 'success' });
                                                        } else {
                                                            throw new Error();
                                                        }
                                                    } catch (e) {
                                                        setMongoIp(targetIp); // Still save but notify failure
                                                        setMongoOnline(false);
                                                        addNotification({ title: 'Link Failed', message: `Could not reach ${targetIp}. Check if server is running.`, type: 'error' });
                                                    } finally {
                                                        setIsValidatingMongo(false);
                                                    }
                                                }}
                                                title="Validate and Save"
                                                className={`px-3 py-1.5 bg-primary text-black text-[9px] font-black uppercase rounded-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 ${isValidatingMongo ? 'opacity-70' : ''}`}
                                             >
                                                {isValidatingMongo ? <RefreshCcw size={10} className="animate-spin" /> : null}
                                                {isValidatingMongo ? 'Checking...' : 'Save'}
                                             </button>
                                        
                                        </div>
                                        <div className="mt-2">
                                            <p className="text-[7px] text-text-muted font-bold uppercase tracking-widest leading-relaxed">
                                                {tempMongoIp === 'localhost' || !tempMongoIp 
                                                    ? (selectedQrIp 
                                                        ? <>Local Server IP: <span className="text-primary">{selectedQrIp}</span></>
                                                        : 'Connect via Machine IP')
                                                    : <>Connected to <span className="text-primary">{tempMongoIp}</span></>}
                                            </p>
                                        </div>
                                        <div className="mt-3 flex items-center justify-between border-t border-border-subtle/30 pt-3 w-full">
                                            <div>
                                                <h5 className="text-[10px] font-black uppercase tracking-wider text-text-main flex items-center gap-1.5">
                                                    Connection Mode
                                                </h5>
                                                <p className="text-[8px] font-medium text-text-muted mt-0.5">
                                                    Choose Direct IP or Remote Tunnel
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setConnectionMode(connectionMode === 'tunnel' ? 'direct' : 'tunnel')}
                                                className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer border flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] ${
                                                    connectionMode === 'tunnel'
                                                        ? 'bg-primary/20 text-primary border-primary/30'
                                                        : 'bg-green-500/10 text-green-500 border-green-500/20'
                                                }`}
                                            >
                                                {connectionMode === 'tunnel' ? (
                                                    <>
                                                        <Cloud size={12} />
                                                        Remote Tunnel
                                                    </>
                                                ) : (
                                                    <>
                                                        <Zap size={12} />
                                                        Direct LAN
                                                    </>
                                                )}
                                            </button>
                                        </div>

                                        {!isMongoOnline && isLocalServerOnline && (
                                            <div className="mt-3 w-full">
                                                <button
                                                    type="button"
                                                    onClick={handleStartMongoService}
                                                    disabled={isStartingMongo}
                                                    className="w-full px-3 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-500 text-[10px] font-black uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                                                >
                                                    {isStartingMongo ? (
                                                        <RefreshCcw size={12} className="animate-spin" />
                                                    ) : (
                                                        <Database size={12} />
                                                    )}
                                                    {isStartingMongo ? 'Starting MongoDB...' : 'Start MongoDB Service'}
                                                </button>
                                            </div>
                                        )}

                                        {/* Remote Access Tunnel Override */}
                                        <div className="mt-4 border-t border-border-subtle/50 pt-4 space-y-3 w-full">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <h5 className="text-[10px] font-black uppercase tracking-wider text-text-main flex items-center gap-1.5">
                                                        <Share2 size={12} className="text-primary" />
                                                        Remote Access Tunnel
                                                    </h5>
                                                    <p className="text-[8px] font-medium text-text-muted mt-0.5">Access local MongoDB from home/remotely</p>
                                                </div>
                                            </div>

                                            {/* Live Cloud URL Display */}
                                            {activeTunnelUrl && (
                                                <div className="p-2.5 bg-surface-lighter rounded-xl border border-border-subtle flex items-center justify-between gap-4 text-[9px]">
                                                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                                                        <span className="font-bold text-text-muted uppercase text-[7px] tracking-widest">Active Cloud Tunnel URL:</span>
                                                        <a 
                                                            href={activeTunnelUrl} 
                                                            target="_blank" 
                                                            rel="noopener noreferrer" 
                                                            className="font-mono font-bold text-primary hover:underline break-all"
                                                        >
                                                            {activeTunnelUrl}
                                                        </a>
                                                    </div>
                                                    <button 
                                                        type="button"
                                                        onClick={() => {
                                                            setConnectionMode('tunnel');
                                                            setQrMode('show');
                                                            setShowQrConnector(true);
                                                        }}
                                                        className="shrink-0 p-1.5 rounded-lg hover:bg-primary/10 text-text-muted hover:text-primary transition-all cursor-pointer"
                                                        title="Show Tunnel QR"
                                                    >
                                                        <QrCode size={14} />
                                                    </button>
                                                </div>
                                            )}

                                            {/* Manual Override Input */}
                                            <div className="space-y-1">
                                                <label className="text-[8px] font-black text-text-muted uppercase tracking-wider">
                                                    Manual Tunnel Override (Optional)
                                                </label>
                                                <div className="bg-surface-lighter rounded-lg border border-border-subtle px-3 py-1.5 flex items-center gap-2">
                                                    <input
                                                        type="text"
                                                        value={customTunnelUrl}
                                                        onChange={(e) => {
                                                            setCustomTunnelUrl(e.target.value);
                                                            if (e.target.value.trim() === '') {
                                                                localStorage.removeItem('techdine_custom_tunnel_url');
                                                            } else {
                                                                localStorage.setItem('techdine_custom_tunnel_url', e.target.value.trim());
                                                            }
                                                        }}
                                                        className="bg-transparent border-none outline-none text-[10px] font-mono font-bold text-text-main w-full"
                                                        placeholder="https://your-tunnel.loca.lt"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>
                            )}


                            {/* 2. SQLite Local Server Mode */}
                            {!features.lockProtocolMode && features.sqliteServerProtocolAllowed !== false && (
                            <div className={`p-3 rounded-2xl border transition-all ${isMongoLocalEnabled && databaseType === 'sqlite' ? 'bg-primary/5 border-primary/20' : 'bg-surface border-border-subtle'}`}>
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`size-8 rounded-xl flex items-center justify-center ${isMongoLocalEnabled && databaseType === 'sqlite' ? 'bg-primary text-black' : 'bg-surface-light text-text-muted'}`}>
                                            <Database size={16} />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-1.5">
                                                <h4 className="text-xs font-black uppercase tracking-tight text-text-main">SQLite Local Server</h4>
                                            </div>
                                            <p className="text-[9px] font-medium text-text-muted">Local Server SQLite Database Integration</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => {
                                            const isActive = isMongoLocalEnabled && databaseType === 'sqlite';
                                            if (isActive) {
                                                setMongoLocalEnabled(false);
                                            } else {
                                                setMongoLocalEnabled(true);
                                                setDatabaseType('sqlite');
                                                setSqliteLocalEnabled(false);
                                                setLocalServerEnabled(false);
                                                setPrintBridgeEnabled(false);
                                                handleModeToggle(true);
                                            }
                                        }}
                                        className={`relative w-8 h-4 rounded-full transition-all cursor-pointer active:scale-95 ${isMongoLocalEnabled && databaseType === 'sqlite' ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                    >
                                        <div className={`absolute top-[2px] transition-all size-3 rounded-full ${isMongoLocalEnabled && databaseType === 'sqlite' ? 'left-[1.1rem] bg-black' : 'left-[2px] bg-text-muted'}`} />
                                    </button>
                                </div>

                                {isMongoLocalEnabled && databaseType === 'sqlite' && (
                                    <>
                                        <div className="mt-3 flex items-center gap-2 w-full">
                                             <div className="flex-1 space-y-1">
                                                <div className="bg-surface-lighter rounded-lg border border-border-subtle px-3 py-1.5 flex items-center gap-2 group/input">
                                                    <Monitor size={10} className="text-text-muted" />
                                                    <input
                                                        type="text"
                                                        value={tempMongoIp}
                                                        onChange={(e) => setTempMongoIp(e.target.value)}
                                                        className="bg-transparent border-none outline-none text-[10px] font-mono font-bold text-text-main w-full"
                                                        placeholder="localhost"
                                                    />
                                                    <button 
                                                        type="button"
                                                        onClick={() => {
                                                            const isLinked = isLocalServerOnline || isMongoOnline;
                                                            setQrMode(isLinked ? 'show' : 'scan');
                                                            setShowQrConnector(true);
                                                        }}
                                                        className="p-1.5 rounded-lg hover:bg-primary/10 text-text-muted hover:text-primary transition-all cursor-pointer"
                                                        title="Connect via QR"
                                                    >
                                                        <QrCode size={14} />
                                                    </button>
                                                </div>
                                             </div>
                                             <button
                                                disabled={isValidatingMongo}
                                                onClick={async () => {
                                                    setIsValidatingMongo(true);
                                                    const targetIp = tempMongoIp || 'localhost';
                                                    try {
                                                        const res = await fetch(`http://${targetIp}:3001/status?branchId=${activeBranchId}&databaseType=sqlite`, { signal: AbortSignal.timeout(3000) });
                                                        if (res.ok) {
                                                            setMongoIp(targetIp);
                                                            setMongoOnline(true);
                                                            addNotification({ title: 'Protocol Linked', message: `Connected to SQLite Local Server at ${targetIp}`, type: 'success' });
                                                        } else {
                                                            throw new Error();
                                                        }
                                                    } catch (e) {
                                                        setMongoIp(targetIp);
                                                        setMongoOnline(false);
                                                        addNotification({ title: 'Link Failed', message: `Could not reach ${targetIp}. Check if server is running.`, type: 'error' });
                                                    } finally {
                                                        setIsValidatingMongo(false);
                                                    }
                                                }}
                                                title="Validate and Save"
                                                className={`px-3 py-1.5 bg-primary text-black text-[9px] font-black uppercase rounded-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 ${isValidatingMongo ? 'opacity-70' : ''}`}
                                             >
                                                {isValidatingMongo ? <RefreshCcw size={10} className="animate-spin" /> : null}
                                                {isValidatingMongo ? 'Checking...' : 'Save'}
                                             </button>
                                         </div>
                                         <div className="mt-2">
                                             <p className="text-[7px] text-text-muted font-bold uppercase tracking-widest leading-relaxed">
                                                 {tempMongoIp === 'localhost' || !tempMongoIp 
                                                     ? (selectedQrIp 
                                                         ? <>Local Server IP: <span className="text-primary">{selectedQrIp}</span></>
                                                         : 'Connect via Machine IP')
                                                     : <>Connected to <span className="text-primary">{tempMongoIp}</span></>}
                                             </p>
                                         </div>
                                         <div className="mt-3 flex items-center justify-between border-t border-border-subtle/30 pt-3 w-full">
                                             <div>
                                                 <h5 className="text-[10px] font-black uppercase tracking-wider text-text-main flex items-center gap-1.5">
                                                     Connection Mode
                                                 </h5>
                                                 <p className="text-[8px] font-medium text-text-muted mt-0.5">
                                                     Choose Direct IP or Remote Tunnel
                                                 </p>
                                             </div>
                                             <button
                                                 type="button"
                                                 onClick={() => setConnectionMode(connectionMode === 'tunnel' ? 'direct' : 'tunnel')}
                                                 className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer border flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] ${
                                                     connectionMode === 'tunnel'
                                                         ? 'bg-primary/20 text-primary border-primary/30'
                                                         : 'bg-green-500/10 text-green-500 border-green-500/20'
                                                 }`}
                                             >
                                                 {connectionMode === 'tunnel' ? (
                                                     <>
                                                         <Cloud size={12} />
                                                         Remote Tunnel
                                                     </>
                                                 ) : (
                                                     <>
                                                         <Zap size={12} />
                                                         Direct LAN
                                                     </>
                                                 )}
                                             </button>
                                         </div>

                                         <div className="mt-4 border-t border-border-subtle/30 pt-3 grid grid-cols-2 gap-2 w-full">
                                             <button
                                                 type="button"
                                                 onClick={() => {
                                                     const targetIp = tempMongoIp || mongoIp || 'localhost';
                                                     window.open(`http://${targetIp}:3001/api/system/db/download`, '_blank');
                                                 }}
                                                 className="px-3 py-2 bg-primary/15 hover:bg-primary/25 border border-primary/20 text-primary text-[10px] font-black uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99]"
                                             >
                                                 <DatabaseBackup size={12} />
                                                 Download / Share
                                             </button>

                                             <button
                                                 type="button"
                                                 onClick={() => localServerRestoreFileInputRef.current?.click()}
                                                 className="px-3 py-2 bg-primary/15 hover:bg-primary/25 border border-primary/20 text-primary text-[10px] font-black uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99]"
                                             >
                                                 <DatabaseBackup size={12} className="rotate-180" />
                                                 Restore (.db)
                                             </button>

                                             <button
                                                 type="button"
                                                 onClick={() => {
                                                     const targetIp = tempMongoIp || mongoIp || 'localhost';
                                                     window.open(`http://${targetIp}:3001/api/system/logs/download`, '_blank');
                                                 }}
                                                 className="col-span-2 px-3 py-2 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/20 text-blue-400 text-[10px] font-black uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99]"
                                             >
                                                 <FileText size={12} />
                                                 Download Server Logs (.txt)
                                             </button>
                                         </div>
                                         
                                         <button
                                             type="button"
                                             onClick={() => setShowClearDbConfirm(true)}
                                             className="w-full mt-2 px-3 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-500 text-[10px] font-black uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99]"
                                         >
                                             <Trash2 size={12} />
                                             Clear Local Server Database
                                         </button>

                                         <input
                                             type="file"
                                             ref={localServerRestoreFileInputRef}
                                             onChange={handleLocalServerRestoreFileChange}
                                             accept=".db"
                                             className="hidden"
                                         />

                                         {/* Remote Access Tunnel Override */}
                                         <div className="mt-4 border-t border-border-subtle/50 pt-4 space-y-3 w-full">
                                             <div className="flex items-center justify-between">
                                                 <div>
                                                     <h5 className="text-[10px] font-black uppercase tracking-wider text-text-main flex items-center gap-1.5">
                                                         <Share2 size={12} className="text-primary" />
                                                         Remote Access Tunnel
                                                     </h5>
                                                     <p className="text-[8px] font-medium text-text-muted mt-0.5">Access local SQLite Server from home/remotely</p>
                                                 </div>
                                             </div>

                                             {/* Live Cloud URL Display */}
                                             {activeTunnelUrl && (
                                                 <div className="p-2.5 bg-surface-lighter rounded-xl border border-border-subtle flex items-center justify-between gap-4 text-[9px]">
                                                     <div className="flex-1 min-w-0 flex flex-col gap-1">
                                                         <span className="font-bold text-text-muted uppercase text-[7px] tracking-widest">Active Cloud Tunnel URL:</span>
                                                         <a 
                                                             href={activeTunnelUrl} 
                                                             target="_blank" 
                                                             rel="noopener noreferrer" 
                                                             className="font-mono font-bold text-primary hover:underline break-all"
                                                         >
                                                             {activeTunnelUrl}
                                                         </a>
                                                     </div>
                                                     <button 
                                                         type="button"
                                                         onClick={() => {
                                                             setConnectionMode('tunnel');
                                                             setQrMode('show');
                                                             setShowQrConnector(true);
                                                         }}
                                                         className="shrink-0 p-1.5 rounded-lg hover:bg-primary/10 text-text-muted hover:text-primary transition-all cursor-pointer"
                                                         title="Show Tunnel QR"
                                                     >
                                                         <QrCode size={14} />
                                                     </button>
                                                 </div>
                                             )}

                                             {/* Manual Override Input */}
                                             <div className="space-y-1">
                                                 <label className="text-[8px] font-black text-text-muted uppercase tracking-wider">
                                                     Manual Tunnel Override (Optional)
                                                 </label>
                                                 <div className="bg-surface-lighter rounded-lg border border-border-subtle px-3 py-1.5 flex items-center gap-2">
                                                     <input
                                                         type="text"
                                                         value={customTunnelUrl}
                                                         onChange={(e) => {
                                                             setCustomTunnelUrl(e.target.value);
                                                             if (e.target.value.trim() === '') {
                                                                 localStorage.removeItem('techdine_custom_tunnel_url');
                                                             } else {
                                                                 localStorage.setItem('techdine_custom_tunnel_url', e.target.value.trim());
                                                             }
                                                         }}
                                                         className="bg-transparent border-none outline-none text-[10px] font-mono font-bold text-text-main w-full"
                                                         placeholder="https://your-tunnel.loca.lt"
                                                     />
                                                 </div>
                                             </div>
                                         </div>
                                     </>
                                 )}
                             </div>
                        )}

                            {/* 1.5 Dedicated SQLite Embedded Mode */}
                            {!features.lockProtocolMode && features.sqliteProtocolAllowed !== false && (
                                <div className={`p-3 rounded-2xl border transition-all ${isSqliteLocalEnabled ? 'bg-primary/5 border-primary/20' : 'bg-surface border-border-subtle'}`}>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className={`size-8 rounded-xl flex items-center justify-center ${isSqliteLocalEnabled ? 'bg-primary text-black' : 'bg-surface-light text-text-muted'}`}>
                                                <Database size={16} />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-1.5">
                                                    <h4 className="text-xs font-black uppercase tracking-tight text-text-main">SQLite Protocol</h4>
                                                </div>
                                                <p className="text-[9px] font-medium text-text-muted">Local Embedded SQL Database (Offline First)</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => setSqliteLocalEnabled(!isSqliteLocalEnabled)}
                                            className={`relative w-8 h-4 rounded-full transition-all cursor-pointer active:scale-95 ${isSqliteLocalEnabled ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                        >
                                            <div className={`absolute top-[2px] transition-all size-3 rounded-full ${isSqliteLocalEnabled ? 'left-[1.1rem] bg-black' : 'left-[2px] bg-text-muted'}`} />
                                        </button>
                                    </div>

                                    {isSqliteLocalEnabled && (
                                        <div className="mt-3 space-y-3 border-t border-border-subtle/50 pt-3 w-full">
                                            {features?.cloudBackup && (
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-[10px] font-black uppercase text-text-main">Cloud Sync</span>
                                                        </div>
                                                        <p className="text-[8px] text-text-muted">Automatically push local records to Cloud</p>
                                                    </div>
                                                    <button
                                                        onClick={() => setSqliteCloudSyncEnabled(!isSqliteCloudSyncEnabled)}
                                                        className={`relative w-8 h-4 rounded-full transition-all cursor-pointer active:scale-95 ${isSqliteCloudSyncEnabled ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                                    >
                                                        <div className={`absolute top-[2px] transition-all size-3 rounded-full ${isSqliteCloudSyncEnabled ? 'left-[1.1rem] bg-black' : 'left-[2px] bg-text-muted'}`} />
                                                    </button>
                                                </div>
                                            )}

                                            <div className="grid grid-cols-2 gap-2 w-full">
                                                <button
                                                    type="button"
                                                    onClick={() => setShowSqliteBackupOptions(true)}
                                                    className="px-3 py-2 bg-primary/15 hover:bg-primary/25 border border-primary/20 text-primary text-[10px] font-black uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99]"
                                                >
                                                    <DatabaseBackup size={12} />
                                                    Download / Share
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => restoreFileInputRef.current?.click()}
                                                    className="px-3 py-2 bg-primary/15 hover:bg-primary/25 border border-primary/20 text-primary text-[10px] font-black uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99]"
                                                >
                                                    <DatabaseBackup size={12} className="rotate-180" />
                                                    Restore (.db)
                                                </button>
                                            </div>

                                            <input
                                                type="file"
                                                ref={restoreFileInputRef}
                                                onChange={handleRestoreFileChange}
                                                accept=".db,.txt"
                                                className="hidden"
                                            />

                                            {/* Clear SQLite Database */}
                                            <button
                                                type="button"
                                                onClick={() => setShowClearDbConfirm(true)}
                                                className="w-full mt-2 px-3 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-500 text-[10px] font-black uppercase rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99]"
                                            >
                                                <Trash2 size={12} />
                                                Clear Embedded SQLite DB
                                            </button>
                                        </div>
                                      )}
                                </div>
                            )}

                            {/* 3. Print Bridge Mode - Printing only via TechDine Server */}
                            {!features.lockProtocolMode && features.printBridgeAllowed !== false && (
                                <div className={`p-3 rounded-2xl border transition-all ${isPrintBridgeEnabled ? 'bg-amber-500/5 border-amber-500/20' : 'bg-surface border-border-subtle'}`}>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className={`size-8 rounded-xl flex items-center justify-center ${isPrintBridgeEnabled ? 'bg-amber-500 text-black' : 'bg-surface-light text-text-muted'}`}>
                                                <Printer size={16} />
                                            </div>
                                            <div>
                                                <h4 className="text-xs font-black uppercase tracking-tight text-text-main">Print Bridge</h4>
                                                <p className="text-[9px] font-medium text-text-muted">TechDine Print Server Only</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => setPrintBridgeEnabled(!isPrintBridgeEnabled)}
                                            className={`relative w-8 h-4 rounded-full transition-all cursor-pointer ${isPrintBridgeEnabled ? 'bg-amber-500' : 'bg-surface-light border border-border-subtle'}`}
                                        >
                                            <div className={`absolute top-[2px] transition-all size-3 rounded-full ${isPrintBridgeEnabled ? 'left-[1.1rem] bg-black' : 'left-[2px] bg-text-muted'}`} />
                                        </button>
                                    </div>

                                    {isPrintBridgeEnabled && (
                                        <div className="mt-3 space-y-3 animate-in slide-in-from-top-2 duration-200 w-full">
                                            <div className="flex items-center gap-2 w-full">
                                                <div className="flex-1 bg-surface-lighter rounded-lg border border-border-subtle px-3 py-1.5 flex items-center gap-2">
                                                    <Printer size={10} className="text-text-muted" />
                                                    <input
                                                        type="text"
                                                        value={tempPrintBridgeIp}
                                                        onChange={(e) => setTempPrintBridgeIp(e.target.value)}
                                                        className="bg-transparent border-none outline-none text-[10px] font-mono font-bold text-text-main w-full"
                                                        placeholder="Server IP (e.g. localhost)"
                                                    />
                                                    <button 
                                                        type="button"
                                                        onClick={() => {
                                                            const isLinked = isLocalServerOnline || isMongoOnline || isPrintBridgeOnline;
                                                            setQrMode(isLinked ? 'show' : 'scan');
                                                            setShowQrConnector(true);
                                                        }}
                                                        className="p-1.5 rounded-lg hover:bg-amber-500/10 text-text-muted hover:text-amber-500 transition-all cursor-pointer"
                                                        title="Connect via QR"
                                                    >
                                                        <QrCode size={14} />
                                                    </button>
                                                </div>
                                                <button
                                                    disabled={isValidatingPrintBridge}
                                                    onClick={async () => {
                                                        setIsValidatingPrintBridge(true);
                                                        const targetIp = tempPrintBridgeIp || 'localhost';
                                                        let checkUrl = `http://${targetIp}:3001/api/system/info`;
                                                        if (connectionMode === 'tunnel') {
                                                            const tunnelToUse = customTunnelUrl || activeTunnelUrl;
                                                            if (tunnelToUse) {
                                                                checkUrl = `${tunnelToUse}/api/system/info`;
                                                            }
                                                        }
                                                        try {
                                                            const res = await fetch(checkUrl, { signal: AbortSignal.timeout(5000) });
                                                            if (res.ok) {
                                                                setPrintBridgeIp(targetIp);
                                                                setPrintBridgeOnline(true);
                                                                addNotification({ 
                                                                    title: 'Print Bridge Linked', 
                                                                    message: `Connected to TechDine server at ${targetIp}. Go to Printer Config to scan & add printers.`, 
                                                                    type: 'success' 
                                                                });
                                                            } else {
                                                                throw new Error();
                                                            }
                                                        } catch (e) {
                                                            setPrintBridgeIp(targetIp);
                                                            setPrintBridgeOnline(false);
                                                            addNotification({ 
                                                                title: 'Print Bridge Failed', 
                                                                message: `Cannot reach print server. Ensure TechDine server is running.`, 
                                                                type: 'error' 
                                                            });
                                                        } finally {
                                                            setIsValidatingPrintBridge(false);
                                                        }
                                                    }}
                                                    title="Validate Print Bridge"
                                                    className={`px-3 py-1.5 bg-amber-500 text-black text-[9px] font-black uppercase rounded-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer ${isValidatingPrintBridge ? 'opacity-70' : ''}`}
                                                >
                                                    {isValidatingPrintBridge ? <RefreshCcw size={10} className="animate-spin" /> : null}
                                                    {isValidatingPrintBridge ? 'Checking...' : 'Link'}
                                                </button>
                                            </div>

                                            {/* Connection Mode Toggle for Print Bridge */}
                                            <div className="flex items-center justify-between border-t border-border-subtle/30 pt-3 w-full">
                                                <div>
                                                    <h5 className="text-[10px] font-black uppercase tracking-wider text-text-main flex items-center gap-1.5">
                                                        Connection Mode
                                                    </h5>
                                                    <p className="text-[8px] font-medium text-text-muted mt-0.5">
                                                        Choose Direct IP or Remote Tunnel
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setConnectionMode(connectionMode === 'tunnel' ? 'direct' : 'tunnel')}
                                                    className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer border flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] ${
                                                        connectionMode === 'tunnel'
                                                            ? 'bg-amber-500/20 text-amber-500 border-amber-500/30'
                                                            : 'bg-green-500/10 text-green-500 border-green-500/20'
                                                    }`}
                                                >
                                                    {connectionMode === 'tunnel' ? (
                                                        <>
                                                            <Cloud size={12} />
                                                            Remote Tunnel
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Zap size={12} />
                                                            Direct LAN
                                                        </>
                                                    )}
                                                </button>
                                            </div>

                                            {/* Remote Print Access Tunnel Override */}
                                            <div className="border-t border-border-subtle/50 pt-3 space-y-3 w-full">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <h5 className="text-[10px] font-black uppercase tracking-wider text-text-main flex items-center gap-1.5">
                                                            <Share2 size={12} className="text-amber-500" />
                                                            Remote Print Tunnel
                                                        </h5>
                                                        <p className="text-[8px] font-medium text-text-muted mt-0.5">Connect remotely solely for printing</p>
                                                    </div>
                                                </div>

                                                {/* Live Cloud URL Display */}
                                                {activeTunnelUrl && (
                                                    <div className="p-2.5 bg-surface-lighter rounded-xl border border-border-subtle flex items-center justify-between gap-4 text-[9px]">
                                                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                                                            <span className="font-bold text-text-muted uppercase text-[7px] tracking-widest">Active Cloud Tunnel URL:</span>
                                                            <a 
                                                                href={activeTunnelUrl} 
                                                                target="_blank" 
                                                                rel="noopener noreferrer" 
                                                                className="font-mono font-bold text-amber-500 hover:underline break-all"
                                                            >
                                                                {activeTunnelUrl}
                                                            </a>
                                                        </div>
                                                        <button 
                                                            type="button"
                                                            onClick={() => {
                                                                setConnectionMode('tunnel');
                                                                setQrMode('show');
                                                                setShowQrConnector(true);
                                                            }}
                                                            className="shrink-0 p-1.5 rounded-lg hover:bg-amber-500/10 text-text-muted hover:text-amber-500 transition-all cursor-pointer"
                                                            title="Show Tunnel QR"
                                                        >
                                                            <QrCode size={14} />
                                                        </button>
                                                    </div>
                                                )}

                                                {/* Manual Override Input */}
                                                <div className="space-y-1">
                                                    <label className="text-[8px] font-black text-text-muted uppercase tracking-wider">
                                                        Manual Tunnel Override (Optional)
                                                    </label>
                                                    <div className="bg-surface-lighter rounded-lg border border-border-subtle px-3 py-1.5 flex items-center gap-2">
                                                        <input
                                                            type="text"
                                                            value={customTunnelUrl}
                                                            onChange={(e) => {
                                                                setCustomTunnelUrl(e.target.value);
                                                                if (e.target.value.trim() === '') {
                                                                    localStorage.removeItem('techdine_custom_tunnel_url');
                                                                } else {
                                                                    localStorage.setItem('techdine_custom_tunnel_url', e.target.value.trim());
                                                                }
                                                            }}
                                                            className="bg-transparent border-none outline-none text-[10px] font-mono font-bold text-text-main w-full"
                                                            placeholder="https://your-tunnel.loca.lt"
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="pl-1">
                                                <p className="text-[7px] text-text-muted font-bold uppercase tracking-widest leading-relaxed">
                                                    Cloud data via Firebase • Printing via local TechDine server (Direct IP or Remote Tunnel).
                                                    No MongoDB needed — print bridge only.
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 4. Cloud Mode Fallback */}
                            {!features.lockProtocolMode && (
                                <div className={`p-3 rounded-2xl border transition-all ${!isLocalFirst ? 'bg-primary/5 border-primary/20' : 'bg-surface border-border-subtle'}`}>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className={`size-8 rounded-xl flex items-center justify-center ${!isLocalFirst ? 'bg-primary text-black' : 'bg-surface-light text-text-muted'}`}>
                                                <Cloud size={16} />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-1.5">
                                                    <h4 className="text-xs font-black uppercase tracking-tight text-text-main">Cloud-Direct</h4>
                                                </div>
                                                <p className="text-[9px] font-medium text-text-muted">Prefer Firebase Connection</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => handleModeToggle(!isLocalFirst)}
                                            className={`relative w-8 h-4 rounded-full transition-all cursor-pointer active:scale-95 ${!isLocalFirst ? 'bg-primary' : 'bg-surface-light border border-border-subtle'}`}
                                        >
                                            <div className={`absolute top-[2px] transition-all size-3 rounded-full ${!isLocalFirst ? 'left-[1.1rem] bg-black' : 'left-[2px] bg-text-muted'}`} />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Broadcast Tools (Only for Main Host) */}
                    {isElectron && (window as any).electronAPI?.isMainHost() && tempIp === 'localhost' && storeDetectedIps.length > 0 && (
                        <div className="pt-2 border-t border-border-subtle space-y-3">
                            <div className="px-2">
                                <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Local Server IP (Local Only)</span>
                            </div>
                            <div className="grid grid-cols-1 gap-2 max-h-[100px] overflow-y-auto no-scrollbar pr-1">
                                {storeDetectedIps.map((iface: { name: string, address: string }, idx: number) => (
                                    <button
                                        key={idx}
                                        disabled={isSyncingIp}
                                        onClick={async () => {
                                            try {
                                                setIsSyncingIp(true);
                                                // Secure Local-Only configuration (never broadcasted to Firebase Settings/IP)
                                                setBroadcastedIp(iface.address);
                                                setLastBroadcastTime(new Date().toLocaleTimeString());
                                                addNotification({ title: 'Local Bridge Active', message: `Local IP set to ${iface.address} (Not shared on cloud)`, type: 'success' });
                                            } catch (err) {
                                                console.error("Local IP setup fail:", err);
                                            } finally {
                                                setIsSyncingIp(false);
                                            }
                                        }}
                                        className="w-full flex items-center justify-between p-2.5 rounded-xl bg-surface border border-border-subtle hover:border-primary transition-all group"
                                    >
                                        <div className="flex items-center gap-2">
                                            <div className="size-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                                                <Wifi size={12} />
                                            </div>
                                            <div className="text-left">
                                                <p className="text-[9px] font-black text-text-main uppercase leading-none">{iface.name}</p>
                                                <p className="text-[8px] font-mono font-bold text-text-muted">{iface.address}</p>
                                            </div>
                                        </div>
                                        <Zap size={10} className="text-primary opacity-0 group-hover:opacity-100 transition-all" />
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Protocol Operations - THE SYNC BRAIN */}
                    {(isMongoLocalEnabled || isLocalServerEnabled || isSqliteLocalEnabled) && (
                        <div className="pt-2 border-t border-border-subtle space-y-3">
                            <div className="px-2 flex items-center justify-between">
                                <span className="text-[9px] font-black text-text-muted uppercase tracking-widest">Protocol Operations</span>
                            </div>

                            {features?.cloudBackup ? (
                                <div className="grid grid-cols-1 gap-2">
                                    <button
                                        disabled={isPerformingFullSync}
                                        onClick={() => setShowSyncSelector(true)}
                                        className={`w-full flex items-center justify-between p-3 rounded-2xl transition-all group border ${isPerformingFullSync
                                                ? 'bg-primary/10 border-primary/20 cursor-wait'
                                                : 'bg-surface-lighter border-border-subtle hover:border-primary/50'
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={`size-8 rounded-xl flex items-center justify-center transition-all ${isPerformingFullSync ? 'bg-primary text-black animate-spin' : 'bg-primary/10 text-primary'
                                                }`}>
                                                {isPerformingFullSync ? <RefreshCcw size={16} /> : <CloudDownload size={16} />}
                                            </div>
                                            <div className="text-left">
                                                <h4 className="text-xs font-black uppercase tracking-tight text-text-main">Push Cloud to Local</h4>
                                                <p className="text-[9px] font-medium text-text-muted">
                                                    {isPerformingFullSync ? `Step ${syncProgress.current + 1} of ${syncProgress.total}...` : 'Select collections to sync'}
                                                </p>
                                            </div>
                                        </div>
                                        <DatabaseBackup size={12} className="text-primary opacity-50" />
                                    </button>

                                    {features?.localServer && (
                                        <button
                                            type="button"
                                            onClick={() => setShowSyncViewer(true)}
                                            className="w-full flex items-center justify-between p-3 rounded-2xl transition-all group border bg-surface-lighter border-border-subtle hover:border-primary/50 cursor-pointer"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl flex items-center justify-center bg-primary/10 text-primary group-hover:bg-primary group-hover:text-black transition-all">
                                                    <Database size={16} />
                                                </div>
                                                <div className="text-left">
                                                    <h4 className="text-xs font-black uppercase tracking-tight text-text-main">Database Sync Viewer</h4>
                                                    <p className="text-[9px] font-medium text-text-muted">
                                                        Check total, synced & unsynced counts per collection
                                                    </p>
                                                </div>
                                            </div>
                                            <ArrowLeftRight size={12} className="text-primary opacity-50 group-hover:opacity-100 transition-all" />
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10 text-amber-500 text-[10px] font-black uppercase tracking-widest flex items-center gap-3 leading-normal">
                                    <Lock size={14} className="shrink-0 animate-pulse" />
                                    <span>Cloud Backup Protocol is disabled for this tenant. Contact administration to activate cloud mirroring.</span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Sync Selector Sub-Modal */}
                    {showSyncSelector && (
                        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
                            <div className="w-full max-w-sm bg-surface border border-border-subtle rounded-[2rem] shadow-[0_32px_128px_-32px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]">
                                {/* Header */}
                                <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between bg-surface-lighter/50">
                                    <div className="flex items-center gap-3">
                                        <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                                            <CloudDownload size={16} />
                                        </div>
                                        <div>
                                            <h3 className="text-[10px] font-black uppercase tracking-widest text-text-main">Cloud → Local Sync</h3>
                                            <p className="text-[8px] font-medium text-text-muted mt-0.5">Select collections to mirror</p>
                                        </div>
                                    </div>
                                    <button onClick={() => setShowSyncSelector(false)} className="p-1.5 hover:bg-surface-light rounded-full transition-colors text-text-muted hover:text-text-main cursor-pointer">
                                        <X size={14} />
                                    </button>
                                </div>

                                {/* Select All / Deselect All */}
                                <div className="px-5 py-2.5 flex items-center justify-between border-b border-border-subtle/50 bg-surface-lighter/30">
                                    <span className="text-[8px] font-black uppercase tracking-widest text-text-muted">
                                        {Object.values(selectedSyncItems).filter(Boolean).length} / {SYNC_ITEMS.length} selected
                                    </span>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => setSelectedSyncItems(Object.fromEntries(SYNC_ITEMS.map(i => [i.key, true])))}
                                            className="text-[8px] font-black uppercase text-primary hover:underline cursor-pointer"
                                        >All</button>
                                        <button
                                            onClick={() => setSelectedSyncItems(Object.fromEntries(SYNC_ITEMS.map(i => [i.key, false])))}
                                            className="text-[8px] font-black uppercase text-text-muted hover:text-text-main hover:underline cursor-pointer"
                                        >None</button>
                                    </div>
                                </div>

                                {/* Checklist */}
                                <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-1">
                                    {SYNC_ITEMS.map((item) => {
                                        const Icon = item.icon;
                                        const isSelected = selectedSyncItems[item.key];
                                        return (
                                            <button
                                                key={item.key}
                                                onClick={() => setSelectedSyncItems(prev => ({ ...prev, [item.key]: !prev[item.key] }))}
                                                className={`w-full flex items-center gap-3 p-2.5 rounded-xl border transition-all cursor-pointer group ${
                                                    isSelected
                                                        ? 'bg-primary/5 border-primary/20 hover:bg-primary/10'
                                                        : 'bg-surface border-border-subtle/50 hover:border-border-subtle'
                                                }`}
                                            >
                                                <div className={`size-7 rounded-lg flex items-center justify-center flex-shrink-0 transition-all ${
                                                    isSelected ? 'bg-primary text-black' : 'bg-surface-light text-text-muted'
                                                }`}>
                                                    {isSelected ? <Check size={14} strokeWidth={3} /> : <Icon size={14} />}
                                                </div>
                                                <span className={`text-[10px] font-bold uppercase tracking-wide ${
                                                    isSelected ? 'text-text-main' : 'text-text-muted'
                                                }`}>{item.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Sync Button */}
                                <div className="p-4 border-t border-border-subtle bg-surface-lighter/50">
                                    {isPerformingFullSync && (
                                        <div className="mb-3 space-y-1.5">
                                            <div className="flex justify-between items-center">
                                                <span className="text-[8px] font-black uppercase text-primary animate-pulse">{syncProgress.stage}</span>
                                                <span className="text-[8px] font-black text-text-muted">{syncProgress.current}/{syncProgress.total}</span>
                                            </div>
                                            <div className="w-full h-1 bg-surface-light rounded-full overflow-hidden">
                                                <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${syncProgress.total > 0 ? (syncProgress.current / syncProgress.total) * 100 : 0}%` }} />
                                            </div>
                                        </div>
                                    )}
                                    <button
                                        disabled={isPerformingFullSync || Object.values(selectedSyncItems).every(v => !v)}
                                        onClick={handleFullSync}
                                        className={`w-full py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                                            isPerformingFullSync
                                                ? 'bg-primary/30 text-primary cursor-wait'
                                                : Object.values(selectedSyncItems).every(v => !v)
                                                    ? 'bg-surface-light text-text-muted cursor-not-allowed'
                                                    : 'bg-primary text-black hover:scale-[1.02] active:scale-95 shadow-lg shadow-primary/20'
                                        }`}
                                    >
                                        {isPerformingFullSync ? 'Syncing...' : `Sync ${Object.values(selectedSyncItems).filter(Boolean).length} Collections`}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                    {/* 4. Reset to Cloud Mode (Proper OFF) */}
                    <div className="pt-2 border-t border-border-subtle">
                        <button
                            onClick={() => {
                                setLocalServerEnabled(false);
                                setMongoLocalEnabled(false);
                                handleModeToggle(false);
                                setLocalServerIp('');
                                setMongoIp('');
                                addNotification({
                                    title: 'Proper OFF',
                                    message: 'All local protocols disabled. System shifted to Pure Cloud Mode.',
                                    type: 'info'
                                });
                            }}
                            className="w-full flex items-center justify-between p-3 rounded-2xl bg-red-500/5 border border-red-500/10 hover:bg-red-500/10 transition-all group"
                        >
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded-xl bg-red-500/20 text-red-500 flex items-center justify-center">
                                    <Database size={16} />
                                </div>
                                <div className="text-left">
                                    <h4 className="text-xs font-black uppercase tracking-tight text-red-500">Reset to Cloud Only</h4>
                                    <p className="text-[9px] font-medium text-text-muted">Properly disable all local & hybrid modes</p>
                                </div>
                            </div>
                            <Zap size={10} className="text-red-500 opacity-50 group-hover:opacity-100 transition-all" />
                        </button>
                    </div>

                    {/* Navigate to Onboarding - Localhost Only */}
                    {isLocalhost && (
                        <div className="pt-2 border-t border-border-subtle">
                            <button
                                onClick={() => {
                                    onClose();
                                    window.location.href = '/onboarding';
                                }}
                                className="w-full flex items-center justify-between p-3 rounded-2xl bg-primary/5 border border-primary/10 hover:bg-primary/10 transition-all group cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="size-8 rounded-xl bg-primary/20 text-primary flex items-center justify-center">
                                        <Navigation size={16} />
                                    </div>
                                    <div className="text-left">
                                        <h4 className="text-xs font-black uppercase tracking-tight text-primary">Go to Onboarding</h4>
                                        <p className="text-[9px] font-medium text-text-muted">Re-run initial setup wizard (Dev Only)</p>
                                    </div>
                                </div>
                                <Zap size={10} className="text-primary opacity-50 group-hover:opacity-100 transition-all" />
                            </button>
                        </div>
                    )}
                </div>


                {/* Action Footer */}
                <div className="p-6 bg-surface-lighter/50 border-t border-border-subtle flex gap-3">
                    <button
                        onClick={onClose}
                        className="flex-1 py-3.5 rounded-2xl bg-surface-light border border-border-subtle text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-main transition-all"
                    >
                        Discard
                    </button>
                    <button
                        onClick={() => {
                            setLocalServerIp(tempIp);
                            setMongoIp(tempMongoIp || 'localhost');
                            setShowQrConnector(false);
                            onClose();
                        }}
                        className="flex-[1.5] py-3.5 rounded-2xl bg-primary text-black text-[10px] font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20"
                    >
                        Establish Link
                    </button>
                </div>
            </div>

            {/* QR Connector Overlay */}
            {showQrConnector && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-in fade-in duration-300">
                    <div className="w-full max-w-sm bg-surface border border-border-subtle rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                        <div className="p-6 border-b border-border-subtle flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                                    <ScanLine size={18} />
                                </div>
                                <h4 className="text-[10px] font-black uppercase tracking-widest">QR Connector</h4>
                            </div>
                            <button 
                                onClick={() => {
                                    setShowQrConnector(false);
                                }} 
                                className="p-2 hover:bg-surface-light rounded-full text-text-muted cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="p-8">
                            {/* Mode Switcher */}
                            <div className="flex bg-surface-light p-1 rounded-2xl mb-8">
                                <button
                                    onClick={() => setQrMode('show')}
                                    className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${qrMode === 'show' ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'} `}
                                >
                                    My QR
                                </button>
                                <button
                                    onClick={() => setQrMode('scan')}
                                    className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${qrMode === 'scan' ? 'bg-primary text-black' : 'text-text-muted hover:text-text-main'} `}
                                >
                                    Scan QR
                                </button>
                            </div>

                            <div className="flex flex-col items-center justify-center min-h-[300px]">
                                {qrMode === 'show' ? (
                                    <div className="space-y-6 text-center w-full">
                                        {/* IP Dropdown */}
                                        {hostIps.length > 1 && (
                                            <div className="space-y-2 mb-4 animate-in fade-in slide-in-from-top-2">
                                                <label className="text-[8px] font-black text-text-muted uppercase tracking-widest">Select Network Interface</label>
                                                <select 
                                                    value={selectedQrIp}
                                                    onChange={(e) => {
                                                        setSelectedQrIp(e.target.value);
                                                        localStorage.setItem('last_selected_qr_ip', e.target.value);
                                                    }}
                                                    className="w-full bg-surface-light border border-border-subtle rounded-xl px-4 py-2 text-[10px] font-bold text-text-main focus:outline-none focus:border-primary appearance-none cursor-pointer"
                                                >
                                                    {hostIps.map(ip => (
                                                        <option key={ip.address} value={ip.address}>{ip.name}: {ip.address}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}

                                        <div className="p-6 bg-white rounded-3xl inline-block shadow-xl border-4 border-primary/20">
                                            <QRCodeCanvas 
                                                value={connectionMode === 'tunnel' ? (activeTunnelUrl || 'no-tunnel') : (selectedQrIp || 'localhost')} 
                                                size={180}
                                                level="H"
                                                fgColor="#000000"
                                                includeMargin={true}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-xs font-black text-text-main uppercase tracking-tight">
                                                {connectionMode === 'tunnel' ? 'Active Remote Tunnel QR' : 'Active QR Protocol'}
                                            </p>
                                            <p className="text-[12px] font-mono font-black text-primary tracking-wider break-all px-4">
                                                {connectionMode === 'tunnel' ? (activeTunnelUrl || 'No Tunnel Online') : (selectedQrIp || 'localhost')}
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="w-full aspect-square bg-black rounded-3xl overflow-hidden relative border-2 border-primary/40 shadow-2xl group">
                                        <div className="absolute inset-0 z-10 flex items-center justify-center">
                                            <div className="size-48 border-2 border-primary/50 rounded-3xl relative">
                                                <div className="absolute -top-1 -left-1 size-6 border-t-4 border-l-4 border-primary rounded-tl-lg" />
                                                <div className="absolute -top-1 -right-1 size-6 border-t-4 border-r-4 border-primary rounded-tr-lg" />
                                                <div className="absolute -bottom-1 -left-1 size-6 border-b-4 border-l-4 border-primary rounded-bl-lg" />
                                                <div className="absolute -bottom-1 -right-1 size-6 border-b-4 border-r-4 border-primary rounded-br-lg" />
                                                
                                                {/* Scanning Animation Line */}
                                                <div className="absolute left-0 right-0 h-[2px] bg-primary shadow-[0_0_15px_rgba(var(--brand-primary),0.8)] animate-scan-line top-0" />
                                            </div>
                                        </div>
                                        <QrScanner 
                                            onScan={(result) => {
                                                setTempMongoIp(result);
                                                setTempIp(result);
                                                setTempPrintBridgeIp(result);
                                                setShowQrConnector(false);
                                                addNotification({ title: 'QR Linked', message: `Target IP: ${result}`, type: 'success' });
                                            }} 
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="p-6 bg-surface-light/50 text-center">
                            <p className="text-[9px] text-text-muted font-medium uppercase tracking-widest">
                                {qrMode === 'show' ? 'Scan this from another device to connect' : 'Scan a machine QR to link protocols'}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Sync Viewer Sub-Modal */}
            <LocalServerSyncModal
                isOpen={showSyncViewer}
                onClose={() => setShowSyncViewer(false)}
                activeBranchId={activeBranchId}
            />

            {/* Restore Confirmation Modal */}
            <ConfirmationModal
                 isOpen={showRestoreConfirm}
                 onClose={() => {
                     setShowRestoreConfirm(false);
                     setRestoreFile(null);
                     if (restoreFileInputRef.current) {
                         restoreFileInputRef.current.value = '';
                     }
                 }}
                 onConfirm={handleConfirmRestore}
                 title="Restore SQLite Database?"
                 message="Are you sure you want to restore the SQLite database? This will overwrite all your current local data and reload the application."
                 confirmText={isRestoring ? "Restoring..." : "Restore"}
                 variant="danger"
             />

             {/* Local Server SQLite Restore Confirmation Modal */}
             <ConfirmationModal
                  isOpen={showLocalServerRestoreConfirm}
                  onClose={() => {
                      setShowLocalServerRestoreConfirm(false);
                      setLocalServerRestoreFile(null);
                      if (localServerRestoreFileInputRef.current) {
                          localServerRestoreFileInputRef.current.value = '';
                      }
                  }}
                  onConfirm={handleLocalServerConfirmRestore}
                  title="Restore SQLite Database on Local Server?"
                  message="Are you sure you want to restore the SQLite database ON THE LOCAL SERVER? This will overwrite all data on the server with this backup file."
                  confirmText={isLocalServerRestoring ? "Restoring..." : "Restore Server DB"}
                  variant="danger"
                  isLoading={isLocalServerRestoring}
              />

            {/* Cloud Restore Confirmation Modal */}
            <ConfirmationModal
                 isOpen={!!confirmRestoreRecord}
                 onClose={() => {
                     setConfirmRestoreRecord(null);
                 }}
                 onConfirm={handleConfirmCloudRestore}
                 title="Restore from Cloud Backup?"
                 message={`Are you sure you want to restore the SQLite database from the cloud backup '${confirmRestoreRecord?.fileName}'? This will overwrite all your current local data and reload the application.`}
                 confirmText={isRestoring ? "Restoring..." : "Restore"}
                 variant="danger"
             />

            {/* Clear SQLite Database Confirmation Modal (Two-Step) */}
            <ConfirmationModal
                 isOpen={showClearDbConfirm}
                 onClose={() => {
                     setShowClearDbConfirm(false);
                 }}
                 onConfirm={handleClearSqliteDatabase}
                 title="⚠️ Clear SQLite Database?"
                 message="This will permanently DELETE ALL DATA from every table in the local SQLite database. Orders, inventory, products — everything will be wiped. This action cannot be undone. Are you absolutely sure?"
                 confirmText={isClearingDb ? "Clearing..." : "Yes, Wipe Everything"}
                 variant="danger"
                 isLoading={isClearingDb}
             />

            {/* SQLite Backup/Share Options Modal */}
            {showSqliteBackupOptions && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="w-full max-w-sm bg-surface border border-border-subtle rounded-[2rem] shadow-[0_32px_96px_-16px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col">
                        
                        {/* Header */}
                        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between bg-surface-lighter/50">
                            <div className="flex items-center gap-2">
                                <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                                    <DatabaseBackup size={16} />
                                </div>
                                <div>
                                    <h4 className="text-xs font-black uppercase tracking-wider text-text-main">Database Backup</h4>
                                    <p className="text-[8px] font-medium text-text-muted mt-0.5">Select export format or destination</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowSqliteBackupOptions(false)}
                                className="p-1.5 hover:bg-surface-light rounded-full transition-colors text-text-muted hover:text-text-main"
                            >
                                <X size={14} />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="p-5 space-y-3">
                            {/* Option 1: Direct Download */}
                            <button
                                type="button"
                                disabled={backupLoadingState !== null}
                                onClick={async () => {
                                    setBackupLoadingState('download');
                                    try {
                                        const { sqliteService } = await import('../../services/sqliteService');
                                        await sqliteService.initialize();
                                        await sqliteService.downloadDatabaseOnly();
                                        addNotification({
                                            title: 'Database Downloaded ✅',
                                            message: 'SQLite database backup (.db) successfully saved.',
                                            type: 'success'
                                        });
                                        setShowSqliteBackupOptions(false);
                                    } catch (err: any) {
                                        addNotification({
                                            title: 'Download Failed ❌',
                                            message: err.message || 'Could not download database.',
                                            type: 'error'
                                        });
                                    } finally {
                                        setBackupLoadingState(null);
                                    }
                                }}
                                className="w-full flex items-center justify-between p-3.5 rounded-xl border border-border-subtle bg-surface-lighter hover:bg-primary/5 hover:border-primary/30 transition-all text-left group disabled:opacity-50 cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                        {backupLoadingState === 'download' ? (
                                            <RefreshCcw size={14} className="animate-spin" />
                                        ) : (
                                            <CloudDownload size={14} />
                                        )}
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-text-main uppercase leading-none">Download File</p>
                                        <p className="text-[8px] text-text-muted mt-1">Save SQLite (.db) file directly to local storage</p>
                                    </div>
                                </div>
                            </button>

                            {/* Option 2: Native Share */}
                            <button
                                type="button"
                                disabled={backupLoadingState !== null}
                                onClick={async () => {
                                    setBackupLoadingState('share');
                                    try {
                                        const { sqliteService } = await import('../../services/sqliteService');
                                        await sqliteService.initialize();
                                        await sqliteService.shareDatabaseOnly();
                                        addNotification({
                                            title: 'Database Shared ✅',
                                            message: 'SQLite database backup shared successfully.',
                                            type: 'success'
                                        });
                                        setShowSqliteBackupOptions(false);
                                    } catch (err: any) {
                                        if (err.message === "Share operation was cancelled.") {
                                            addNotification({
                                                title: 'Share Cancelled ℹ️',
                                                message: 'Backup share operation was aborted by the user.',
                                                type: 'info'
                                            });
                                        } else {
                                            addNotification({
                                                title: 'Share Failed ❌',
                                                message: err.message || 'Could not share database.',
                                                type: 'error'
                                            });
                                        }
                                    } finally {
                                        setBackupLoadingState(null);
                                    }
                                }}
                                className="w-full flex items-center justify-between p-3.5 rounded-xl border border-border-subtle bg-surface-lighter hover:bg-primary/5 hover:border-primary/30 transition-all text-left group disabled:opacity-50 cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                        {backupLoadingState === 'share' ? (
                                            <RefreshCcw size={14} className="animate-spin" />
                                        ) : (
                                            <Share2 size={14} />
                                        )}
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-text-main uppercase leading-none">Share / Export</p>
                                        <p className="text-[8px] text-text-muted mt-1">Export file to WhatsApp, Google Drive, Dropbox, etc.</p>
                                    </div>
                                </div>
                            </button>

                            {/* Option 3: Flowsaas Backup */}
                            {features?.cloudBackupStorage ? (
                                <button
                                    type="button"
                                    disabled={isPerformingCloudBackup}
                                    onClick={handleCloudBackup}
                                    className="w-full flex items-center justify-between p-3.5 rounded-xl border border-border-subtle bg-surface-lighter hover:bg-primary/5 hover:border-primary/30 transition-all text-left group disabled:opacity-50 cursor-pointer"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                            {isPerformingCloudBackup ? (
                                                <RefreshCcw size={14} className="animate-spin" />
                                            ) : (
                                                <Cloud size={14} />
                                            )}
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-text-main uppercase leading-none">Flowsaas Backup</p>
                                            <p className="text-[8px] text-text-muted mt-1">Upload database backup file to cloud storage</p>
                                        </div>
                                    </div>
                                    <Zap size={10} className="text-primary opacity-50 group-hover:opacity-100 transition-all" />
                                </button>
                            ) : (
                                <div className="w-full flex items-center justify-between p-3.5 rounded-xl border border-border-subtle bg-surface-lighter opacity-45 text-left select-none">
                                    <div className="flex items-center gap-3">
                                        <div className="size-9 rounded-lg bg-text-muted/10 text-text-muted flex items-center justify-center shrink-0">
                                            <Lock size={14} />
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-text-muted uppercase leading-none">Flowsaas Backup</p>
                                            <p className="text-[8px] text-text-muted mt-1">Cloud Backup (Plan Upgrade Required)</p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Recent Cloud Backups List */}
                            {features?.cloudBackupStorage && (
                                <div className="mt-4 pt-4 border-t border-border-subtle space-y-2">
                                    <h5 className="text-[9px] font-black text-text-muted uppercase tracking-widest px-1">Recent Cloud Backups</h5>
                                    
                                    {isLoadingCloudBackups ? (
                                        <div className="py-6 flex flex-col items-center justify-center gap-2 text-text-muted">
                                            <RefreshCcw size={16} className="animate-spin text-primary" />
                                            <span className="text-[8px] font-black uppercase tracking-wider">Syncing backups list...</span>
                                        </div>
                                    ) : cloudBackups.length === 0 ? (
                                        <div className="py-6 text-center text-text-muted">
                                            <Cloud size={18} className="mx-auto mb-1.5 opacity-30" />
                                            <span className="text-[8px] font-black uppercase tracking-wider block">No backups stored in cloud</span>
                                        </div>
                                    ) : (
                                        <div className="space-y-1.5 max-h-[160px] overflow-y-auto custom-scrollbar pr-1">
                                            {cloudBackups.map((rec) => {
                                                const sizeKB = (rec.fileSize / 1024).toFixed(1);
                                                let formattedDate = 'Pending...';
                                                if (rec.createdAt) {
                                                    const d = rec.createdAt.toDate();
                                                    const pad = (n: number) => String(n).padStart(2, '0');
                                                    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                                                    formattedDate = `${pad(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
                                                }
                                                return (
                                                    <div key={rec.id} className="flex items-center justify-between p-2.5 rounded-xl bg-surface-lighter/60 border border-border-subtle/50 text-[9px] font-semibold text-text-main hover:border-border-subtle transition-all">
                                                        <div className="space-y-0.5 max-w-[65%]">
                                                            <p className="font-bold text-text-main truncate uppercase tracking-tight">{rec.fileName}</p>
                                                            <div className="flex items-center gap-1.5 text-[8px] text-text-muted font-medium">
                                                                <span>{formattedDate}</span>
                                                                <span className="size-1 rounded-full bg-border-subtle" />
                                                                <span>{sizeKB} KB</span>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            disabled={isRestoring}
                                                            onClick={() => setConfirmRestoreRecord(rec)}
                                                            className="px-2.5 py-1 bg-primary/10 hover:bg-primary/25 border border-primary/20 text-primary text-[8px] font-black uppercase rounded-md transition-all cursor-pointer hover:scale-105 active:scale-95 shrink-0"
                                                        >
                                                            Restore
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                    </div>
                </div>
            )}
        </div>
    );
}

// Separate Scan Component to handle lifecycle using raw Html5Qrcode
function QrScanner({ onScan }: { onScan: (result: string) => void }) {
    const hasScanned = useRef(false);
    const scannerRef = useRef<Html5Qrcode | null>(null);
    // Store the actual MediaStream so we can kill tracks even after DOM removal
    const streamRef = useRef<MediaStream | null>(null);

    useEffect(() => {
        let isMounted = true;
        const html5QrCode = new Html5Qrcode("qr-reader");
        scannerRef.current = html5QrCode;
        const config = { fps: 10, qrbox: { width: 250, height: 250 } };

        const startScanner = async () => {
            try {
                await html5QrCode.start(
                    { facingMode: "environment" },
                    config,
                    (decodedText) => {
                        if (!hasScanned.current) {
                            hasScanned.current = true;
                            // Kill camera FIRST, then notify parent
                            killAllCameraTracks();
                            if (scannerRef.current?.isScanning) {
                                scannerRef.current.stop().catch(() => {});
                            }
                            onScan(decodedText);
                        }
                    },
                    () => {} // Ignore scan errors
                );

                // Capture the MediaStream reference from the video element
                if (isMounted) {
                    const video = document.querySelector('#qr-reader video') as HTMLVideoElement;
                    if (video?.srcObject instanceof MediaStream) {
                        streamRef.current = video.srcObject;
                    }
                }
            } catch (err) {
                console.error("Camera start failed", err);
            }
        };

        startScanner();

        return () => {
            isMounted = false;

            // 1. Stop the library scanner
            const inst = scannerRef.current;
            if (inst) {
                try {
                    if (inst.isScanning) {
                        inst.stop().catch(() => {});
                    }
                } catch (_) {}
            }
            scannerRef.current = null;

            // 2. Kill the stored MediaStream tracks directly (does NOT need DOM)
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => {
                    track.stop();
                });
                streamRef.current = null;
            }

            // 3. Sweep any remaining video elements as a safety net
            killAllCameraTracks();
        };
    }, []);

    return <div id="qr-reader" className="w-full h-full object-cover" />;
}