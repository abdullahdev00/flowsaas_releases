import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { doc, getDoc, setDoc, addDoc, serverTimestamp, collection, getDocs, onSnapshot, DocumentSnapshot, runTransaction, Transaction, query, where, limit } from 'firebase/firestore';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { hashSecurityPin } from '../utils/security';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { useNotificationStore } from '../store/useNotificationStore';
import {
    BellRing,
    BellOff,
    Save,
    Info,
    Wallet,
    Truck,
    Banknote, // Trivial update to refresh linting
    Shield,
    Diamond,
    History as HistoryIcon,
    Hash,
    RefreshCw,
    Calendar,
    Copy,
    CheckCircle2,
    AlertCircle,
    ChefHat,
    LayoutGrid,
    Building2,
    Network,
    Laptop,
    Search,
    Signal,
    Globe,
    Database,
    Monitor,
    Loader2,
    Cloud,
    Store
} from 'lucide-react';
import KitchenSections from '../components/settings/KitchenSections';
import { VideoIconButton } from '../components/common/VideoIconButton';

import ResetCounterModal from '../components/settings/ResetCounterModal';
import BusinessDateModal from '../components/settings/BusinessDateModal';
import BrandingSettings from '../components/settings/BrandingSettings';
import type { BrandingConfig } from '../components/settings/BrandingSettings';
import { FeatureToggle, useConfig, type Features } from '../context/ConfigContext';
import type { Branch } from '../types/branch';
import OperationalProtocol from '../components/settings/OperationalProtocol';
import DispatchProtocol from '../components/settings/DispatchProtocol';
import MaintenanceProtocol from '../components/settings/MaintenanceProtocol';


interface DaySchedule {
    isOpen: boolean;
    openingTime: string;
    closingTime: string;
}

interface RestaurantSettings {
    id?: string;
    businessId?: string;
    // General Info
    restaurantName: string;
    address: string;
    phone: string;
    phone2?: string;
    email: string;

    // Tax & Charges
    taxEnabled: boolean;
    taxPercentage: number;
    serviceChargeEnabled: boolean;
    serviceChargePercentage: number;
    deliveryCharges: number;
    packagingCharges: number;

    // Delivery Settings
    freeDeliveryMinOrder: number;
    minimumOrderAmount: number;
    requireLocationGPS: boolean;

    // Global Operating Hours
    isOpen: boolean;
    orderCutoffMinutes: number; // Minutes before closing time to stop accepting orders

    // Detailed Operating Days
    operatingDays: {
        monday: DaySchedule;
        tuesday: DaySchedule;
        wednesday: DaySchedule;
        thursday: DaySchedule;
        friday: DaySchedule;
        saturday: DaySchedule;
        sunday: DaySchedule;
    };

    // Order Methods & Payments
    orderMethods: {
        delivery: boolean;
        pickup: boolean;
        dineIn: boolean;
        counter: boolean;
    };
    paymentTiming: {
        delivery: 'before' | 'after';
        pickup: 'before' | 'after';
        dineIn: 'before' | 'after';
        counter: 'before' | 'after';
    };
    orderVerification: {
        delivery: boolean;
        pickup: boolean;
        dineIn: boolean;
        counter: boolean;
        staff: boolean;
    };
    defaultOrderStatus: string;
    promoAttemptsLimit: number;

    // VIP Protocol
    vipThresholdSpend: number;
    vipThresholdOrders: number;

    // Dispatch Protocol
    dispatchSettings: {
        assignmentMode: 'admin' | 'rider';
        maxActiveOrders: number;
    };

    businessDate: string;
    businessDateMode?: 'manual' | 'auto';
    businessDateResetTime?: string;
    maintenancePin?: string;
    updatedAt?: any;
}

const DEFAULT_SCHEDULE: DaySchedule = {
    isOpen: true,
    openingTime: '12:00',
    closingTime: '00:00'
};

// Receipt Settings moved to ReceiptArchitecture page


const INITIAL_SETTINGS: RestaurantSettings = {
    restaurantName: 'Restaurant Name',
    address: 'City, Country',
    phone: '+92 000 0000000',
    phone2: '',
    email: 'contact@restaurant.com',
    taxEnabled: true,
    taxPercentage: 5,
    serviceChargeEnabled: false,
    serviceChargePercentage: 0,
    deliveryCharges: 150,
    packagingCharges: 0,
    freeDeliveryMinOrder: 2000,
    minimumOrderAmount: 500,
    requireLocationGPS: false,
    isOpen: true,
    orderCutoffMinutes: 30,
    operatingDays: {
        monday: { ...DEFAULT_SCHEDULE },
        tuesday: { ...DEFAULT_SCHEDULE },
        wednesday: { ...DEFAULT_SCHEDULE },
        thursday: { ...DEFAULT_SCHEDULE },
        friday: { ...DEFAULT_SCHEDULE },
        saturday: { ...DEFAULT_SCHEDULE },
        sunday: { ...DEFAULT_SCHEDULE }
    },
    orderMethods: {
        delivery: true,
        pickup: true,
        dineIn: true,
        counter: true
    },
    paymentTiming: {
        delivery: 'after',
        pickup: 'after',
        dineIn: 'after',
        counter: 'after'
    },
    orderVerification: {
        delivery: false,
        pickup: false,
        dineIn: false,
        counter: true,
        staff: false
    },
    defaultOrderStatus: 'pending',
    promoAttemptsLimit: 5,
    vipThresholdSpend: 5000,
    vipThresholdOrders: 10,
    dispatchSettings: {
        assignmentMode: 'rider',
        maxActiveOrders: 3
    },
    businessDate: new Date().toISOString().split('T')[0],
    businessDateMode: 'manual',
    businessDateResetTime: '07:00',
    maintenancePin: '1234'
};

const SETTINGS_LS_KEY = 'restaurant_settings_cache';



const DAYS_LIST = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;


function BranchCounterCard({ branch, isActive, onReset, isSelectedView }: { branch: Branch, isActive: boolean, onReset: () => void, isSelectedView?: boolean }) {
    const [count, setCount] = useState<number | null>(null);
    const [offlineCount, setOfflineCount] = useState<number | null>(null);
    const [isSyncing, setIsSyncing] = useState(false);
    const { isServerOnline, localServerIp } = useLocalServerStore();

    useEffect(() => {
        const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled } = useLocalServerStore.getState();
        let unsubscribe: (() => void) | undefined;
        let pollInterval: ReturnType<typeof setInterval> | undefined;

        if (isSqliteLocalEnabled) {
            // ⚡ LOCAL-FIRST SQLITE: Fetch counter from local SQLite
            const fetchSqliteCounter = async () => {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT data FROM counters WHERE id = ?', [branch.id]);
                    if (rows.length > 0) {
                        const data = JSON.parse(rows[0].data);
                        setCount(data.lastOrderNumber || 0);
                    } else {
                        setCount(0);
                    }
                } catch { /* retry next poll */ }
            };
            fetchSqliteCounter();
            pollInterval = setInterval(fetchSqliteCounter, 5000);
        } else if (isMongoLocalEnabled) {
            // ⚡ LOCAL-FIRST: Fetch counter from local MongoDB
            const fetchLocal = async () => {
                try {
                    const res = await fetch(`${localServerUrl}/api/orders/counter/current?branchId=${branch.id}`);
                    const data = await res.json();
                    if (data.success) setCount(data.orderNumber || 0);
                } catch { /* retry next poll */ }
            };
            fetchLocal();
            pollInterval = setInterval(fetchLocal, 5000);
        } else {
            // ☁️ FIREBASE PATH
            const counterRef = doc(db, 'branch_counters', branch.id);
            unsubscribe = onSnapshot(counterRef, (snap: DocumentSnapshot) => {
                if (snap.exists()) {
                    setCount(snap.data().lastOrderNumber || 0);
                } else {
                    setCount(0);
                }
            }, (err: Error) => {
                useNotificationStore.getState().addNotification({
                    type: 'error',
                    title: 'Counter Sync Error',
                    message: `Error listening to counter for branch ${branch.id}: ${err.message}`,
                    persistent: true
                });
            });
        }

        return () => {
            if (unsubscribe) unsubscribe();
            if (pollInterval) clearInterval(pollInterval);
        };
    }, [branch.id]);


    const fetchOfflineCounter = async () => {
        if (!isServerOnline || !localServerIp) return;
        try {
            const res = await fetch(`http://${localServerIp}:3001/api/orders/counter/current?branchId=${branch.id}`);
            if (res.ok) {
                const data = await res.json();
                if (data.success) {
                    setOfflineCount(data.orderNumber);
                }
            }
        } catch (err) {
            // Persistent error not needed here as it's an interval check
        }
    };

    useEffect(() => {
        if (isServerOnline && localServerIp) {
            fetchOfflineCounter();
            const interval = setInterval(fetchOfflineCounter, 4000); 
            return () => clearInterval(interval);
        } else {
            setOfflineCount(null);
        }
    }, [isServerOnline, localServerIp, branch.id]);

    const handleManualSync = async (forcePushToCloud: boolean = false) => {
        if (!isServerOnline || !localServerIp || count === null) return;
        setIsSyncing(true);
        try {
            // CASE A: IF LOCAL IS AHEAD OR EXPLICIT PUSH -> PUSH LOCAL TO CLOUD
            if (forcePushToCloud || (offlineCount !== null && offlineCount > count)) {
                const targetVal = offlineCount || 0;
                const counterRef = doc(db, 'branch_counters', branch.id);
                
                await runTransaction(db, async (transaction: Transaction) => {
                    const snap = await transaction.get(counterRef);
                    const currentCloud = snap.exists() ? (snap.data().lastOrderNumber || 0) : 0;
                    
                    if (targetVal > currentCloud) {
                        transaction.set(counterRef, {
                            lastOrderNumber: targetVal,
                            updatedAt: serverTimestamp()
                        }, { merge: true });
                    }
                });
                useNotificationStore.getState().addNotification({
                    type: 'success',
                    title: 'Sync Success',
                    message: `Pushed local counter (${targetVal}) to cloud for ${branch.name}.`
                });
            } 
            
            // CASE B: ALWAYS PULL CLOUD TO LOCAL (Ensure PouchDB is updated or verified)
            // If local was already ahead, this confirms it on the local server side
            const res = await fetch(`http://${localServerIp}:3001/api/orders/counter/sync`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    branchId: branch.id, 
                    lastOrderNumber: count 
                })
            });

            if (res.ok) {
                await fetchOfflineCounter();
                setTimeout(() => setIsSyncing(false), 800);
            } else {
                setIsSyncing(false);
            }
        } catch (err) {
            useNotificationStore.getState().addNotification({
                type: 'error',
                title: 'Manual Sync Failed',
                message: 'Failed to synchronize counters. Check server connection.',
                persistent: true
            });
            setIsSyncing(false);
        }
    };

    return (
        <div className={`p-4 rounded-2xl border transition-all flex flex-col gap-3 ${
            isActive || isSelectedView ? 'bg-primary/5 border-primary/30 shadow-lg shadow-primary/5' : 'bg-surface-light border-border-subtle'
        }`}>
            <div className="flex items-center justify-between">
                <div className="flex flex-col gap-0.5">
                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest truncate max-w-[120px]">
                        {branch.name}
                    </span>
                    {branch.businessDate && (
                        <div className="flex items-center gap-1 opacity-60">
                            <Calendar size={8} className="text-primary" />
                            <span className="text-[8px] font-bold text-text-muted uppercase tracking-tighter">
                                {branch.businessDate}
                            </span>
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    {isServerOnline && (
                        <button
                            onClick={() => handleManualSync()}
                            disabled={isSyncing || count === null}
                            className={`p-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-center ${
                                isSyncing 
                                ? 'bg-primary/10 border-primary/30 text-primary animate-pulse' 
                                : (offlineCount !== null && offlineCount !== count)
                                  ? 'bg-orange-500/10 border-orange-500/30 text-orange-500 hover:bg-orange-500/20'
                                  : 'bg-surface border-border-subtle text-text-muted hover:border-primary/50 hover:text-primary active:scale-95'
                            }`}
                            title={offlineCount !== null && offlineCount > (count || 0) ? "Push Local to Cloud" : "Pull Cloud to Local"}
                        >
                            {isSyncing ? <Loader2 size={10} className="animate-spin" /> : <RefreshCw size={10} />}
                        </button>
                    )}
                    {(isActive || isSelectedView) && <div className="text-[8px] font-black text-primary uppercase bg-primary/10 px-1.5 py-0.5 rounded-full">Active</div>}
                </div>
            </div>
            <div className="flex items-center justify-between">
                <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                        <span className="text-2xl font-black text-text-main leading-none">
                            {count === null ? '...' : String(count).padStart(3, '0')}
                        </span>
                        <span className="text-[8px] font-black uppercase tracking-widest text-text-muted bg-surface py-0.5 px-2 rounded-sm border border-border-subtle">Cloud Sync</span>
                    </div>
                    {offlineCount !== null && (
                        <div className="flex items-center gap-2">
                            <span className="text-2xl font-black text-green-500 leading-none">
                                {String(offlineCount).padStart(3, '0')}
                            </span>
                            <span className="text-[8px] font-black uppercase tracking-widest text-green-500 bg-green-500/10 py-0.5 px-2 rounded-sm border border-green-500/20">Local Server</span>
                        </div>
                    )}
                </div>
                <button
                    onClick={onReset}
                    className="p-2 text-text-muted hover:text-red-500 transition-all cursor-pointer group/brreset self-center"
                    title={`Reset ${branch.name} Counter`}
                >
                    <RefreshCw size={14} className="group-hover/brreset:rotate-180 transition-transform duration-500" />
                </button>
            </div>
        </div>
    );
}

export default function Settings() {
    const { role, activeBranchId, businessId } = useAuth();
    const { branding: globalBranding, features: globalFeatures } = useConfig();
    const { 
        isLocalFirst: storeIsLocalFirst, 
        localServerIp: storeLocalServerIp, 
        autoDiscover: storeAutoDiscover,
        setLocalFirst: setStoreLocalFirst,
        setLocalServerIp: setStoreLocalServerIp,
        setAutoDiscover: setStoreAutoDiscover,
        deviceRole: storeDeviceRole,
        setDeviceRole: setStoreDeviceRole,
        isSqliteLocalEnabled,
        isMongoLocalEnabled
    } = useLocalServerStore();

    const [features, setFeatures] = useState<Features>(globalFeatures);
    const [settings, setSettings] = useState<RestaurantSettings>(() => {
        // Try local cache first
        const cache = localStorage.getItem(SETTINGS_LS_KEY);
        let parsed = INITIAL_SETTINGS;
        if (cache) {
            try {
                const raw = JSON.parse(cache);
                if (raw && typeof raw === 'object') {
                    parsed = { ...INITIAL_SETTINGS, ...raw };
                }
            } catch (e) {
                console.error("Failed to parse settings cache", e);
            }
        }
        if (!parsed.operatingDays) {
            parsed.operatingDays = { ...INITIAL_SETTINGS.operatingDays };
        }
        return parsed;
    });

    const [branding, setBranding] = useState<BrandingConfig>(globalBranding);

    // State management


    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');

    // Modal states
    const [showSaveConfirm, setShowSaveConfirm] = useState(false);
    const [showStatusConfirm, setShowStatusConfirm] = useState(false);
    const [showCounterResetConfirm, setShowCounterResetConfirm] = useState(false);
    const [showBusinessDateModal, setShowBusinessDateModal] = useState(false);
    const [tempStatusToggle, setTempStatusToggle] = useState(false);
    const [currentCounter, setCurrentCounter] = useState<number>(0);
    const [isSyncing, setIsSyncing] = useState(false);
    const { isServerOnline, localServerIp, autoSync, setAutoSync } = useLocalServerStore();
    const [branches, setBranches] = useState<Branch[]>([]);
    const [isResetting, setIsResetting] = useState(false);
    const [maintenancePin, setMaintenancePin] = useState('');
    const [branchToReset, setBranchToReset] = useState<{ id: string; name: string } | null>(null);

    const getTenantOrLegacyRef = async (collectionName: string, legacyPath: [string, string]) => {
        if (businessId) {
            const q = query(
                collection(db, collectionName),
                where('businessId', '==', businessId),
                limit(1)
            );
            const snap = await getDocs(q);
            if (!snap.empty) {
                return doc(db, collectionName, snap.docs[0].id);
            } else {
                const newRef = doc(collection(db, collectionName));
                await setDoc(newRef, { businessId });
                return newRef;
            }
        }
        return doc(db, legacyPath[0], legacyPath[1]);
    };

    const handleCloudToLocalManualSync = async (days: number = 1) => {
        if (!isServerOnline || !localServerIp || !activeBranchId || activeBranchId === 'all') {
            setMessage('Server is offline or no branch selected.');
            return;
        }

        setIsSyncing(true);
        setMessage(`Fetching last ${days} day(s) of orders from cloud...`);
        
        try {
            // 1. Query Firestore for recent branch orders
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            if (days > 1) today.setDate(today.getDate() - (days - 1));
            
            const q = query(
                collection(db, 'orders'),
                where('branchId', '==', activeBranchId),
                where('createdAt', '>=', today.toISOString()),
                limit(1000)
            );
            
            const snap = await getDocs(q);
            const orders = snap.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));
            
            if (orders.length === 0) {
                setMessage('No cloud orders found for this period.');
                setIsSyncing(false);
                return;
            }

            // 2. Push to local in batch
            const res = await fetch(`http://${localServerIp}:3001/api/orders/cloud-sync-batch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orders })
            });

            if (res.ok) {
                await res.json();
                setMessage(`✅ Imported ${orders.length} orders from Cloud.`);
            } else {
                setMessage('❌ Cloud import failed on local server.');
            }
        } catch (err: any) {
            useNotificationStore.getState().addNotification({
                type: 'error',
                title: 'Cloud Import Error',
                message: 'Error importing orders: ' + err.message,
                persistent: true
            });
        } finally {
            setIsSyncing(false);
            setTimeout(() => setMessage(''), 5000);
        }
    };
    const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);

    const getFeatureValue = (key: keyof Features): boolean => {
        if (selectedBranch) {
            return !!(selectedBranch.features as Record<string, unknown>)?.[key];
        }
        return !!features[key];
    };

    const handleFeatureChange = (key: keyof Features, value: boolean) => {
        if (selectedBranch) {
            setSelectedBranch(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    features: {
                        ...(prev.features || {}),
                        [key]: value
                    }
                };
            });
        } else {
            setFeatures(prev => ({
                ...prev,
                [key]: value
            }));
        }
    };

    const activeBranchName: string = activeBranchId === 'all'
        ? 'Global'
        : branches.find(b => b.id === activeBranchId)?.name || (activeBranchId ?? 'Global');

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                let fetchedData: RestaurantSettings | null = null;
                const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore.getState();
                
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT data FROM restaurantsettings');
                    const allSettings = rows.map((r: any) => JSON.parse(r.data));
                    fetchedData = businessId
                        ? allSettings.find((s: any) => s.id === businessId) || allSettings.find((s: any) => s.businessId === businessId) || allSettings[0]
                        : allSettings[0];
                    
                    if (fetchedData && activeBranchId && activeBranchId !== 'all') {
                        // Merge branch overrides from local SQLite
                        try {
                            const bRows = await sqliteService.query('SELECT data FROM branches WHERE id = ?', [activeBranchId]);
                            if (bRows.length > 0) {
                                const branchData = JSON.parse(bRows[0].data);
                                fetchedData = {
                                    ...fetchedData,
                                    businessDate: branchData.businessDate || fetchedData.businessDate
                                };
                            }
                        } catch (e) {
                            console.error("Failed to fetch branch data from sqlite:", e);
                        }
                    }
                } else if (isMongoLocalEnabled) {
                    // Fetch settings from local MongoDB API or Tauri native mongoService
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    let allSettings: any[] = [];
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        allSettings = await mongoService.find('restaurantsettings').catch(() => []);
                    } else {
                        const res = await fetch(`${localServerUrl}/api/restaurant_settings`);
                        if (res.ok) {
                            const json = await res.json();
                            allSettings = json.data || [];
                        }
                    }
                    fetchedData = businessId
                        ? allSettings.find((s: any) => s.id === businessId) || allSettings.find((s: any) => s.businessId === businessId) || allSettings[0]
                        : allSettings[0];

                    if (fetchedData && activeBranchId && activeBranchId !== 'all') {
                        // Merge branch overrides from local MongoDB API or Tauri native mongoService
                        try {
                            let branchData: any = null;
                            if (isTauri) {
                                const { mongoService } = await import('../services/mongoService');
                                const bList = await mongoService.find('branches').catch(() => []);
                                branchData = bList.find((b: any) => b.id === activeBranchId);
                            } else {
                                const resBranch = await fetch(`${localServerUrl}/api/branches/${activeBranchId}`);
                                if (resBranch.ok) {
                                    const jsonBranch = await resBranch.json();
                                    branchData = jsonBranch.data || jsonBranch;
                                }
                            }
                            if (branchData) {
                                fetchedData = {
                                    ...fetchedData,
                                    businessDate: branchData.businessDate || fetchedData.businessDate
                                };
                            }
                        } catch (e) {
                            console.error("Failed to fetch branch data from local mongo:", e);
                        }
                    }
                } else if (businessId) {
                    const q = query(
                        collection(db, 'restaurantSettings'),
                        where('businessId', '==', businessId),
                        limit(1)
                    );
                    const snap = await getDocs(q);
                    if (!snap.empty) {
                        fetchedData = snap.docs[0].data() as RestaurantSettings;
                    }
                }
                
                if (!fetchedData && !isSqliteLocalEnabled && !isMongoLocalEnabled) {
                    const docRef = doc(db, 'settings', 'restaurant');
                    const docSnap = await getDoc(docRef);
                    if (docSnap.exists()) {
                        fetchedData = docSnap.data() as RestaurantSettings;
                    }
                }

                if (fetchedData) {
                    // If we have an active branch, merge its specific settings (non-sqlite and non-mongo only, already merged above)
                    if (!isSqliteLocalEnabled && !isMongoLocalEnabled && activeBranchId && activeBranchId !== 'all') {
                        const branchRef = doc(db, 'branches', activeBranchId);
                        const branchSnap = await getDoc(branchRef);
                        if (branchSnap.exists()) {
                            const branchData = branchSnap.data() as Branch;
                            fetchedData = {
                                ...fetchedData,
                                // Override with branch specific date if it exists
                                businessDate: branchData.businessDate || fetchedData.businessDate
                            };
                        }
                    }
                    setSettings(prev => {
                        const merged = { ...prev, ...fetchedData };
                        if (!merged.operatingDays) {
                            merged.operatingDays = prev.operatingDays || { ...INITIAL_SETTINGS.operatingDays };
                        } else {
                            merged.operatingDays = {
                                ...INITIAL_SETTINGS.operatingDays,
                                ...merged.operatingDays
                            };
                        }
                        return merged;
                    });
                    if (fetchedData.maintenancePin) {
                        setMaintenancePin(fetchedData.maintenancePin);
                    }
                    localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(fetchedData));
                }
            } catch (err) {
                // Background fetch error - silent or low impact
            } finally {
                setLoading(false);
            }
        };

        const fetchSecurity = async () => {
            if (role !== 'superadmin') return;
            try {
                const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore.getState();

                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT data FROM securityconfigs');
                    const allSec = rows.map((r: any) => JSON.parse(r.data));
                    const sec = businessId
                        ? allSec.find((s: any) => s.businessId === businessId) || allSec[0]
                        : allSec[0];
                    if (sec) {
                        setMaintenancePin('');
                    }
                    return;
                } else if (isMongoLocalEnabled) {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    let allSec: any[] = [];
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        allSec = await mongoService.find('securityconfigs').catch(() => []);
                    } else {
                        const res = await fetch(`${localServerUrl}/api/security_configs`);
                        if (res.ok) {
                            const json = await res.json();
                            allSec = json.data || [];
                        }
                    }
                    const sec = businessId
                        ? allSec.find((s: any) => s.businessId === businessId) || allSec[0]
                        : allSec[0];
                    if (sec) {
                        setMaintenancePin('');
                    }
                    return;
                }

                if (!businessId) return;
                
                const q = query(
                    collection(db, 'securityConfigs'),
                    where('businessId', '==', businessId),
                    limit(1)
                );
                const querySnap = await getDocs(q);
                
                if (!querySnap.empty) {
                    setMaintenancePin('');
                } else {
                    const secSnap = await getDoc(doc(db, 'settings', 'security'));
                    if (secSnap.exists()) {
                        setMaintenancePin('');
                    }
                }
            } catch (err) {
                useNotificationStore.getState().addNotification({ title: 'Error', message: 'Error fetching security.', type: 'error' });
            }
        };

        const fetchBranding = async () => {
            try {
                let brandingData = null;
                const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore.getState();
                
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT data FROM clientconfigs');
                    const configs = rows.map((r: any) => JSON.parse(r.data));
                    const clientConfig = businessId
                        ? configs.find((c: any) => c.businessId === businessId) || configs[0]
                        : configs[0];
                    if (clientConfig && clientConfig.branding) {
                        brandingData = clientConfig.branding;
                    }
                } else if (isMongoLocalEnabled) {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    let configs: any[] = [];
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        configs = await mongoService.find('clientconfigs').catch(() => []);
                    } else {
                        const res = await fetch(`${localServerUrl}/api/client_configs`);
                        if (res.ok) {
                            const json = await res.json();
                            configs = json.data || [];
                        }
                    }
                    const clientConfig = businessId
                        ? configs.find((c: any) => c.businessId === businessId) || configs[0]
                        : configs[0];
                    if (clientConfig && clientConfig.branding) {
                        brandingData = clientConfig.branding;
                    }
                } else if (businessId) {
                    const q = query(
                        collection(db, 'clientConfigs'),
                        where('businessId', '==', businessId),
                        limit(1)
                    );
                    const snap = await getDocs(q);
                    if (!snap.empty) {
                        brandingData = snap.docs[0].data().branding;
                    }
                }
                
                if (!brandingData && !isSqliteLocalEnabled && !isMongoLocalEnabled) {
                    const docRef = doc(db, 'settings', 'config');
                    const docSnap = await getDoc(docRef);
                    if (docSnap.exists() && docSnap.data().branding) {
                        brandingData = docSnap.data().branding;
                    }
                }
                
                if (brandingData) {
                    setBranding(brandingData);
                }
            } catch (err) {
                useNotificationStore.getState().addNotification({ title: 'Error', message: 'Error fetching branding.', type: 'error' });
            }
        };

        const fetchBranches = async () => {
            try {
                let branchesData: Branch[] = [];
                const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore.getState();
                
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT id, data FROM branches');
                    branchesData = rows.map((r: any) => ({
                        id: r.id,
                        ...JSON.parse(r.data)
                    })) as Branch[];
                } else if (isMongoLocalEnabled) {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        branchesData = await mongoService.find('branches').catch(() => []);
                    } else {
                        const res = await fetch(`${localServerUrl}/api/branches`);
                        if (res.ok) {
                            const json = await res.json();
                            branchesData = json.data || [];
                        }
                    }
                } else {
                    const querySnapshot = await getDocs(collection(db, 'branches'));
                    branchesData = querySnapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    })) as Branch[];
                }
                
                setBranches(branchesData);

                // Update selectedBranch locally if applicable
                if (activeBranchId && activeBranchId !== 'all') {
                    const activeBranch = branchesData.find(b => b.id === activeBranchId);
                    if (activeBranch) {
                        setSelectedBranch(activeBranch);
                        // Sync branch IP to local server store as per "location change = IP change" rule
                        if (activeBranch.ipAddress) {
                            useLocalServerStore.getState().setLocalServerIp(activeBranch.ipAddress);
                        }
                    }
                } else {
                    setSelectedBranch(null);
                }
            } catch (err) {
                useNotificationStore.getState().addNotification({ title: 'Error', message: 'Error fetching branches.', type: 'error' });
            }
        };

        fetchSettings();
        fetchSecurity();
        fetchBranding();
        fetchBranches();
    }, [activeBranchId, isSqliteLocalEnabled, isMongoLocalEnabled]);

    useEffect(() => {
        const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore.getState();
        let unsubscribe: (() => void) | undefined;
        let pollInterval: ReturnType<typeof setInterval> | undefined;

        // ⚡ LOCAL-FIRST SQLITE
        if (isSqliteLocalEnabled) {
            const fetchSqliteCounter = async () => {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();

                    if (activeBranchId === 'all') {
                        let total = 0;
                        for (const b of branches) {
                            const rows = await sqliteService.query('SELECT data FROM counters WHERE id = ?', [b.id]);
                            if (rows.length > 0) {
                                const data = JSON.parse(rows[0].data);
                                total += (data.lastOrderNumber || 0);
                            }
                        }
                        setCurrentCounter(total);
                    } else if (activeBranchId) {
                        const rows = await sqliteService.query('SELECT data FROM counters WHERE id = ?', [activeBranchId]);
                        if (rows.length > 0) {
                            const data = JSON.parse(rows[0].data);
                            setCurrentCounter(data.lastOrderNumber || 0);
                        } else {
                            setCurrentCounter(0);
                        }
                    } else {
                        setCurrentCounter(0);
                    }
                } catch {
                    // Silently fail
                }
            };
            fetchSqliteCounter();
            pollInterval = setInterval(fetchSqliteCounter, 5000); // Poll every 5s
        }
        // ⚡ LOCAL-FIRST MONGO: When Mongo mode is ON, fetch counter from local API
        else if (isMongoLocalEnabled) {
            const fetchLocalCounter = async () => {
                try {
                    if (activeBranchId === 'all') {
                        // Sum all branch counters
                        let total = 0;
                        for (const b of branches) {
                            const res = await fetch(`${localServerUrl}/api/orders/counter/current?branchId=${b.id}`);
                            const data = await res.json();
                            if (data.success) total += (data.orderNumber || 0);
                        }
                        setCurrentCounter(total);
                    } else if (activeBranchId) {
                        const res = await fetch(`${localServerUrl}/api/orders/counter/current?branchId=${activeBranchId}`);
                        const data = await res.json();
                        if (data.success) {
                            setCurrentCounter(data.orderNumber || 0);
                        }
                    } else {
                        setCurrentCounter(0);
                    }
                } catch {
                    // Silently fail — will retry on next poll
                }
            };
            fetchLocalCounter();
            pollInterval = setInterval(fetchLocalCounter, 10000); // Poll every 10s
        } else {
            // ☁️ FIREBASE PATH: Use real-time listeners
            if (activeBranchId === 'all') {
                const countersCol = collection(db, 'branch_counters');
                unsubscribe = onSnapshot(countersCol, (snapshot) => {
                    let total = 0;
                    snapshot.forEach(doc => {
                        total += (doc.data().lastOrderNumber || 0);
                    });
                    setCurrentCounter(total);
                }, (_err) => {
                    useNotificationStore.getState().addNotification({ title: 'Error', message: 'Error listening to branch counters.', type: 'error' });
                });
            } else if (activeBranchId) {
                const counterRef = doc(db, 'branch_counters', activeBranchId);
                unsubscribe = onSnapshot(counterRef, (snap) => {
                    if (snap.exists()) {
                        setCurrentCounter(snap.data().lastOrderNumber || 0);
                    } else {
                        setCurrentCounter(0);
                    }
                }, (_err) => {
                    useNotificationStore.getState().addNotification({ title: 'Error', message: 'Error listening to branch counter.', type: 'error' });
                });
            } else {
                setCurrentCounter(0);
            }
        }

        return () => {
            if (unsubscribe) unsubscribe();
            if (pollInterval) clearInterval(pollInterval);
        };
    }, [activeBranchId, branches, isSqliteLocalEnabled]);



    const handleResetCounterFor = async (branchId?: string, branchName?: string) => {
        setIsResetting(true);
        try {
            const targetBranchId = branchId || activeBranchId;
            const isAllBranches = targetBranchId === 'all';
            
            // 1. Determine targets
            const targetIds = isAllBranches 
                ? branches.map(b => b.id)
                : (targetBranchId && targetBranchId !== 'all' ? [targetBranchId] : []);

            const nowIso = new Date().toISOString();
            const { isMongoLocalEnabled, localServerUrl, localServerIp, isServerOnline, isSqliteLocalEnabled } = useLocalServerStore.getState();

            // ⚡ SQLite LOCAL-FIRST: Reset counter locally
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();
                const now = new Date().toISOString();
                const syncStatus = 'pending';

                for (const id of targetIds) {
                    const counterData = {
                        lastOrderNumber: 0,
                        lastResetAt: now,
                        localSessionStartDate: nowIso
                    };
                    await sqliteService.run(
                        'INSERT INTO counters (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [id, JSON.stringify(counterData), now, syncStatus]
                    );
                }
            }
            // ⚡ LOCAL-FIRST: When Mongo mode is ON, reset via local API only
            else if (isMongoLocalEnabled) {
                for (const id of targetIds) {
                    await fetch(`${localServerUrl}/api/orders/counter/reset`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ branchId: id })
                    });
                }
            } else {
                // ☁️ FIREBASE PATH
                for (const id of targetIds) {
                    const counterRef = doc(db, 'branch_counters', id);
                    await setDoc(counterRef, { 
                        lastOrderNumber: 0, 
                        lastResetAt: serverTimestamp(),
                        localSessionStartDate: nowIso,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                }

                // Also reset local server counter if online (background sync)
                if (isServerOnline && localServerIp) {
                    for (const id of targetIds) {
                        try {
                            await fetch(`http://${localServerIp}:3001/api/orders/counter/reset`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ branchId: id })
                            });
                        } catch (_) { /* sync later */ }
                    }
                }
            }

            if (isAllBranches || targetBranchId === activeBranchId) {
                setCurrentCounter(0);
            }

            // Reset LocalStorage fallback counters
            for (const id of targetIds) {
                localStorage.setItem(`pos_local_counter_${id}`, '0');
            }
            if (isAllBranches) {
                localStorage.setItem('pos_local_counter', '0');
            }

            setMessage(`${isAllBranches ? 'All branches counters' : (branchName || 'Order sequence')} have been reset successfully!`);
            setTimeout(() => setMessage(''), 3000);
            setShowCounterResetConfirm(false);
        } catch (err: any) {
            useNotificationStore.getState().addNotification({
                type: 'error',
                title: 'Reset Failed',
                message: 'Counter reset failed: ' + err.message,
                persistent: true
            });
        } finally {
            setIsResetting(false);
        }
    };


    const performSave = async () => {
        setSaving(true);
        setMessage('');
        setShowSaveConfirm(false);
        try {
            const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled } = useLocalServerStore.getState();

            // ⚡ SQLITE LOCAL-FIRST: When SQLite mode is ON, write to SQLite database
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                const docId = businessId || 'default';
                const now = new Date().toISOString();
                const syncStatus = 'pending';

                // 1. Restaurant Settings
                const settingsPayload = {
                    ...settings,
                    maintenancePin: maintenancePin,
                    businessId,
                    updatedAt: now
                };
                await sqliteService.run(
                    'INSERT INTO restaurantsettings (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [docId, JSON.stringify(settingsPayload), now, syncStatus]
                );

                // Delete duplicate/legacy rows (e.g. 'restaurant' or the Firestore ID if it differs from businessId)
                if (businessId) {
                    try {
                        await sqliteService.run(
                            'DELETE FROM restaurantsettings WHERE id = ? OR (id = ? AND id != ?)',
                            ['restaurant', settings.id, businessId]
                        );
                    } catch (e) {
                        console.error("Failed to clean up legacy restaurant settings in sqlite:", e);
                    }
                }

                // 2. Branch overrides
                if (activeBranchId && activeBranchId !== 'all' && selectedBranch) {
                    const branchUpdateRaw: Record<string, unknown> = {
                        name: selectedBranch.name,
                        address: selectedBranch.address,
                        phone: selectedBranch.phone,
                        phone2: selectedBranch.phone2 || '',
                        ipAddress: selectedBranch.ipAddress || '',
                        taxEnabled: selectedBranch.taxEnabled,
                        taxPercentage: selectedBranch.taxPercentage,
                        serviceChargeEnabled: selectedBranch.serviceChargeEnabled,
                        serviceChargePercentage: selectedBranch.serviceChargePercentage,
                        deliveryCharges: selectedBranch.deliveryCharges,
                        packagingCharges: selectedBranch.packagingCharges,
                        freeDeliveryMinOrder: selectedBranch.freeDeliveryMinOrder,
                        minimumOrderAmount: selectedBranch.minimumOrderAmount,
                        requireLocationGPS: selectedBranch.requireLocationGPS,
                        orderCutoffMinutes: selectedBranch.orderCutoffMinutes,
                        operatingDays: selectedBranch.operatingDays,
                        orderMethods: selectedBranch.orderMethods,
                        paymentTiming: selectedBranch.paymentTiming,
                        orderVerification: selectedBranch.orderVerification,
                        dispatchSettings: selectedBranch.dispatchSettings,
                        isLocalFirst: selectedBranch.isLocalFirst,
                        autoDiscover: selectedBranch.autoDiscover,
                        taxConfig: selectedBranch.taxConfig,
                        isOpen: selectedBranch.isOpen,
                        businessDate: settings.businessDate,
                        businessDateMode: selectedBranch.businessDateMode,
                        businessDateResetTime: selectedBranch.businessDateResetTime,
                        features: selectedBranch.features,
                        updatedAt: now
                    };
                    const branchUpdate = Object.fromEntries(
                        Object.entries(branchUpdateRaw).filter(([_, v]) => v !== undefined)
                    );
                    await sqliteService.run(
                        'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [activeBranchId, JSON.stringify(branchUpdate), now, syncStatus]
                    );
                    setBranches(prev => prev.map(b => b.id === activeBranchId ? { ...b, ...branchUpdate } as Branch : b));
                }

                // 3. Security PIN
                if (maintenancePin && role === 'superadmin' && businessId) {
                    const hashedPin = await hashSecurityPin(maintenancePin);
                    const securityPayload = {
                        id: docId,
                        businessId,
                        pin: hashedPin,
                        isHashed: true,
                        updatedAt: now
                    };
                    await sqliteService.run(
                        'INSERT INTO securityconfigs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [docId, JSON.stringify(securityPayload), now, syncStatus]
                    );
                }

                // 4. Client Config (branding + features)
                const configPayload = {
                    id: docId,
                    businessId,
                    branding: { ...globalBranding, ...branding, restaurantName: settings.restaurantName },
                    features: { ...globalFeatures, ...features },
                    updatedAt: now,
                };
                await sqliteService.run(
                    'INSERT INTO clientconfigs (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [docId, JSON.stringify(configPayload), now, syncStatus]
                );

                useNotificationStore.getState().addNotification({
                    type: 'success',
                    title: 'Settings Saved (SQLite)',
                    message: 'All settings saved to local SQLite database.'
                });
                setSaving(false);
                return;
            }

            // ⚡ LOCAL-FIRST: When Mongo mode is ON, write ONLY to local MongoDB (fast path)
            if (isMongoLocalEnabled) {
                try {
                    const docId = businessId || 'default';
                    const now = new Date().toISOString();
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);

                    // 1. Restaurant Settings → local
                    const settingsPayload = {
                        ...settings,
                        maintenancePin: maintenancePin,
                        businessId,
                        updatedAt: now,
                        id: docId
                    };
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        await mongoService.updateOne('restaurantsettings', { id: docId }, settingsPayload, true);
                    } else {
                        await fetch(`${localServerUrl}/api/restaurant_settings/${docId}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(settingsPayload),
                        });
                    }

                    // 2. Branch overrides → local
                    if (activeBranchId && activeBranchId !== 'all' && selectedBranch) {
                        const branchUpdateRaw: Record<string, unknown> = {
                            name: selectedBranch.name,
                            address: selectedBranch.address,
                            phone: selectedBranch.phone,
                            phone2: selectedBranch.phone2 || '',
                            ipAddress: selectedBranch.ipAddress || '',
                            taxEnabled: selectedBranch.taxEnabled,
                            taxPercentage: selectedBranch.taxPercentage,
                            serviceChargeEnabled: selectedBranch.serviceChargeEnabled,
                            serviceChargePercentage: selectedBranch.serviceChargePercentage,
                            deliveryCharges: selectedBranch.deliveryCharges,
                            packagingCharges: selectedBranch.packagingCharges,
                            freeDeliveryMinOrder: selectedBranch.freeDeliveryMinOrder,
                            minimumOrderAmount: selectedBranch.minimumOrderAmount,
                            requireLocationGPS: selectedBranch.requireLocationGPS,
                            orderCutoffMinutes: selectedBranch.orderCutoffMinutes,
                            operatingDays: selectedBranch.operatingDays,
                            orderMethods: selectedBranch.orderMethods,
                            paymentTiming: selectedBranch.paymentTiming,
                            orderVerification: selectedBranch.orderVerification,
                            dispatchSettings: selectedBranch.dispatchSettings,
                            isLocalFirst: selectedBranch.isLocalFirst,
                            autoDiscover: selectedBranch.autoDiscover,
                            taxConfig: selectedBranch.taxConfig,
                            isOpen: selectedBranch.isOpen,
                            businessDate: settings.businessDate,
                            businessDateMode: selectedBranch.businessDateMode,
                            businessDateResetTime: selectedBranch.businessDateResetTime,
                            features: selectedBranch.features,
                            updatedAt: now,
                            id: activeBranchId
                        };
                        const branchUpdate = Object.fromEntries(
                            Object.entries(branchUpdateRaw).filter(([_, v]) => v !== undefined)
                        );
                        if (isTauri) {
                            const { mongoService } = await import('../services/mongoService');
                            await mongoService.updateOne('branches', { id: activeBranchId }, branchUpdate, true);
                        } else {
                            await fetch(`${localServerUrl}/api/branches/${activeBranchId}`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(branchUpdate),
                            });
                        }
                        setBranches(prev => prev.map(b => b.id === activeBranchId ? { ...b, ...branchUpdate } as Branch : b));
                    }

                    // 3. Security PIN → local
                    if (maintenancePin && role === 'superadmin' && businessId) {
                        const hashedPin = await hashSecurityPin(maintenancePin);
                        const secData = { id: docId, businessId, pin: hashedPin, isHashed: true, updatedAt: now };
                        if (isTauri) {
                            const { mongoService } = await import('../services/mongoService');
                            await mongoService.updateOne('securityconfigs', { id: docId }, secData, true);
                        } else {
                            await fetch(`${localServerUrl}/api/security_configs/${docId}`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(secData),
                            });
                        }
                    }

                    // 4. Client Config (branding + features) → local
                    const clientConfigData = {
                        id: docId,
                        businessId,
                        branding: { ...globalBranding, ...branding, restaurantName: settings.restaurantName },
                        features: { ...globalFeatures, ...features },
                        updatedAt: now,
                    };
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        await mongoService.updateOne('clientconfigs', { id: docId }, clientConfigData, true);
                    } else {
                        await fetch(`${localServerUrl}/api/client_configs/${docId}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(clientConfigData),
                        });
                    }

                    useNotificationStore.getState().addNotification({
                        type: 'success',
                        title: 'Settings Saved',
                        message: 'All settings saved to local server.'
                    });
                    setSaving(false);
                    return; // ⚡ Done — skip Firebase
                } catch (localErr) {
                    console.warn('⚠️ Local save failed, falling back to Firebase', localErr);
                    // Fall through to Firebase below
                }
            }

            // ☁️ FIREBASE PATH (when Mongo mode is OFF, or local write failed)
            const settingsToSave = {
                ...settings,
                maintenancePin: maintenancePin,
                updatedAt: serverTimestamp()
            };

            // Resolve businessId using fallback businesses collection if context businessId is falsy
            let resolvedBusinessId = businessId;
            if (!resolvedBusinessId) {
                try {
                    const busSnap = await getDocs(collection(db, 'businesses'));
                    if (!busSnap.empty) {
                        resolvedBusinessId = busSnap.docs[0].id;
                    }
                } catch (err) {
                    console.error("Error querying businesses collection fallback:", err);
                }
            }

            // 1. Save Global Settings
            if (resolvedBusinessId) {
                const q = query(
                    collection(db, 'restaurantSettings'),
                    where('businessId', '==', resolvedBusinessId),
                    limit(1)
                );
                const snap = await getDocs(q);
                let restaurantRef;
                if (!snap.empty) {
                    restaurantRef = doc(db, 'restaurantSettings', snap.docs[0].id);
                } else {
                    restaurantRef = doc(collection(db, 'restaurantSettings'));
                    await setDoc(restaurantRef, { businessId: resolvedBusinessId });
                }
                await setDoc(restaurantRef, settingsToSave, { merge: true });
            }


            // 2. If a specific branch is selected, save branch-specific overrides
            if (activeBranchId && activeBranchId !== 'all' && selectedBranch) {
                const branchRef = doc(db, 'branches', activeBranchId);
                const branchUpdateRaw: Partial<Branch> = {
                    name: selectedBranch.name,
                    address: selectedBranch.address,
                    phone: selectedBranch.phone,
                    phone2: selectedBranch.phone2 || '',
                    ipAddress: selectedBranch.ipAddress || '',
                    taxEnabled: selectedBranch.taxEnabled,
                    taxPercentage: selectedBranch.taxPercentage,
                    serviceChargeEnabled: selectedBranch.serviceChargeEnabled,
                    serviceChargePercentage: selectedBranch.serviceChargePercentage,
                    deliveryCharges: selectedBranch.deliveryCharges,
                    packagingCharges: selectedBranch.packagingCharges,
                    freeDeliveryMinOrder: selectedBranch.freeDeliveryMinOrder,
                    minimumOrderAmount: selectedBranch.minimumOrderAmount,
                    requireLocationGPS: selectedBranch.requireLocationGPS,
                    orderCutoffMinutes: selectedBranch.orderCutoffMinutes,
                    operatingDays: selectedBranch.operatingDays,
                    orderMethods: selectedBranch.orderMethods,
                    paymentTiming: selectedBranch.paymentTiming,
                    orderVerification: selectedBranch.orderVerification,
                    dispatchSettings: selectedBranch.dispatchSettings,
                    isLocalFirst: selectedBranch.isLocalFirst,
                    autoDiscover: selectedBranch.autoDiscover,
                    taxConfig: selectedBranch.taxConfig,
                    isOpen: selectedBranch.isOpen,
                    businessDate: settings.businessDate,
                    businessDateMode: selectedBranch.businessDateMode,
                    businessDateResetTime: selectedBranch.businessDateResetTime,
                    features: selectedBranch.features,
                    updatedAt: serverTimestamp() as any
                };

                const branchUpdate = Object.fromEntries(
                    Object.entries(branchUpdateRaw).filter(([_, v]) => v !== undefined)
                ) as Partial<Branch>;

                await setDoc(branchRef, branchUpdate, { merge: true });
                setBranches(prev => prev.map(b => b.id === activeBranchId ? { ...b, ...branchUpdate } : b));
            }

            // Save PIN to private document - HASHED (Superadmin Only)
            if (maintenancePin && role === 'superadmin') {
                const hashedPin = await hashSecurityPin(maintenancePin);
                const securityData = {
                    pin: hashedPin,
                    updatedAt: serverTimestamp(),
                    isHashed: true
                };

                if (resolvedBusinessId) {
                    const q = query(
                        collection(db, 'securityConfigs'),
                        where('businessId', '==', resolvedBusinessId),
                        limit(1)
                    );
                    const qSnap = await getDocs(q);

                    const securityTenantData = {
                        ...securityData,
                        businessId: resolvedBusinessId
                    };

                    if (!qSnap.empty) {
                        await setDoc(doc(db, 'securityConfigs', qSnap.docs[0].id), securityTenantData, { merge: true });
                    } else {
                        await addDoc(collection(db, 'securityConfigs'), securityTenantData);
                    }
                }

            }

            // Save Branding to config - Preserve logoUrl while updating color & name
            const configData = {
                branding: {
                    ...globalBranding,
                    ...branding,
                    restaurantName: settings.restaurantName
                },
                features: {
                    ...globalFeatures,
                    ...features
                },
                updatedAt: serverTimestamp()
            };

            if (resolvedBusinessId) {
                const q = query(
                    collection(db, 'clientConfigs'),
                    where('businessId', '==', resolvedBusinessId),
                    limit(1)
                );
                const snap = await getDocs(q);
                let configRef;
                if (!snap.empty) {
                    configRef = doc(db, 'clientConfigs', snap.docs[0].id);
                } else {
                    configRef = doc(collection(db, 'clientConfigs'));
                    await setDoc(configRef, { businessId: resolvedBusinessId });
                }
                await setDoc(configRef, configData, { merge: true });
            }


            useNotificationStore.getState().addNotification({
                type: 'success',
                title: 'Settings Saved',
                message: 'All configuration changes have been synced successfully.'
            });
        } catch (err) {
            useNotificationStore.getState().addNotification({
                type: 'error',
                title: 'Save Failed',
                message: 'Critical error while saving settings to cloud.',
                persistent: true
            });
        } finally {
            setSaving(false);
        }
    };


    const confirmStatusToggle = async () => {
        const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled } = useLocalServerStore.getState();

        if (selectedBranch) {
            const updatedBranch = { ...selectedBranch, isOpen: tempStatusToggle };
            setSelectedBranch(updatedBranch);
            setShowStatusConfirm(false);

            try {
                setSaving(true);

                // ⚡ LOCAL-FIRST SQLITE
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const now = new Date().toISOString();
                    const syncStatus = 'pending';
                    const branchUpdate = {
                        ...selectedBranch,
                        isOpen: tempStatusToggle,
                        updatedAt: now
                    };
                    await sqliteService.run(
                        'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [selectedBranch.id, JSON.stringify(branchUpdate), now, syncStatus]
                    );
                }
                // ⚡ LOCAL-FIRST MONGO
                else if (isMongoLocalEnabled) {
                    await fetch(`${localServerUrl}/api/branches/${selectedBranch.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: selectedBranch.id, isOpen: tempStatusToggle, updatedAt: new Date().toISOString() }),
                    });
                } else {
                    const branchRef = doc(db, 'branches', selectedBranch.id);
                    await setDoc(branchRef, { 
                        isOpen: tempStatusToggle,
                        updatedAt: serverTimestamp() 
                    }, { merge: true });
                }

                setBranches(prev => prev.map(b => b.id === selectedBranch.id ? { ...b, isOpen: tempStatusToggle } : b));
                setMessage(`${selectedBranch.name} is now ${tempStatusToggle ? 'OPEN' : 'CLOSED'}`);
                setTimeout(() => setMessage(''), 3000);
            } catch (err) {
                useNotificationStore.getState().addNotification({
                    type: 'error',
                    title: 'Status Update Failed',
                    message: 'Could not update branch operational status.',
                    persistent: true
                });
            } finally {
                setSaving(false);
            }
        } else {
            const newSettings = { ...settings, isOpen: tempStatusToggle };
            setSettings(newSettings);
            setShowStatusConfirm(false);

            try {
                setSaving(true);

                // ⚡ LOCAL-FIRST SQLITE
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const now = new Date().toISOString();
                    const syncStatus = 'pending';
                    const settingsPayload = {
                        ...newSettings,
                        updatedAt: now
                    };
                    const docId = businessId || 'default';
                    await sqliteService.run(
                        'INSERT INTO restaurantsettings (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [docId, JSON.stringify(settingsPayload), now, syncStatus]
                    );
                }
                // ⚡ LOCAL-FIRST MONGO
                else if (isMongoLocalEnabled) {
                    const docId = businessId || 'default';
                    await fetch(`${localServerUrl}/api/restaurant_settings/${docId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ ...newSettings, id: docId, businessId, updatedAt: new Date().toISOString() }),
                    });
                } else {
                    const restaurantRef = await getTenantOrLegacyRef('restaurantSettings', ['settings', 'restaurant']);
                    await setDoc(restaurantRef, {
                        ...newSettings,
                        updatedAt: serverTimestamp()
                    });
                }

                localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(newSettings));
                setMessage(`Restaurant is now ${tempStatusToggle ? 'OPEN' : 'CLOSED'}`);
                setTimeout(() => setMessage(''), 3000);
            } catch (err) {
                useNotificationStore.getState().addNotification({
                    type: 'error',
                    title: 'Global Status Failed',
                    message: 'Could not update restaurant operational status.',
                    persistent: true
                });
            } finally {
                setSaving(false);
            }
        }
    };


    const applyMondayToAll = () => {
        const sourceDays = selectedBranch?.operatingDays || settings.operatingDays;
        const mondaySchedule = { ...sourceDays.monday };
        const updatedDays = { ...sourceDays };

        DAYS_LIST.forEach(day => {
            updatedDays[day] = { ...mondaySchedule };
        });

        if (selectedBranch) {
            setSelectedBranch(prev => prev ? ({ ...prev, operatingDays: updatedDays }) : null);
        } else {
            setSettings(prev => ({ ...prev, operatingDays: updatedDays }));
        }
        setMessage('Monday schedule applied to all days!');
        setTimeout(() => setMessage(''), 3000);
    };

    const updateBusinessDateAndReport = async (targetNextDate: string) => {
        if (!targetNextDate) return;

        setIsResetting(true);
        const activeDate = settings.businessDate; // The current session date we are reporting on
        const isAllBranches = activeBranchId === 'all';
        setMessage(`Generating reports for ${activeDate} and switching session to ${targetNextDate}...`);

        try {
            // 1. Generate Report for the ACTIVE date first (Closing the day)
            const { recalculateAnalyticsForRange } = await import('../utils/analytics_vault');

            const start = new Date(activeDate);
            start.setHours(0, 0, 0, 0);
            const end = new Date(activeDate);
            end.setHours(23, 59, 59, 999);

            // Determine report targets
            const targetBranchIds = isAllBranches 
                ? ['all', ...branches.map(b => b.id)]
                : [activeBranchId || 'all'];

            for (const id of targetBranchIds) {
                const bName = id === 'all' ? 'Global' : branches.find(b => b.id === id)?.name || id;
                setMessage(`Generating report for ${bName} (${activeDate})...`);
                await recalculateAnalyticsForRange(start, end, activeDate, true, id);
            }

            // 2. Now Update system to the Target (Next) date
            const updatedSettings = {
                ...settings,
                businessDate: targetNextDate,
                updatedAt: serverTimestamp()
            };
            setSettings(updatedSettings);

            // 3. Save to storage (Local-First or Firebase)
            const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled } = useLocalServerStore.getState();

            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();
                const now = new Date().toISOString();
                const syncStatus = 'pending';

                // 1. Update restaurantsettings
                const settingsPayload = {
                    ...settings,
                    businessDate: targetNextDate,
                    updatedAt: now
                };
                const docId = businessId || 'default';
                await sqliteService.run(
                    'INSERT INTO restaurantsettings (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [docId, JSON.stringify(settingsPayload), now, syncStatus]
                );

                // 2. Update branches
                if (isAllBranches) {
                    for (const b of branches) {
                        const updatedBranchData = {
                            ...b,
                            businessDate: targetNextDate,
                            updatedAt: now
                        };
                        await sqliteService.run(
                            'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [b.id, JSON.stringify(updatedBranchData), now, syncStatus]
                        );
                    }
                    setBranches(prev => prev.map(b => ({ ...b, businessDate: targetNextDate })));
                } else if (activeBranchId) {
                    const branchToUpdate = branches.find(b => b.id === activeBranchId) || selectedBranch;
                    if (branchToUpdate) {
                        const updatedBranchData = {
                            ...branchToUpdate,
                            businessDate: targetNextDate,
                            updatedAt: now
                        };
                        await sqliteService.run(
                            'INSERT INTO branches (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                            [activeBranchId, JSON.stringify(updatedBranchData), now, syncStatus]
                        );
                    }
                    setBranches(prev => prev.map(b => b.id === activeBranchId ? { ...b, businessDate: targetNextDate } : b));
                }
            }
            else if (isMongoLocalEnabled) {
                // ⚡ LOCAL-FIRST: Write to local MongoDB only
                const now = new Date().toISOString();
                const docId = businessId || 'default';

                if (isAllBranches) {
                    await fetch(`${localServerUrl}/api/restaurant_settings/${docId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: docId, businessId, businessDate: targetNextDate, updatedAt: now }),
                    });
                    for (const b of branches) {
                        await fetch(`${localServerUrl}/api/branches/${b.id}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ id: b.id, businessDate: targetNextDate, updatedAt: now }),
                        });
                    }
                    setBranches(prev => prev.map(b => ({ ...b, businessDate: targetNextDate })));
                } else if (activeBranchId) {
                    await fetch(`${localServerUrl}/api/branches/${activeBranchId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: activeBranchId, businessDate: targetNextDate, updatedAt: now }),
                    });
                    setBranches(prev => prev.map(b => b.id === activeBranchId ? { ...b, businessDate: targetNextDate } : b));
                } else {
                    await fetch(`${localServerUrl}/api/restaurant_settings/${docId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: docId, businessId, businessDate: targetNextDate, updatedAt: now }),
                    });
                }
            } else {
                // ☁️ FIREBASE PATH
                if (isAllBranches) {
                    const restaurantRef = await getTenantOrLegacyRef('restaurantSettings', ['settings', 'restaurant']);
                    await setDoc(restaurantRef, {
                        businessDate: targetNextDate,
                        updatedAt: serverTimestamp()
                    }, { merge: true });

                    for (const b of branches) {
                        await setDoc(doc(db, 'branches', b.id), { 
                            businessDate: targetNextDate,
                            updatedAt: serverTimestamp()
                        }, { merge: true });
                    }
                    setBranches(prev => prev.map(b => ({ ...b, businessDate: targetNextDate })));
                } else if (activeBranchId) {
                    const branchRef = doc(db, 'branches', activeBranchId);
                    await setDoc(branchRef, { 
                        businessDate: targetNextDate,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                    setBranches(prev => prev.map(b => b.id === activeBranchId ? { ...b, businessDate: targetNextDate } : b));
                } else {
                    const restaurantRef = await getTenantOrLegacyRef('restaurantSettings', ['settings', 'restaurant']);
                    await setDoc(restaurantRef, {
                        businessDate: targetNextDate,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                }
            }

            
            // 4. Reset Counters (Linked to Day End)
            // As per operational protocol, switching the business date usually implies a counter reset
            setMessage(`Resetting counters for ${isAllBranches ? 'All Branches' : (activeBranchName || 'Global')}...`);
            const nowIso = new Date().toISOString();
            
            const resetIds = isAllBranches 
                ? branches.map(b => b.id)
                : (activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : []);

            for (const id of resetIds) {
                const now = new Date().toISOString();
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const syncStatus = 'pending';
                    const counterData = {
                        lastOrderNumber: 0,
                        lastResetAt: now,
                        localSessionStartDate: nowIso
                    };
                    await sqliteService.run(
                        'INSERT INTO counters (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [id, JSON.stringify(counterData), now, syncStatus]
                    );
                } else if (isMongoLocalEnabled) {
                    // ⚡ LOCAL-FIRST
                    await fetch(`${localServerUrl}/api/orders/counter/reset`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ branchId: id })
                    });
                } else {
                    // ☁️ FIREBASE
                    const counterRef = doc(db, 'branch_counters', id);
                    await setDoc(counterRef, { 
                        lastOrderNumber: 0, 
                        lastResetAt: serverTimestamp(),
                        localSessionStartDate: nowIso,
                        updatedAt: serverTimestamp()
                    }, { merge: true });
                }

                // Update local fallback
                localStorage.setItem(`pos_local_counter_${id}`, '0');
            }
            if (isAllBranches) {
                localStorage.setItem('pos_local_counter', '0');
            }
            setCurrentCounter(0);


            // 5. Sync local storage for settings
            localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(updatedSettings));

            setMessage(`✅ Day ${activeDate} Closed. Next Session: ${targetNextDate}.`);
            setTimeout(() => setMessage(''), 5000);
            setShowBusinessDateModal(false);
        } catch (err: any) {
            useNotificationStore.getState().addNotification({ title: 'Error', message: 'Error updating business date.', type: 'error' });
            setMessage(`❌ Error: ${err.message || 'Operation failed'}`);
        } finally {
            setIsResetting(false);
        }
    };

    const handleGenerateReportOnly = async () => {
        const activeDate = settings.businessDate;

        setIsResetting(true);
        setMessage(`Updating shift report for ${activeDate}...`);

        try {
            const { recalculateAnalyticsForRange } = await import('../utils/analytics_vault');

            const start = new Date(activeDate);
            start.setHours(0, 0, 0, 0);
            const end = new Date(activeDate);
            end.setHours(23, 59, 59, 999);

            const isAllBranches = activeBranchId === 'all';
            const targetBranchIds = isAllBranches 
                ? ['all', ...branches.map(b => b.id)]
                : [activeBranchId || 'all'];

            for (const id of targetBranchIds) {
                const bName = id === 'all' ? 'Global' : branches.find(b => b.id === id)?.name || id;
                setMessage(`Updating shift report for ${bName} (${activeDate})...`);
                await recalculateAnalyticsForRange(start, end, activeDate, true, id);
            }

            setMessage(`✅ Success: Report for ${activeDate} has been updated.`);
            setTimeout(() => setMessage(''), 5000);
            setShowBusinessDateModal(false);
        } catch (err: any) {
            useNotificationStore.getState().addNotification({ title: 'Error', message: 'Error generating report.', type: 'error' });
            setMessage(`❌ Error: ${err.message || 'Operation failed'}`);
        } finally {
            setIsResetting(false);
        }
    };

    const updateDaySchedule = (day: keyof RestaurantSettings['operatingDays'], field: keyof DaySchedule, value: any) => {
        if (selectedBranch) {
            const updatedDays = { 
                ...(selectedBranch.operatingDays || settings.operatingDays) 
            };
            updatedDays[day] = {
                ...updatedDays[day],
                [field]: value
            };
            setSelectedBranch({ ...selectedBranch, operatingDays: updatedDays });
        } else {
            setSettings(prev => ({
                ...prev,
                operatingDays: {
                    ...prev.operatingDays,
                    [day]: {
                        ...prev.operatingDays[day],
                        [field]: value
                    }
                }
            }));
        }
    };

    const handleModeChange = (mode: 'manual' | 'auto') => {
        if (selectedBranch) {
            setSelectedBranch(prev => prev ? { ...prev, businessDateMode: mode } : null);
        }
        setSettings(prev => ({ ...prev, businessDateMode: mode }));
    };

    const handleResetTimeChange = (time: string) => {
        if (selectedBranch) {
            setSelectedBranch(prev => prev ? { ...prev, businessDateResetTime: time } : null);
        }
        setSettings(prev => ({ ...prev, businessDateResetTime: time }));
    };

    if (loading && !localStorage.getItem(SETTINGS_LS_KEY)) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20 md:pb-0">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tight uppercase">Settings</h1>
                    <p className="text-text-muted text-xs md:text-sm mt-1">Operational controls & Pricing configuration</p>
                </div>
                <div className="flex items-center gap-3 w-full md:w-auto">
                    <button
                        type="button"
                        onClick={() => {
                            const currentStatus = selectedBranch ? (selectedBranch.isOpen ?? true) : settings.isOpen;
                            setTempStatusToggle(!currentStatus);
                            setShowStatusConfirm(true);
                        }}
                        className={`flex-1 md:flex-none px-4 md:px-6 py-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-center gap-2 ${(selectedBranch ? (selectedBranch.isOpen ?? true) : settings.isOpen)
                            ? 'bg-green-500/10 border-green-500/20 text-green-500 hover:bg-green-500/20'
                            : 'bg-red-500/10 border-red-500/20 text-red-500 hover:bg-red-500/20'
                            }`}
                    >
                        {(selectedBranch ? (selectedBranch.isOpen ?? true) : settings.isOpen) ? <BellRing className="size-5" /> : <BellOff className="size-5" />}
                        <span className="text-[10px] md:text-xs font-black uppercase whitespace-nowrap">{(selectedBranch ? (selectedBranch.isOpen ?? true) : settings.isOpen) ? 'Shop is Open' : 'Shop is Closed'}</span>
                    </button>

                    <button
                        onClick={() => setShowSaveConfirm(true)}
                        disabled={saving}
                        className="flex-1 md:flex-none px-6 md:px-8 py-3 bg-primary text-black font-black uppercase tracking-widest rounded-2xl hover:scale-105 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                    >
                        {saving ? (
                            <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                        ) : (
                            <Save className="size-4" />
                        )}
                        <span className="text-[10px] md:text-xs font-black uppercase tracking-widest">{saving ? 'Saving...' : 'Save'}</span>
                    </button>
                </div>
            </div>

            {/* Identity & Contact */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl relative overflow-hidden">
                {selectedBranch && (
                    <div className="absolute top-4 right-4 md:top-8 md:right-8 bg-primary/10 text-primary text-[10px] font-black px-4 py-2 rounded-2xl border border-primary/20 backdrop-blur-md z-10 animate-in fade-in zoom-in duration-500">
                        <span className="flex items-center gap-2">
                           <Building2 size={12} />
                           BRANCH SPECIFIC MODE
                        </span>
                    </div>
                )}

                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Info className="text-primary size-6" />
                    <div>
                        <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">
                            {selectedBranch ? 'Branch Identity & Contact' : 'Identity & Contact'}
                        </h2>
                        {selectedBranch && (
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest">
                                Editing info for: <span className="text-primary">{selectedBranch.name}</span>
                            </p>
                        )}
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                    {/* Restaurant Name - Global */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between pl-1">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">Restaurant Name</label>
                            <span className="text-[7px] font-black bg-primary/10 text-primary px-1.5 py-0.5 rounded-full border border-primary/20 uppercase tracking-tighter">Global</span>
                        </div>
                        <input
                            type="text"
                            value={settings.restaurantName || ''}
                            onChange={(e) => setSettings({ ...settings, restaurantName: e.target.value })}
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            placeholder="e.g. Hafiz Sons"
                        />
                    </div>

                    {/* Branch Name - Only in Branch Mode */}
                    {selectedBranch && (
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Branch Name</label>
                            <input
                                type="text"
                                value={selectedBranch.name || ''}
                                onChange={(e) => setSelectedBranch({ ...selectedBranch, name: e.target.value })}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-primary focus:border-primary outline-none transition-all font-bold text-sm"
                                placeholder="e.g. Pakpattan"
                            />
                        </div>
                    )}

                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Phone 1</label>
                        <input
                            type="text"
                            value={(selectedBranch ? selectedBranch.phone : settings.phone) || ''}
                            onChange={(e) => {
                                if (selectedBranch) {
                                    setSelectedBranch({ ...selectedBranch, phone: e.target.value });
                                } else {
                                    setSettings({ ...settings, phone: e.target.value });
                                }
                            }}
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Phone 2 <span className="lowercase text-[8px] opacity-70 italic">(optional)</span></label>
                        <input
                            type="text"
                            value={selectedBranch ? (selectedBranch.phone2 || '') : (settings.phone2 || '')}
                            onChange={(e) => {
                                if (selectedBranch) {
                                    setSelectedBranch({ ...selectedBranch, phone2: e.target.value });
                                } else {
                                    setSettings({ ...settings, phone2: e.target.value });
                                }
                            }}
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                    {!selectedBranch && (
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Email</label>
                            <input
                                type="email"
                                value={settings.email || ''}
                                onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                    )}
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Address</label>
                        <input
                            type="text"
                            value={(selectedBranch ? selectedBranch.address : settings.address) || ''}
                            onChange={(e) => {
                                if (selectedBranch) {
                                    setSelectedBranch({ ...selectedBranch, address: e.target.value });
                                } else {
                                    setSettings({ ...settings, address: e.target.value });
                                }
                            }}
                            className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                </div>
            </div>

            {/* Branding & Theme (System Logo & Theme) */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <BrandingSettings
                    branding={branding}
                    onChange={setBranding}
                />
            </div>


            {/* Local Server / Hybrid Mode Configuration */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-[0.03] group-hover:opacity-[0.07] transition-opacity pointer-events-none">
                    <Network size={120} />
                </div>
                
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 pb-4 border-b border-border-subtle">
                    <div className="flex items-center gap-3">
                        <div className="p-3 bg-primary/10 rounded-2xl">
                            <Laptop className="text-primary size-6" />
                        </div>
                        <div>
                            <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">
                                {selectedBranch ? `System Data Protocol - ${selectedBranch.name}` : 'System Data Protocol'}
                            </h2>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest">
                                {selectedBranch ? 'Local branch connectivity' : 'Local-First / Hybrid Architecture'}
                            </p>
                        </div>
                    </div>

                    {/* Connection Badges */}
                    <div className="flex items-center gap-2">
                        <div className={`px-3 py-1.5 rounded-full border flex items-center gap-2 transition-all ${
                            useLocalServerStore.getState().isServerOnline 
                            ? 'bg-green-500/10 border-green-500/20 text-green-500' 
                            : 'bg-red-500/10 border-red-500/20 text-red-500'
                        }`}>
                            <Signal size={12} className={useLocalServerStore.getState().isServerOnline ? 'animate-pulse' : ''} />
                            <span className="text-[9px] font-black uppercase tracking-widest">
                                {useLocalServerStore.getState().isServerOnline ? 'Local Link Active' : 'Local Link Offline'}
                            </span>
                        </div>
                        <div className="px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center gap-2">
                            <Globe size={12} />
                            <span className="text-[9px] font-black uppercase tracking-widest">Cloud Sync Ready</span>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* Toggle Local First */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle hover:border-primary/40 transition-all space-y-4">
                        <div className="flex items-center justify-between">
                            <div className="space-y-1">
                                <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Local-First Mode {selectedBranch ? `- ${selectedBranch.name}` : ''}</span>
                                <p className="text-[9px] text-text-muted font-medium">Save orders locally during traffic/internet-outage.</p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={selectedBranch ? (selectedBranch.isLocalFirst ?? storeIsLocalFirst ?? false) : (storeIsLocalFirst ?? false)}
                                    onChange={(e) => {
                                        const val = e.target.checked;
                                        setStoreLocalFirst(val);
                                        if (selectedBranch) {
                                            setSelectedBranch({ ...selectedBranch, isLocalFirst: val });
                                        }
                                    }}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                    </div>

                    {/* Server IP Configuration */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle hover:border-primary/40 transition-all space-y-4">
                        <div className="space-y-1">
                            <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Local Server IP {selectedBranch ? `- ${selectedBranch.name}` : '(Main POS)'}</span>
                            <p className="text-[9px] text-text-muted font-medium">Set to 'localhost' on Main PC, or use Local IP for remote devices.</p>
                        </div>
                        <div className="relative">
                            <input
                                type="text"
                                placeholder="e.g. 192.168.1.15"
                                value={selectedBranch ? (selectedBranch.ipAddress || '') : (storeLocalServerIp || '')}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setStoreLocalServerIp(val);
                                    // If a branch is selected, update its IP as well
                                    if (selectedBranch) {
                                        setSelectedBranch({ ...selectedBranch, ipAddress: val });
                                    }
                                }}
                                className="w-full bg-surface border border-border-subtle rounded-xl p-3 pl-10 text-text-main font-bold text-sm focus:border-primary outline-none"
                            />
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted size-4" />
                        </div>
                    </div>

                    {/* Auto-Discovery */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle hover:border-primary/40 transition-all space-y-4">
                        <div className="flex items-center justify-between">
                            <div className="space-y-1">
                                <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Intelligent Discovery {selectedBranch ? `- ${selectedBranch.name}` : ''}</span>
                                <p className="text-[9px] text-text-muted font-medium">Auto-scan local network to find Main POS server.</p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={selectedBranch ? (selectedBranch.autoDiscover ?? storeAutoDiscover ?? false) : (storeAutoDiscover ?? false)}
                                    onChange={(e) => {
                                        const val = e.target.checked;
                                        setStoreAutoDiscover(val);
                                        if (selectedBranch) {
                                            setSelectedBranch({ ...selectedBranch, autoDiscover: val });
                                        }
                                    }}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                    </div>

                    {/* Device Role Selection */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle hover:border-primary/40 transition-all space-y-4">
                        <div className="space-y-1">
                            <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Device Synchronization Role</span>
                            <p className="text-[9px] text-text-muted font-medium">Only 'Main Server' will sync local data to Firebase Cloud.</p>
                        </div>
                        <div className="flex p-1 bg-surface rounded-xl border border-border-subtle">
                            <button
                                onClick={() => setStoreDeviceRole('server')}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${
                                    storeDeviceRole === 'server' 
                                    ? 'bg-primary text-black shadow-lg' 
                                    : 'text-text-muted hover:text-text-main'
                                }`}
                            >
                                <Database size={14} />
                                Main Server
                            </button>
                            <button
                                onClick={() => setStoreDeviceRole('client')}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${
                                    storeDeviceRole === 'client' 
                                    ? 'bg-primary text-black shadow-lg' 
                                    : 'text-text-muted hover:text-text-main'
                                }`}
                            >
                                <Monitor size={14} />
                                Remote Client
                            </button>
                        </div>
                    </div>
                </div>

                <div className="mt-6 p-4 bg-primary/5 rounded-xl border border-primary/20 flex items-center gap-4">
                    <AlertCircle className="text-primary size-5 shrink-0" />
                    <p className="text-[9px] text-text-muted font-bold uppercase tracking-wide leading-relaxed">
                        Pro Tip: On mobile devices, manually enter your PC's IPv4 address above to establish a lightning-fast local link.
                    </p>
                </div>
            </div>
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-8 pb-4 border-b border-border-subtle">
                    <LayoutGrid className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">
                        {selectedBranch ? `Feature Management - ${selectedBranch.name}` : 'Global Feature Management'}
                    </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* POS Interface Mode (Restaurant vs Mart) */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all flex flex-col justify-between">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <Monitor size={14} className="text-primary" />
                                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">POS Interface Mode</span>
                                    </div>
                                    <p className="text-[9px] text-text-muted font-medium">Toggle between Restaurant Layout (Visual Categories & Items Grid) and Mart/Retail Layout (Barcode Scan & Search list).</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={getFeatureValue('scanCentricMode')}
                                        onChange={(e) => handleFeatureChange('scanCentricMode', e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                        <div className="mt-4 p-3 bg-primary/5 rounded-xl border border-primary/10 border-dashed">
                            <p className="text-[8px] text-primary/60 font-black uppercase tracking-widest text-center">
                                {getFeatureValue('scanCentricMode') ? 'ACTIVE: Mart / Barcode Scanning Mode' : 'ACTIVE: Restaurant / Item Grid Mode'}
                            </p>
                        </div>
                    </div>

                    {/* Menu Grid Mode Toggle */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all flex flex-col justify-between">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Menu Grid Mode</span>
                                    <p className="text-[9px] text-text-muted font-medium">Allow customers to toggle between List and Grid view (2 items per row) on the menu page.</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={getFeatureValue('menuGridMode')}
                                        onChange={(e) => handleFeatureChange('menuGridMode', e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                        <div className="mt-4 p-3 bg-primary/5 rounded-xl border border-primary/10 border-dashed">
                            <p className="text-[8px] text-primary/60 font-black uppercase tracking-widest text-center">Recommended for images-rich menus</p>
                        </div>
                    </div>

                    {/* Promo Systems Toggle */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all flex flex-col justify-between">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Promo Systems</span>
                                    <p className="text-[9px] text-text-muted font-medium">Enable advanced discounting and coupon validation logic.</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={getFeatureValue('promoSystems')}
                                        onChange={(e) => handleFeatureChange('promoSystems', e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                    </div>

                    {/* VIP Protocol Toggle */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all flex flex-col justify-between">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">VIP Protocol</span>
                                    <p className="text-[9px] text-text-muted font-medium">Auto-tagging of high-value customers for premium service.</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={getFeatureValue('vipProtocol')}
                                        onChange={(e) => handleFeatureChange('vipProtocol', e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                    </div>

                    {/* Rider Location Pinning Toggle */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all flex flex-col justify-between">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Rider GPS Pinning</span>
                                    <p className="text-[9px] text-text-muted font-medium">Allow riders to pin customer coordinates during active delivery.</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={getFeatureValue('riderLocationPinning')}
                                        onChange={(e) => handleFeatureChange('riderLocationPinning', e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                    </div>

                    {/* Order Cutoff Toggle */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all flex flex-col justify-between">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Operational Cutoff</span>
                                    <p className="text-[9px] text-text-muted font-medium">Stop accepting orders X minutes before closing time.</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={getFeatureValue('orderCutoff')}
                                        onChange={(e) => handleFeatureChange('orderCutoff', e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                    </div>

                    {/* Marketplace Toggle */}
                    <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle group hover:border-primary/30 transition-all flex flex-col justify-between">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <Store size={14} className="text-primary" />
                                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Marketplace</span>
                                    </div>
                                    <p className="text-[9px] text-text-muted font-medium">Enable Delivery Partners (Foodpanda, etc.) configuration and tracking.</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={getFeatureValue('marketplace')}
                                        onChange={(e) => handleFeatureChange('marketplace', e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                        <div className="mt-4 p-3 bg-primary/5 rounded-xl border border-primary/10 border-dashed">
                            <p className="text-[8px] text-primary/60 font-black uppercase tracking-widest text-center">Manage external platform integrations</p>
                        </div>
                    </div>


                </div>
            </div>


            {/* Financials & Delivery */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
                <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl h-full">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                        <Wallet className="text-primary size-6" />
                        <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Financials</h2>
                    </div>
                    <div className="grid grid-cols-2 gap-4 md:gap-6">
                        {/* Tax Settings */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Tax (%)</label>
                            <input
                                type="number"
                                value={selectedBranch ? (selectedBranch.taxPercentage ?? settings.taxPercentage ?? 0) : (settings.taxPercentage ?? 0)}
                                onChange={(e) => {
                                    const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                    if (selectedBranch) setSelectedBranch({ ...selectedBranch, taxPercentage: val });
                                    else setSettings({ ...settings, taxPercentage: val });
                                }}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                placeholder="0"
                            />
                        </div>
                        <div className="flex items-center gap-3 pt-6">
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={selectedBranch ? (selectedBranch.taxEnabled ?? settings.taxEnabled ?? false) : (settings.taxEnabled ?? false)}
                                    onChange={(e) => {
                                        const val = e.target.checked;
                                        if (selectedBranch) setSelectedBranch({ ...selectedBranch, taxEnabled: val });
                                        else setSettings({ ...settings, taxEnabled: val });
                                    }}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-light peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-text-main after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-text-main after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                            <span className="text-[10px] font-bold text-text-muted uppercase">Apply Tax</span>
                        </div>

                        {/* Service Settings */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Service (%)</label>
                            <input
                                type="number"
                                value={selectedBranch ? (selectedBranch.serviceChargePercentage ?? settings.serviceChargePercentage ?? 0) : (settings.serviceChargePercentage ?? 0)}
                                onChange={(e) => {
                                    const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                    if (selectedBranch) setSelectedBranch({ ...selectedBranch, serviceChargePercentage: val });
                                    else setSettings({ ...settings, serviceChargePercentage: val });
                                }}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                placeholder="0"
                            />
                        </div>
                        <div className="flex items-center gap-3 pt-6">
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={selectedBranch ? (selectedBranch.serviceChargeEnabled ?? settings.serviceChargeEnabled ?? false) : (settings.serviceChargeEnabled ?? false)}
                                    onChange={(e) => {
                                        const val = e.target.checked;
                                        if (selectedBranch) setSelectedBranch({ ...selectedBranch, serviceChargeEnabled: val });
                                        else setSettings({ ...settings, serviceChargeEnabled: val });
                                    }}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-light peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-text-main after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-text-main after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                            <span className="text-[10px] font-bold text-text-muted uppercase">Apply Service</span>
                        </div>
                    </div>

                </div>

                <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl h-full">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                        <Truck className="text-primary size-6" />
                        <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Delivery</h2>
                    </div>
                    <div className="grid grid-cols-2 gap-4 md:gap-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Fee</label>
                            <input
                                type="number"
                                value={selectedBranch ? (selectedBranch.deliveryCharges ?? settings.deliveryCharges ?? 0) : (settings.deliveryCharges ?? 0)}
                                onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    if (selectedBranch) setSelectedBranch({ ...selectedBranch, deliveryCharges: val });
                                    else setSettings({ ...settings, deliveryCharges: val });
                                }}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Free Above</label>
                            <input
                                type="number"
                                value={selectedBranch ? (selectedBranch.freeDeliveryMinOrder ?? settings.freeDeliveryMinOrder ?? 0) : (settings.freeDeliveryMinOrder ?? 0)}
                                onChange={(e) => {
                                    const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                    if (selectedBranch) setSelectedBranch({ ...selectedBranch, freeDeliveryMinOrder: val });
                                    else setSettings({ ...settings, freeDeliveryMinOrder: val });
                                }}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Min. Order</label>
                            <input
                                type="number"
                                value={selectedBranch ? (selectedBranch.minimumOrderAmount ?? settings.minimumOrderAmount ?? 0) : (settings.minimumOrderAmount ?? 0)}
                                onChange={(e) => {
                                    const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                    if (selectedBranch) setSelectedBranch({ ...selectedBranch, minimumOrderAmount: val });
                                    else setSettings({ ...settings, minimumOrderAmount: val });
                                }}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Packaging</label>
                            <input
                                type="number"
                                value={selectedBranch ? (selectedBranch.packagingCharges ?? settings.packagingCharges ?? 0) : (settings.packagingCharges ?? 0)}
                                onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    if (selectedBranch) setSelectedBranch({ ...selectedBranch, packagingCharges: val });
                                    else setSettings({ ...settings, packagingCharges: val });
                                }}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                        <div className="space-y-2 col-span-2">
                            <div className="flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Require GPS Location</span>
                                    <p className="text-[9px] text-text-muted font-medium">Make it mandatory for customers to provide their map location for delivery.</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={selectedBranch ? (selectedBranch.requireLocationGPS ?? settings.requireLocationGPS ?? false) : (settings.requireLocationGPS ?? false)}
                                        onChange={(e) => {
                                            const val = e.target.checked;
                                            if (selectedBranch) setSelectedBranch({ ...selectedBranch, requireLocationGPS: val });
                                            else setSettings({ ...settings, requireLocationGPS: val });
                                        }}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                    </div>
                </div>
            </div>


            {/* Order Methods & Payments */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Banknote className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">
                        {selectedBranch ? 'Branch Order Methods & Payments' : 'Global Order Methods & Payments'}
                    </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Delivery Settings */}
                    <div className="p-4 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-black text-text-main uppercase tracking-wide">Delivery</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={(selectedBranch ? selectedBranch.orderMethods?.delivery : settings.orderMethods?.delivery) ?? true}
                                    onChange={(e) => {
                                        const sb = selectedBranch;
                                        if (sb) {
                                            setSelectedBranch({
                                                ...sb,
                                                orderMethods: { ...(sb.orderMethods || settings.orderMethods), delivery: e.target.checked }
                                            });
                                        } else {
                                            setSettings({
                                                ...settings,
                                                orderMethods: { ...settings.orderMethods, delivery: e.target.checked }
                                            });
                                        }
                                    }}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 flex items-center gap-2">
                                Collect Payment
                                <span className="text-[7px] bg-primary/10 text-primary/60 px-1.5 py-0.5 rounded-full border border-primary/20 tracking-normal">Online Coming Soon</span>
                            </label>
                            <select
                                value={(selectedBranch ? selectedBranch.paymentTiming?.delivery : settings.paymentTiming?.delivery) ?? 'after'}
                                onChange={(e) => {
                                    const val = e.target.value as 'before' | 'after';
                                    const sb = selectedBranch;
                                    if (sb) {
                                        setSelectedBranch({
                                            ...sb,
                                            paymentTiming: { ...(sb.paymentTiming || settings.paymentTiming), delivery: val }
                                        });
                                    } else {
                                        setSettings({
                                            ...settings,
                                            paymentTiming: { ...settings.paymentTiming, delivery: val }
                                        });
                                    }
                                }}
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-3 text-text-main font-bold text-xs focus:border-primary outline-none"
                            >
                                <option value="before" disabled className="bg-surface opacity-50">Before Placing Order (Coming Soon)</option>
                                <option value="after" className="bg-surface">After (On Delivery)</option>
                            </select>
                        </div>
                    </div>

                    {/* Pickup Settings */}
                    <div className="p-4 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-black text-text-main uppercase tracking-wide">Pickup</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={(selectedBranch ? selectedBranch.orderMethods?.pickup : settings.orderMethods?.pickup) ?? true}
                                    onChange={(e) => {
                                        const sb = selectedBranch;
                                        if (sb) {
                                            setSelectedBranch({
                                                ...sb,
                                                orderMethods: { ...(sb.orderMethods || settings.orderMethods), pickup: e.target.checked }
                                            });
                                        } else {
                                            setSettings({
                                                ...settings,
                                                orderMethods: { ...settings.orderMethods, pickup: e.target.checked }
                                            });
                                        }
                                    }}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 flex items-center gap-2">
                                Collect Payment
                                <span className="text-[7px] bg-primary/10 text-primary/60 px-1.5 py-0.5 rounded-full border border-primary/20 tracking-normal">Online Coming Soon</span>
                            </label>
                            <select
                                value={(selectedBranch ? selectedBranch.paymentTiming?.pickup : settings.paymentTiming?.pickup) ?? 'after'}
                                onChange={(e) => {
                                    const val = e.target.value as 'before' | 'after';
                                    const sb = selectedBranch;
                                    if (sb) {
                                        setSelectedBranch({
                                            ...sb,
                                            paymentTiming: { ...(sb.paymentTiming || settings.paymentTiming), pickup: val }
                                        });
                                    } else {
                                        setSettings({
                                            ...settings,
                                            paymentTiming: { ...settings.paymentTiming, pickup: val }
                                        });
                                    }
                                }}
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-3 text-text-main font-bold text-xs focus:border-primary outline-none"
                            >
                                <option value="before" disabled className="bg-surface opacity-50">Before Placing Order (Coming Soon)</option>
                                <option value="after" className="bg-surface">After (At Counter)</option>
                            </select>
                        </div>
                    </div>
                </div>
            </div>


            <div className="h-8" />


            {/* Cloud Order Sync & Maintenance */}
                <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl relative overflow-hidden flex flex-col h-full">
                    <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none group-hover:opacity-10 transition-opacity">
                        <Cloud className="size-32" />
                    </div>
                    <div className="flex items-center justify-between mb-6 pb-4 border-b border-border-subtle">
                        <div className="flex items-center gap-3">
                            <Cloud className="text-primary size-6" />
                            <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Cloud Data Sync</h2>
                        </div>
                        <div className="flex items-center gap-3 bg-surface-light px-4 py-2 rounded-2xl border border-border-subtle">
                         <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Auto Sync</span>
                         <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                checked={autoSync}
                                onChange={(e) => setAutoSync(e.target.checked)}
                                className="sr-only peer"
                            />
                            <div className="w-10 h-5.5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                         </label>
                        </div>
                    </div>

                    <div className="space-y-4 flex-1">
                        <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide leading-relaxed">
                            Bridge the gap between Cloud and Local Server. Use these tools if website orders are missing from the POS.
                        </p>

                        <div className="grid grid-cols-1 gap-3 pt-2">
                            <button
                                onClick={() => handleCloudToLocalManualSync(1)}
                                disabled={isSyncing || !isServerOnline}
                                className="w-full flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl hover:border-primary/50 transition-all group/sync active:scale-95 disabled:opacity-50 disabled:grayscale"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-xl bg-primary/10 text-primary group-hover/sync:bg-primary group-hover/sync:text-white transition-colors">
                                        <Calendar size={16} />
                                    </div>
                                    <div className="text-left">
                                        <div className="text-[10px] font-black text-text-main uppercase tracking-widest">Sync Today</div>
                                        <div className="text-[8px] text-text-muted font-bold uppercase tracking-tighter">Import all orders from today</div>
                                    </div>
                                </div>
                                {isSyncing ? <Loader2 size={16} className="animate-spin text-primary" /> : <RefreshCw size={14} className="text-text-muted group-hover/sync:rotate-180 transition-transform duration-500" />}
                            </button>

                            <button
                                onClick={() => handleCloudToLocalManualSync(7)}
                                disabled={isSyncing || !isServerOnline}
                                className="w-full flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl hover:border-primary/50 transition-all group/sync active:scale-95 disabled:opacity-50 disabled:grayscale"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500 group-hover/sync:bg-orange-500 group-hover/sync:text-white transition-colors">
                                        <HistoryIcon size={16} />
                                    </div>
                                    <div className="text-left">
                                        <div className="text-[10px] font-black text-text-main uppercase tracking-widest">Full Backfill (7 Days)</div>
                                        <div className="text-[8px] text-text-muted font-bold uppercase tracking-tighter">Sync missing historical data</div>
                                    </div>
                                </div>
                                {isSyncing ? <Loader2 size={16} className="animate-spin text-orange-500" /> : <RefreshCw size={14} className="text-text-muted group-hover/sync:rotate-180 transition-transform duration-500" />}
                            </button>
                        </div>
                    </div>
                    
                    <div className="mt-6 pt-4 border-t border-border-subtle flex items-center justify-between">
                        <div className="flex items-center gap-2 text-[9px] font-black uppercase text-primary/60">
                            <Signal size={10} />
                            {isServerOnline ? 'Local Server Connected' : 'Local Server Offline'}
                        </div>
                        <VideoIconButton videoId="local_server_install_guide" size="sm" title="Local Server EXE Setup Tutorial" />
                    </div>

                </div>

            {/* Mode Management */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Monitor className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Order Mode Management</h2>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Mode Management Card */}
                    <div className="p-4 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-black text-text-main uppercase tracking-wide">Dine-in (Table)</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={(selectedBranch ? selectedBranch.orderMethods?.dineIn : settings.orderMethods?.dineIn) ?? true}
                                    onChange={(e) => {
                                        const sb = selectedBranch;
                                        if (sb) {
                                            setSelectedBranch({
                                                ...sb,
                                                orderMethods: { ...(sb.orderMethods || settings.orderMethods), dineIn: e.target.checked }
                                            });
                                        } else {
                                            setSettings({
                                                ...settings,
                                                orderMethods: { ...settings.orderMethods, dineIn: e.target.checked }
                                            });
                                        }
                                    }}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-lighter peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 flex items-center gap-2">
                                Collect Payment
                                <span className="text-[7px] bg-primary/10 text-primary/60 px-1.5 py-0.5 rounded-full border border-primary/20 tracking-normal">Online Coming Soon</span>
                            </label>
                            <select
                                value={(selectedBranch ? selectedBranch.paymentTiming?.dineIn : settings.paymentTiming?.dineIn) ?? 'after'}
                                onChange={(e) => {
                                    const val = e.target.value as 'before' | 'after';
                                    const sb = selectedBranch;
                                    if (sb) {
                                        setSelectedBranch({
                                            ...sb,
                                            paymentTiming: { ...(sb.paymentTiming || settings.paymentTiming), dineIn: val }
                                        });
                                    } else {
                                        setSettings({
                                            ...settings,
                                            paymentTiming: { ...settings.paymentTiming, dineIn: val }
                                        });
                                    }
                                }}
                                className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-3 text-text-main font-bold text-xs focus:border-primary outline-none"
                            >
                                <option value="before" disabled className="bg-surface opacity-50">Before (Advanced Pay) - Coming Soon</option>
                                <option value="after" className="bg-surface">After (On Table Finish)</option>
                            </select>
                        </div>
                    </div>

                    {/* Counter Kiosk Settings */}
                    <div className="p-4 bg-primary/5 rounded-2xl border border-primary/10 space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-black text-primary uppercase tracking-wide">Self-Service Kiosk</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={(selectedBranch ? selectedBranch.orderMethods?.counter : settings.orderMethods?.counter) ?? true}
                                    onChange={(e) => {
                                        const sb = selectedBranch;
                                        if (sb) {
                                            setSelectedBranch({
                                                ...sb,
                                                orderMethods: { ...(sb.orderMethods || settings.orderMethods), counter: e.target.checked }
                                            });
                                        } else {
                                            setSettings({
                                                ...settings,
                                                orderMethods: { ...settings.orderMethods, counter: e.target.checked }
                                            });
                                        }
                                    }}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-light peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-primary/60 uppercase tracking-widest pl-1 flex items-center gap-2">
                                Collect Payment
                                <span className="text-[7px] bg-primary/10 text-primary/60 px-1.5 py-0.5 rounded-full border border-primary/20 tracking-normal">At Counter</span>
                            </label>
                            <select
                                value={(selectedBranch ? selectedBranch.paymentTiming?.counter : settings.paymentTiming?.counter) ?? 'after'}
                                disabled
                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-3 text-primary font-bold text-xs focus:border-primary outline-none opacity-80"
                            >
                                <option value="after" className="bg-surface">Fixed: Pay at Counter First</option>
                            </select>
                        </div>
                    </div>
                </div>
            </div>

            {/* Promo Code Security - Hide in Branch Mode */}
            {!selectedBranch && (
                <FeatureToggle feature="promoSystems">
                    <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                            <Shield className="text-primary size-6" />
                            <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Promo Code Security</h2>
                        </div>

                        <div className="flex flex-col md:flex-row items-center justify-between p-6 bg-surface-light rounded-2xl border border-border-subtle gap-6">
                            <div className="flex-1 space-y-2 text-center md:text-left">
                                <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center justify-center md:justify-start gap-2">
                                    Anti-Spam Threshold
                                </h3>
                                <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide">
                                    Maximum failed attempts allowed before a 24-hour block is applied to the customer's account.
                                </p>
                            </div>

                            <div className="flex items-center gap-4 bg-surface-lighter p-4 rounded-2xl border border-border-subtle">
                                <div className="flex flex-col items-center gap-1">
                                    <input
                                        type="number"
                                        min="1"
                                        max="20"
                                        value={settings.promoAttemptsLimit ?? 5}
                                        onChange={(e) => setSettings({ ...settings, promoAttemptsLimit: parseInt(e.target.value) || 5 })}
                                        className="w-20 bg-surface border border-border-subtle rounded-xl p-3 text-text-main text-center font-bold text-xl focus:border-primary outline-none transition-all"
                                    />
                                    <span className="text-[10px] text-text-muted font-black uppercase tracking-widest">Attempts</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </FeatureToggle>
            )}

            {/* VIP Protocol - Hide in Branch Mode */}
            {!selectedBranch && (
                <FeatureToggle feature="vipProtocol">
                    <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                            <Diamond className="text-primary size-6" />
                            <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">VIP Protocol</h2>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                                <div className="flex items-center gap-3 mb-1">
                                    <Banknote className="text-primary size-4" />
                                    <h3 className="text-text-main font-black uppercase text-xs tracking-widest">Spending Threshold</h3>
                                </div>
                                <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide leading-relaxed">
                                    Customers who spend more than this amount () will be automatically tagged as <span className="text-primary font-black">VIP Members</span>.
                                </p>
                                <div className="pt-2">
                                    <input
                                        type="number"
                                        value={settings.vipThresholdSpend ?? 5000}
                                        onChange={(e) => setSettings({ ...settings, vipThresholdSpend: parseFloat(e.target.value) || 0 })}
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-4 text-text-main font-bold text-lg focus:border-primary outline-none transition-all"
                                        placeholder="e.g. 5000"
                                    />
                                </div>
                            </div>

                            <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-4">
                                <div className="flex items-center gap-3 mb-1">
                                    <HistoryIcon className="text-primary size-4" />
                                    <h3 className="text-text-main font-black uppercase text-xs tracking-widest">Order Frequency</h3>
                                </div>
                                <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide leading-relaxed">
                                    Customers with more than this number of cycles (completed orders) will be considered <span className="text-primary font-black">VIP</span>.
                                </p>
                                <div className="pt-2">
                                    <input
                                        type="number"
                                        value={settings.vipThresholdOrders ?? 10}
                                        onChange={(e) => setSettings({ ...settings, vipThresholdOrders: parseInt(e.target.value) || 0 })}
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-4 text-text-main font-bold text-lg focus:border-primary outline-none transition-all"
                                        placeholder="e.g. 10"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </FeatureToggle>
            )}

            {/* Order Numbering Control */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Hash className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">
                        {selectedBranch ? `Order Numbering - ${selectedBranch.name}` : 'Global Order Numbering'}
                    </h2>
                </div>

                <div className="flex flex-col md:flex-row items-center justify-between p-6 bg-surface-light rounded-2xl border border-border-subtle gap-6">
                    <div className="flex-1 space-y-2 text-center md:text-left">
                        <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center justify-center md:justify-start gap-2">
                            Daily Sequence Reset
                        </h3>
                        <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide">
                            Current Order Count: <span className="text-primary font-black ml-1">{currentCounter}</span>. Resetting will start fresh from <span className="text-text-main font-black">001</span>.
                        </p>
                    </div>

                    <button
                        onClick={() => setShowCounterResetConfirm(true)}
                        className="px-6 py-3 bg-red-500 hover:bg-red-600 text-white border border-red-500/20 rounded-xl transition-all cursor-pointer text-[10px] font-black uppercase tracking-widest flex items-center gap-2 group shadow-lg shadow-red-500/20 active:scale-95"
                    >
                        <RefreshCw className="size-4 group-hover:rotate-180 transition-transform duration-500" />
                        Reset {activeBranchId === 'all' ? 'Global' : (activeBranchName as string)} Counter
                    </button>
                </div>

                {/* Status Alert */}
                <div className="mt-4 p-4 bg-surface-lighter rounded-2xl border border-border-subtle flex items-center gap-4">
                    <div className="p-2 bg-primary/10 rounded-lg">
                        <Info size={16} className="text-primary" />
                    </div>
                    <p className="text-[9px] text-text-muted font-bold uppercase tracking-wide leading-relaxed">
                        Resetting the counter will restart order numbers from 001. This action is usually performed at the start of each business day.
                    </p>
                </div>

                {/* Multi-Branch Dashboard (SuperAdmin Only - Hidden when branch selected as per user request) */}
                {role === 'superadmin' && activeBranchId === 'all' && branches.length > 0 && (
                    <div className="mt-8 pt-8 border-t border-border-subtle">
                        <div className="flex items-center gap-3 mb-6">
                            <Building2 className="text-primary size-5" />
                            <h3 className="text-sm font-black text-text-main uppercase tracking-widest">Multi-Branch Counter Dashboard</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {/* Special Global Entry */}
                            <div className="p-4 bg-surface-light rounded-2xl border border-border-subtle flex flex-col gap-3">
                                <div className="flex items-center justify-between">
                                    <div className="flex flex-col gap-0.5">
                                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Global Sequence</span>
                                        <div className="flex items-center gap-1 opacity-60">
                                            <Calendar size={8} className="text-primary" />
                                            <span className="text-[8px] font-bold text-text-muted uppercase tracking-tighter">
                                                {settings.businessDate}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="size-2 rounded-full bg-primary animate-pulse shadow-[0_0_10px_rgba(var(--color-primary),0.5)]"></div>
                                </div>
                                <div className="flex items-end justify-between">
                                    <span className="text-2xl font-black text-text-main leading-none">
                                        {currentCounter}
                                    </span>
                                    <button
                                        onClick={() => setShowCounterResetConfirm(true)}
                                        className="p-2 text-text-muted hover:text-primary transition-all cursor-pointer"
                                        title="Reset Global Counter"
                                    >
                                        <RefreshCw size={14} />
                                    </button>
                                </div>
                            </div>

                            {/* Branch Entries */}
                            {branches.map(branch => (
                                <BranchCounterCard 
                                    key={branch.id} 
                                    branch={branch} 
                                    isActive={false} // Only relevant if 'all' is selected, otherwise we hide dashboard
                                    onReset={() => {
                                        setBranchToReset({ id: branch.id, name: branch.name });
                                    }}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {/* Active Branch Counter View */}
                {selectedBranch && activeBranchId !== 'all' && (
                    <div className="mt-8 pt-8 border-t border-border-subtle">
                         <div className="flex items-center gap-3 mb-6">
                            <div className="p-2 bg-primary/10 rounded-xl">
                                <Building2 className="text-primary size-4" />
                            </div>
                            <h3 className="text-sm font-black text-text-main uppercase tracking-widest">Selected Branch Counter</h3>
                        </div>
                        <div className="max-w-md">
                            <BranchCounterCard 
                                branch={selectedBranch as Branch} 
                                isActive={false}
                                isSelectedView={true}
                                onReset={() => setShowCounterResetConfirm(true)}
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* Operation Date Settings */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                    <Calendar className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Operation Date</h2>
                </div>

                <div className="mt-6 p-6 bg-primary/5 rounded-2xl border border-primary/20 flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="flex-1 space-y-2">
                        <h3 className="text-primary font-black uppercase text-xs tracking-widest flex items-center gap-2">
                            <Calendar className="size-4" />
                            Official Business Date
                        </h3>
                        <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide leading-relaxed">
                            All orders placed will be tagged with this date for accounting. <span className="text-primary font-black">Change this daily</span> before starting operations.
                        </p>
                    </div>
                    <div className="w-full md:w-auto flex flex-col md:flex-row items-center gap-4">
                        <div className="px-6 py-4 bg-surface-lighter border-2 border-border-subtle rounded-2xl flex items-center gap-3 shadow-inner">
                            <Calendar className="size-5 text-primary" />
                            <div className="flex flex-col">
                                <span className="text-[8px] font-black text-text-muted uppercase">ACTIVE BUSINESS DATE</span>
                                <span className="text-sm font-black text-text-main">{settings.businessDate}</span>
                            </div>
                        </div>

                        <button
                            onClick={() => setShowBusinessDateModal(true)}
                            className="w-full md:w-auto px-8 py-4 bg-primary text-black font-black uppercase tracking-widest rounded-2xl hover:scale-[1.02] active:scale-95 transition-all shadow-xl shadow-primary/30 cursor-pointer flex items-center justify-center gap-3 group relative overflow-hidden"
                        >
                            <Calendar className="size-5 group-hover:rotate-12 transition-transform" />
                            <div className="flex flex-col items-start leading-none text-left">
                                <span className="text-[11px] font-black uppercase tracking-tighter">
                                    Update Date & Sync
                                </span>
                                <span className="text-[8px] opacity-70 font-bold uppercase">Generate Shift Report</span>
                            </div>
                        </button>
                    </div>
                </div>

                {/* Auto Date Reset Config */}
                <div className="mt-6 border-t border-border-subtle/50 pt-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Mode Toggle */}
                        <div className="p-5 bg-surface-light rounded-2xl border border-border-subtle flex flex-col justify-between">
                            <div className="space-y-1 mb-4">
                                <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Business Date Mode</span>
                                <p className="text-[9px] text-text-muted font-medium">Choose between Manual or Automatic day-end transition</p>
                            </div>
                            <div className="relative group/mode">
                                <select
                                    value={selectedBranch ? (selectedBranch.businessDateMode || 'manual') : (settings.businessDateMode || 'manual')}
                                    onChange={(e) => handleModeChange(e.target.value as 'manual' | 'auto')}
                                    className="w-full bg-surface-lighter border border-border-subtle text-text-main text-[10px] font-black uppercase tracking-widest rounded-xl py-3 px-4 outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/10 transition-all cursor-pointer appearance-none"
                                >
                                    <option value="manual">Manual Transition</option>
                                    <option value="auto">Automatic (Auto) Transition</option>
                                </select>
                                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-text-muted group-hover/mode:text-primary transition-colors">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                                </div>
                            </div>
                        </div>

                        {/* Reset Time Selector */}
                        <div className={`p-5 bg-surface-light rounded-2xl border border-border-subtle flex flex-col justify-between transition-all duration-300 ${
                            (selectedBranch ? (selectedBranch.businessDateMode || 'manual') : (settings.businessDateMode || 'manual')) === 'auto'
                                ? 'opacity-100'
                                : 'opacity-40 pointer-events-none'
                        }`}>
                            <div className="space-y-1 mb-4">
                                <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Auto Transition Time</span>
                                <p className="text-[9px] text-text-muted font-medium">Daily wall-clock time to auto-close the business day</p>
                            </div>
                            <div>
                                <input
                                    type="time"
                                    value={selectedBranch ? (selectedBranch.businessDateResetTime || '07:00') : (settings.businessDateResetTime || '07:00')}
                                    onChange={(e) => handleResetTimeChange(e.target.value)}
                                    className="w-full bg-surface-lighter border border-border-subtle text-text-main text-[11px] font-black uppercase tracking-widest rounded-xl py-2.5 px-4 outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/10 transition-all cursor-pointer"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Render Modal */}
                <BusinessDateModal
                    isOpen={showBusinessDateModal}
                    isLoading={isResetting}
                    onClose={() => setShowBusinessDateModal(false)}
                    onConfirm={updateBusinessDateAndReport}
                    onGenerateOnly={handleGenerateReportOnly}
                    currentDate={settings.businessDate}
                    branchId={(activeBranchId && activeBranchId !== 'all') ? activeBranchId : undefined}
                    branchName={activeBranchId === 'all' ? 'All Branches' : (selectedBranch?.name || 'Global')}
                />
            </div>

            {/* Protocols */}
            {selectedBranch ? (
                <div className="flex flex-col gap-6">
                    <OperationalProtocol 
                        settings={selectedBranch as any} 
                        setSettings={(val: any) => setSelectedBranch(prev => prev ? ({...prev, ...val}) : null)} 
                    />
                    <DispatchProtocol 
                        settings={selectedBranch as any} 
                        setSettings={(val: any) => setSelectedBranch(prev => prev ? ({...prev, ...val}) : null)} 
                    />
                </div>
            ) : (
                <div className="flex flex-col gap-6">
                    <OperationalProtocol settings={settings} setSettings={setSettings} />
                    <DispatchProtocol settings={settings} setSettings={setSettings} />
                </div>
            )}
            
            {!selectedBranch && role === 'superadmin' && (
                <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                    <MaintenanceProtocol role={role} maintenancePin={maintenancePin || ''} setMaintenancePin={setMaintenancePin} />
                </div>
            )}

            {/* Daily Schedule */}
            <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 pb-4 border-b border-border-subtle gap-4">
                    <div className="flex flex-col md:flex-row md:items-center gap-4">
                        <div className="flex items-center gap-3">
                            <Calendar className="text-primary size-6" />
                            <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Schedule</h2>
                        </div>
                        <button
                            type="button"
                            onClick={applyMondayToAll}
                            className="w-fit text-[9px] md:text-[10px] font-black text-primary px-3 py-2 rounded-lg border border-primary/20 hover:bg-primary/10 transition-colors uppercase tracking-widest flex items-center gap-2 cursor-pointer"
                        >
                            <Copy className="size-3" />
                            Apply Mon to All
                        </button>
                    </div>
                    <FeatureToggle feature="orderCutoff">
                        <div className="flex items-center justify-between md:justify-end gap-4 w-full md:w-auto p-3 bg-surface-light rounded-xl border border-border-subtle">
                            <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Order Cutoff</label>
                            <div className="flex items-center gap-2">
                                <input
                                    type="number"
                                    value={selectedBranch ? (selectedBranch.orderCutoffMinutes ?? settings.orderCutoffMinutes ?? 30) : (settings.orderCutoffMinutes ?? 30)}
                                    onChange={(e) => {
                                        const val = parseInt(e.target.value);
                                        if (selectedBranch) {
                                            setSelectedBranch({ ...selectedBranch, orderCutoffMinutes: val });
                                        } else {
                                            setSettings({ ...settings, orderCutoffMinutes: val });
                                        }
                                    }}
                                    className="w-12 md:w-16 bg-surface-lighter border border-border-subtle rounded-lg p-2 text-text-main text-center font-bold text-xs"
                                />
                                <span className="text-[10px] text-text-muted font-bold uppercase">Mins</span>
                            </div>
                        </div>
                    </FeatureToggle>
                </div>

                <div className="space-y-3 md:space-y-4">
                    {DAYS_LIST.map(day => {
                        const daySchedule = (selectedBranch?.operatingDays?.[day]) || 
                                             (settings.operatingDays && settings.operatingDays[day]) || 
                                             DEFAULT_SCHEDULE;
                        return (
                        <div key={day} className={`flex flex-col lg:grid lg:grid-cols-4 gap-4 p-4 md:p-6 rounded-2xl md:rounded-3xl border transition-all ${daySchedule.isOpen ? 'bg-surface-light border-border-subtle' : 'bg-red-500/5 border-red-500/10 opacity-60 grayscale'
                            }`}>
                            <div className="flex items-center justify-between lg:justify-start gap-4">
                                <div className="flex items-center gap-3">
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={daySchedule.isOpen ?? true}
                                            onChange={(e) => updateDaySchedule(day, 'isOpen', e.target.checked)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-10 h-5.5 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                                    </label>
                                    <span className="text-xs md:text-sm font-black text-text-main uppercase tracking-wide">{day}</span>
                                </div>
                                <span className={`lg:hidden text-[8px] font-black px-2 py-1 rounded-full border ${daySchedule.isOpen ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-red-500/10 border-red-500/20 text-red-500'
                                    } uppercase tracking-widest`}>
                                    {daySchedule.isOpen ? 'Open' : 'Holiday'}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 lg:contents gap-4">
                                <div className="space-y-1">
                                    <label className="text-[8px] font-bold text-text-muted uppercase">Open</label>
                                    <input
                                        type="time"
                                        disabled={!daySchedule.isOpen}
                                        value={daySchedule.openingTime || ''}
                                        onChange={(e) => updateDaySchedule(day, 'openingTime', e.target.value)}
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-2.5 text-text-main font-bold text-xs"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[8px] font-bold text-text-muted uppercase">Close</label>
                                    <input
                                        type="time"
                                        disabled={!daySchedule.isOpen}
                                        value={daySchedule.closingTime || ''}
                                        onChange={(e) => updateDaySchedule(day, 'closingTime', e.target.value)}
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-2.5 text-text-main font-bold text-xs"
                                    />
                                </div>
                            </div>

                            <div className="hidden lg:flex items-center justify-end">
                                <span className={`text-[10px] font-black px-3 py-1.5 rounded-full border ${daySchedule.isOpen ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-red-500/10 border-red-500/20 text-red-500'
                                    } uppercase tracking-widest`}>
                                    {daySchedule.isOpen ? 'Operational' : 'Holiday'}
                                </span>
                            </div>
                        </div>
                    );})}
                </div>
            </div>


            {/* Kitchen Sections */}
            <FeatureToggle feature="kitchenSections">
                <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl relative overflow-hidden group">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                        <ChefHat className="text-primary size-6" />
                        <div>
                            <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">
                                {selectedBranch ? `Kitchen Workflow - ${selectedBranch.name}` : 'Global Kitchen Workflow'}
                            </h2>
                            {selectedBranch && (
                                <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-0.5">Managing stations for this branch only</p>
                            )}
                        </div>
                    </div>
                    <KitchenSections branchId={selectedBranch?.id || 'all'} />
                </div>
            </FeatureToggle>





            {/* Success Message Mobile */}
            {
                message && (
                    <div className={`fixed bottom-6 left-4 right-4 md:left-1/2 md:right-auto md:-translate-x-1/2 flex items-center justify-center gap-3 px-6 py-4 rounded-2xl border backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 z-[100] ${message.includes('success') || message.includes('applied') || message.includes('OPEN') || message.includes('CLOSED') ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500'
                        }`}>
                        {message.includes('success') || message.includes('applied') || message.includes('OPEN') || message.includes('CLOSED') ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
                        <span className="text-xs font-bold">{message}</span>
                    </div>
                )
            }

            {/* Modals */}
            <ConfirmationModal
                isOpen={showStatusConfirm}
                onClose={() => setShowStatusConfirm(false)}
                onConfirm={confirmStatusToggle}
                title={tempStatusToggle ? "Open Restaurant?" : "Close Restaurant?"}
                message={tempStatusToggle ? "Are you sure you want to open the restaurant for orders?" : "Caution: This will stop all incoming orders immediately. Are you sure?"}
                confirmText={tempStatusToggle ? "Open Now" : "Close Now"}
                variant={tempStatusToggle ? "primary" : "danger"}
            />

            <ConfirmationModal
                isOpen={showSaveConfirm}
                onClose={() => setShowSaveConfirm(false)}
                onConfirm={performSave}
                title="Save Changes"
                message="Are you sure you want to update the restaurant operational parameters?"
                confirmText="Yes, Save All"
                variant="primary"
                isLoading={saving}
            />

            <ResetCounterModal
                isOpen={showCounterResetConfirm}
                onClose={() => setShowCounterResetConfirm(false)}
                onConfirm={() => handleResetCounterFor()}
                isLoading={isResetting}
                currentCount={currentCounter}
                branchName={activeBranchId === 'all' ? 'All Branches' : (selectedBranch?.name || 'Global')}
            />

            <ConfirmationModal
                isOpen={!!branchToReset}
                onClose={() => setBranchToReset(null)}
                onConfirm={() => {
                    if (branchToReset) {
                        handleResetCounterFor(branchToReset.id, branchToReset.name);
                        setBranchToReset(null);
                    }
                }}
                title={`Reset ${branchToReset?.name || 'Branch'} Counter?`}
                message={`This will reset the order counter for ${branchToReset?.name || 'this branch'} back to 001. This action cannot be undone.`}
                confirmText="Reset Counter"
                variant="danger"
                isLoading={isResetting}
            />
        </div>

    );
}
