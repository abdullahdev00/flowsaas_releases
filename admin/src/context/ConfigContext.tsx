import React, { createContext, useContext, useState, useEffect } from 'react';
import { doc, onSnapshot, collection, query, where, limit, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useNotificationStore } from '../store/useNotificationStore';

export interface Features {
    loyaltyPoints: boolean;
    inventoryManagement: boolean;
    expenseTracking: boolean;
    advancedAnalytics: boolean;
    onlineOrders: boolean;
    orderTaker: boolean;
    kitchenDisplay: boolean;
    dispatchPanel: boolean;
    directPrinting: boolean;
    kitchenSections: boolean;
    speechSearch: boolean;
    menuGridMode: boolean;
    taxIntegration: boolean;
    advancedAccounting: boolean;
    promoSystems: boolean;
    vipProtocol: boolean;
    orderCutoff: boolean;
    marketplace: boolean;
    localServer: boolean;
    receiptQrPayment: boolean;
    cloudBackup: boolean;
    cloudBackupStorage: boolean;
    scanCentricMode: boolean;
    barcodePrinting?: boolean;
    dealPriceAdjustments?: boolean;
    defaultProtocol?: 'sqlite' | 'mongoose' | 'electron' | 'print_bridge' | 'cloud' | string;
    defaultSqlite?: boolean;
    defaultMongoose?: boolean;
    defaultMongo?: boolean;
    defaultElectron?: boolean;
    defaultPrintBridge?: boolean;
    defaultCloud?: boolean;
    sqliteProtocolAllowed?: boolean;
    sqliteServerProtocolAllowed?: boolean;
    mongoProtocolAllowed?: boolean;
    electronBridgeAllowed?: boolean;
    printBridgeAllowed?: boolean;
    lockProtocolMode?: boolean;
    callerIdDetection?: boolean;
    cartItemDiscount?: boolean;
    riderLocationPinning?: boolean;
    dataImport?: boolean;
    urduSupport?: boolean;
}

interface ConfigContextType {
    features: Features;
    branding: {
        primaryColor: string;
        logoUrl?: string;
        logoBase64?: string;
        restaurantName: string;
        socials?: {
            facebook?: string;
            instagram?: string;
            tiktok?: string;
            youtube?: string;
        };
        googleMapUrl?: string;
    };
    settings: {
        restaurantName?: string;
        address?: string;
        phone?: string;
        taxEnabled?: boolean;
        taxPercentage?: number;
        packagingCharges?: number;
        deliveryCharges?: number;
        freeDeliveryMinOrder?: number;
        minimumOrderAmount?: number;
        businessDate?: string;
        maintenancePin?: string;
        isOpen?: boolean;
        defaultOrderStatus?: string;
        taxConfig?: {
            authority: 'FBR' | 'PRA' | 'NONE';
            posId: string;
            licenseKey: string;
            sandboxUrl: string;
            productionUrl: string;
            environment: 'sandbox' | 'production';
            ntn: string;
            strn: string;
            autoSync?: boolean;
        };
        businessId?: string;
        orderVerification?: {
            staff?: boolean;
            customer?: boolean;
        };
        deliveryPartners?: string[];
        vipThresholdSpend?: number;
        vipThresholdOrders?: number;
        dispatchSettings?: any;
    } | null;
    receiptSettings: any;
    securityConfig: any;
    loading: boolean;
}

const ConfigContext = createContext<ConfigContextType | undefined>(undefined);

const DEFAULT_FEATURES: Features = {
    loyaltyPoints: true,
    inventoryManagement: true,
    expenseTracking: true,
    advancedAnalytics: true,
    onlineOrders: true,
    orderTaker: true,
    kitchenDisplay: true,
    dispatchPanel: true,
    directPrinting: true,
    kitchenSections: true,
    speechSearch: true,
    menuGridMode: true,
    taxIntegration: false,
    advancedAccounting: true,
    promoSystems: true,
    vipProtocol: true,
    orderCutoff: true,
    marketplace: true,
    localServer: true,
    receiptQrPayment: false,
    cloudBackup: false,
    cloudBackupStorage: false,
    scanCentricMode: false,
    barcodePrinting: false,
    dealPriceAdjustments: true,
    sqliteProtocolAllowed: true,
    sqliteServerProtocolAllowed: true,
    mongoProtocolAllowed: true,
    electronBridgeAllowed: true,
    printBridgeAllowed: true,
    lockProtocolMode: false,
    callerIdDetection: false,
    cartItemDiscount: true,
    riderLocationPinning: true,
    dataImport: true,
    urduSupport: true,
};

import { useAuth } from './AuthContext';
import { usePlan } from './PlanContext';
import { useLocalServerStore } from '../store/useLocalServerStore';

export function ConfigProvider({ children }: { children: React.ReactNode }) {
    const { activeBranchId, businessId } = useAuth();
    const { plan } = usePlan();
    const { isMongoLocalEnabled, mongoIp, isSqliteLocalEnabled } = useLocalServerStore();
    const [baseFeatures, setBaseFeatures] = useState<Features>(DEFAULT_FEATURES);
    const [branchFeatures, setBranchFeatures] = useState<Partial<Features>>({});
    const [features, setFeatures] = useState<Features>(DEFAULT_FEATURES);
    const [branding, setBranding] = useState({
        primaryColor: '#D4AF37',
        logoUrl: '',
        restaurantName: 'Restaurant Name',
        socials: {
            facebook: '',
            instagram: '',
            tiktok: '',
            youtube: '',
        },
        googleMapUrl: '',
    });
    const [settings, setSettings] = useState<any>(null);
    const [receiptSettings, setReceiptSettings] = useState<any>(null);
    const [securityConfig, setSecurityConfig] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (isMongoLocalEnabled || isSqliteLocalEnabled) return; // Skip Firestore listeners in local modes

        let unsubConfig: (() => void) | null = null;
        let unsubSettings: (() => void) | null = null;
        let unsubBranch: (() => void) | null = null;

        const triggerConfigLegacyFallback = () => {
            // Modern fallback: read first available document in clientConfigs
            const configQueryFallback = query(collection(db, 'clientConfigs'), limit(1));
            unsubConfig = onSnapshot(configQueryFallback, (snapshot) => {
                if (!snapshot.empty) {
                    const data = snapshot.docs[0].data();
                    if (data.features) setBaseFeatures({ ...DEFAULT_FEATURES, ...data.features });
                    if (data.branding) setBranding(prev => ({ ...prev, ...data.branding }));
                } else {
                    // True legacy fallback: read from settings/config path
                    onSnapshot(doc(db, 'settings', 'config'), (snap) => {
                        if (snap.exists()) {
                            const data = snap.data();
                            if (data.features) setBaseFeatures({ ...DEFAULT_FEATURES, ...data.features });
                            if (data.branding) setBranding(prev => ({ ...prev, ...data.branding }));
                        }
                    });
                }
            });
        };

        if (businessId) {
            const configQuery = query(
                collection(db, 'clientConfigs'),
                where('businessId', '==', businessId),
                limit(1)
            );
            unsubConfig = onSnapshot(configQuery, (snapshot) => {
                if (!snapshot.empty) {
                    const data = snapshot.docs[0].data();
                    if (data.features) setBaseFeatures({ ...DEFAULT_FEATURES, ...data.features });
                    if (data.branding) setBranding(prev => ({ ...prev, ...data.branding }));
                } else {
                    triggerConfigLegacyFallback();
                }
            }, (error) => {
                console.error("clientConfigs listener error, falling back to modern default:", error);
                triggerConfigLegacyFallback();
            });
        } else {
            triggerConfigLegacyFallback();
        }

        const mergeBranchOverrides = (globalData: any) => {
            if (activeBranchId && activeBranchId !== 'all') {
                if (unsubBranch) unsubBranch();
                unsubBranch = onSnapshot(doc(db, 'branches', activeBranchId), (branchSnap) => {
                    if (branchSnap.exists()) {
                        const branchData = branchSnap.data();
                        setSettings({
                            ...globalData,
                            ...branchData,
                            businessDate: branchData.businessDate || globalData.businessDate
                        });
                    } else {
                        setSettings(globalData);
                    }
                });
            } else {
                setSettings(globalData);
            }
        };

        const triggerRestaurantLegacyFallback = () => {
            // Modern fallback: read first available document in restaurantSettings
            const settingsQueryFallback = query(collection(db, 'restaurantSettings'), limit(1));
            unsubSettings = onSnapshot(settingsQueryFallback, (snapshot) => {
                if (!snapshot.empty) {
                    mergeBranchOverrides(snapshot.docs[0].data());
                } else {
                    // True legacy fallback: read from settings/restaurant path
                    onSnapshot(doc(db, 'settings', 'restaurant'), (snap) => {
                        if (snap.exists()) {
                            mergeBranchOverrides(snap.data());
                        }
                    });
                }
            });
        };

        if (businessId) {
            const settingsQuery = query(
                collection(db, 'restaurantSettings'),
                where('businessId', '==', businessId),
                limit(1)
            );
            unsubSettings = onSnapshot(settingsQuery, (snapshot) => {
                if (!snapshot.empty) {
                    mergeBranchOverrides(snapshot.docs[0].data());
                } else {
                    triggerRestaurantLegacyFallback();
                }
            }, (error) => {
                console.error("restaurantSettings listener error, falling back to modern default:", error);
                triggerRestaurantLegacyFallback();
            });
        } else {
            triggerRestaurantLegacyFallback();
        }

        // --- Receipt Settings Listener (new collection: receiptSettings, filtered by businessId) ---
        let unsubReceipt: (() => void) | null = null;
        let safetyTimeout: any = null;

        const setupReceiptListener = () => {
            // Build query: if businessId is available, filter by it; otherwise get first doc
            const receiptQuery = businessId
                ? query(collection(db, 'receiptSettings'), where('businessId', '==', businessId), limit(1))
                : query(collection(db, 'receiptSettings'), limit(1));

            unsubReceipt = onSnapshot(receiptQuery, async (snapshot) => {
                if (safetyTimeout) clearTimeout(safetyTimeout);
                if (!snapshot.empty) {
                    const docData = snapshot.docs[0].data();
                    setReceiptSettings({ ...docData, _docId: snapshot.docs[0].id });
                } else {
                    // Legacy fallback: try reading from old settings/receipt path
                    try {
                        const { getDoc } = await import('firebase/firestore');
                        const legacySnap = await getDoc(doc(db, 'settings', 'receipt'));
                        if (legacySnap.exists()) {
                            setReceiptSettings(legacySnap.data());
                        }
                    } catch (_e) {
                        // Ignore legacy read failure
                    }
                }
                setLoading(false);
            }, (_error: any) => {
                if (safetyTimeout) clearTimeout(safetyTimeout);
                if (_error.code !== 'permission-denied') {
                    useNotificationStore.getState().addNotification({
                        title: 'Configuration Error',
                        message: 'Failed to load receipt settings. Please check your connection.',
                        type: 'error',
                        persistent: true
                    });
                }
                setLoading(false);
            });
        };

        // --- Security Settings Listener (collection: securityConfigs, filtered by businessId) ---
        let unsubSecurity: (() => void) | null = null;
        
        const setupSecurityListener = () => {
            if (!businessId) return;
            const securityQuery = query(collection(db, 'securityConfigs'), where('businessId', '==', businessId), limit(1));
            
            unsubSecurity = onSnapshot(securityQuery, (snapshot) => {
                if (!snapshot.empty) {
                    const docData = snapshot.docs[0].data();
                    setSecurityConfig({ ...docData, _docId: snapshot.docs[0].id });
                } else {
                    setSecurityConfig(null);
                }
            }, (_error: any) => {
                // Ignore permission denied or other errors silently for security
            });
        };

        safetyTimeout = setTimeout(async () => {
            const nextLoadingState = await new Promise<boolean>((resolve) => {
                setLoading(prev => {
                    resolve(prev);
                    return prev;
                });
            });
            if (nextLoadingState) {
                setLoading(false);
                // Attempt one-shot read as fallback in background (non-blocking)
                try {
                    const receiptQuery = businessId
                        ? query(collection(db, 'receiptSettings'), where('businessId', '==', businessId), limit(1))
                        : query(collection(db, 'receiptSettings'), limit(1));
                    getDocs(receiptQuery).then((snap) => {
                        if (!snap.empty) {
                            setReceiptSettings({ ...snap.docs[0].data(), _docId: snap.docs[0].id });
                        }
                    }).catch(() => {});
                } catch (_e) {
                    // Ignore
                }
            }
        }, 5000);

        setupReceiptListener();
        setupSecurityListener();

        return () => {
            if (safetyTimeout) clearTimeout(safetyTimeout);
            if (unsubConfig) unsubConfig();
            if (unsubSettings) unsubSettings();
            if (unsubReceipt) unsubReceipt();
            if (unsubSecurity) unsubSecurity();
            if (unsubBranch) unsubBranch();
        };
    }, [activeBranchId, businessId, isMongoLocalEnabled, isSqliteLocalEnabled]);

    // Local MongoDB Settings Polling Effect
    useEffect(() => {
        if (!isMongoLocalEnabled) return;

        let active = true;
        const targetIp = (mongoIp === 'localhost' || mongoIp === '127.0.0.1' || !mongoIp) ? '127.0.0.1' : mongoIp;
        const baseUrl = `http://${targetIp}:3001`;

        const fetchLocalConfigs = async () => {
            try {
                let ccData: any = { data: [] };
                let rsData: any = { data: [] };
                let rcData: any = { data: [] };
                let scData: any = { data: [] };
                let bData: any = { data: [] };

                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    const [cList, rList, rcList, sList, bList] = await Promise.all([
                        mongoService.find('clientconfigs'),
                        mongoService.find('restaurantsettings'),
                        mongoService.find('receiptsettings'),
                        mongoService.find('securityconfigs'),
                        mongoService.find('branches')
                    ]);
                    ccData = { data: cList };
                    rsData = { data: rList };
                    rcData = { data: rcList };
                    scData = { data: sList };
                    bData = { data: bList };
                } else {
                    const [ccRes, rsRes, rcRes, scRes, bRes] = await Promise.all([
                        fetch(`${baseUrl}/api/client_configs`),
                        fetch(`${baseUrl}/api/restaurant_settings`),
                        fetch(`${baseUrl}/api/receipt_settings`),
                        fetch(`${baseUrl}/api/security_configs`),
                        fetch(`${baseUrl}/api/branches`)
                    ]);

                    if (!active) return;

                    [ccData, rsData, rcData, scData, bData] = await Promise.all([
                        ccRes.ok ? ccRes.json() : { data: [] },
                        rsRes.ok ? rsRes.json() : { data: [] },
                        rcRes.ok ? rcRes.json() : { data: [] },
                        scRes.ok ? scRes.json() : { data: [] },
                        bRes.ok ? bRes.json() : { data: [] }
                    ]);
                }

                if (!active) return;

                // 1. Process Client Config
                const configs = ccData.data || [];
                const clientConfig = businessId 
                    ? configs.find((c: any) => c.businessId === businessId) || configs[0]
                    : configs[0];
                if (clientConfig) {
                    if (clientConfig.features) {
                        const newFeatures = { ...DEFAULT_FEATURES, ...clientConfig.features };
                        setBaseFeatures(prev => {
                            if (JSON.stringify(prev) === JSON.stringify(newFeatures)) return prev;
                            return newFeatures;
                        });
                    }
                    if (clientConfig.branding) {
                        setBranding(prev => {
                            const merged = { ...prev, ...clientConfig.branding };
                            if (JSON.stringify(prev) === JSON.stringify(merged)) return prev;
                            return merged;
                        });
                    }
                }

                // 2. Process Restaurant Settings and Merge Branch Overrides
                const allSettings = rsData.data || [];
                const globalSettings = businessId
                    ? allSettings.find((s: any) => s.id === businessId) || allSettings.find((s: any) => s.businessId === businessId) || allSettings[0]
                    : allSettings[0];

                if (globalSettings) {
                    const branches = bData.data || [];
                    const branchData = (activeBranchId && activeBranchId !== 'all')
                        ? branches.find((b: any) => b.id === activeBranchId)
                        : null;

                    if (branchData) {
                        const newSettings = {
                            ...globalSettings,
                            ...branchData,
                            businessDate: branchData.businessDate || globalSettings.businessDate
                        };
                        setSettings((prev: any) => {
                            if (JSON.stringify(prev) === JSON.stringify(newSettings)) return prev;
                            return newSettings;
                        });
                        const newBranchFeatures = branchData.features || {};
                        setBranchFeatures(prev => {
                            if (JSON.stringify(prev) === JSON.stringify(newBranchFeatures)) return prev;
                            return newBranchFeatures;
                        });
                    } else {
                        setSettings((prev: any) => {
                            if (JSON.stringify(prev) === JSON.stringify(globalSettings)) return prev;
                            return globalSettings;
                        });
                        setBranchFeatures(prev => {
                            if (Object.keys(prev).length === 0) return prev;
                            return {};
                        });
                    }
                } else {
                    setSettings(null);
                }

                // 3. Process Receipt Settings
                const allReceiptSettings = rcData.data || [];
                const localReceipt = businessId
                    ? allReceiptSettings.find((r: any) => r.businessId === businessId) || allReceiptSettings[0]
                    : allReceiptSettings[0];
                if (localReceipt) {
                    setReceiptSettings((prev: any) => {
                        if (JSON.stringify(prev) === JSON.stringify(localReceipt)) return prev;
                        return localReceipt;
                    });
                }

                // 4. Process Security Config
                const allSecurityConfigs = scData.data || [];
                const localSecurity = businessId
                    ? allSecurityConfigs.find((s: any) => s.businessId === businessId) || allSecurityConfigs[0]
                    : allSecurityConfigs[0];
                if (localSecurity) {
                    setSecurityConfig((prev: any) => {
                        if (JSON.stringify(prev) === JSON.stringify(localSecurity)) return prev;
                        return localSecurity;
                    });
                }

                setLoading(false);
            } catch (err) {
                console.warn('[ConfigContext] Failed to fetch config from local MongoDB:', err);
                setLoading(false);
            }
        };

        fetchLocalConfigs();
        const intervalId = setInterval(fetchLocalConfigs, 1500); // Poll every 1.5 seconds

        return () => {
            active = false;
            clearInterval(intervalId);
        };
    }, [isMongoLocalEnabled, mongoIp, activeBranchId, businessId]);

    // Local SQLite Settings Polling Effect
    useEffect(() => {
        if (!isSqliteLocalEnabled) return;

        let active = true;

        const fetchSqliteConfigs = async () => {
            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();

                if (!active) return;

                // 1. Process Client Config
                const ccRows = await sqliteService.query('SELECT data FROM clientconfigs');
                const configs = ccRows.map((r: any) => JSON.parse(r.data));
                const clientConfig = businessId 
                    ? configs.find((c: any) => c.businessId === businessId) || configs[0]
                    : configs[0];
                if (clientConfig) {
                    if (clientConfig.features) {
                        const newFeatures = { ...DEFAULT_FEATURES, ...clientConfig.features };
                        setBaseFeatures(prev => {
                            if (JSON.stringify(prev) === JSON.stringify(newFeatures)) return prev;
                            return newFeatures;
                        });
                    }
                    if (clientConfig.branding) {
                        setBranding(prev => {
                            const merged = { ...prev, ...clientConfig.branding };
                            if (JSON.stringify(prev) === JSON.stringify(merged)) return prev;
                            return merged;
                        });
                    }
                }

                // 2. Process Restaurant Settings and Merge Branch Overrides
                const rsRows = await sqliteService.query('SELECT data FROM restaurantsettings');
                const allSettings = rsRows.map((r: any) => JSON.parse(r.data));
                const globalSettings = businessId
                    ? allSettings.find((s: any) => s.businessId === businessId) || allSettings[0]
                    : allSettings[0];

                if (globalSettings) {
                    let branches: any[] = [];
                    try {
                        const bRows = await sqliteService.query('SELECT id, data FROM branches');
                        branches = bRows.map((r: any) => ({
                            id: r.id,
                            ...JSON.parse(r.data)
                        }));
                    } catch (e) {
                        // Table might not exist or be empty
                    }

                    const branchData = (activeBranchId && activeBranchId !== 'all')
                        ? branches.find((b: any) => b.id === activeBranchId)
                        : null;

                    if (branchData) {
                        const newSettings = {
                            ...globalSettings,
                            ...branchData,
                            businessDate: branchData.businessDate || globalSettings.businessDate
                        };
                        setSettings((prev: any) => {
                            if (JSON.stringify(prev) === JSON.stringify(newSettings)) return prev;
                            return newSettings;
                        });
                        const newBranchFeatures = branchData.features || {};
                        setBranchFeatures(prev => {
                            if (JSON.stringify(prev) === JSON.stringify(newBranchFeatures)) return prev;
                            return newBranchFeatures;
                        });
                    } else {
                        setSettings((prev: any) => {
                            if (JSON.stringify(prev) === JSON.stringify(globalSettings)) return prev;
                            return globalSettings;
                        });
                        setBranchFeatures(prev => {
                            if (Object.keys(prev).length === 0) return prev;
                            return {};
                        });
                    }
                } else {
                    setSettings(null);
                }

                // 3. Process Receipt Settings
                const rcRows = await sqliteService.query('SELECT data FROM receiptsettings');
                const allReceiptSettings = rcRows.map((r: any) => JSON.parse(r.data));
                const localReceipt = businessId
                    ? allReceiptSettings.find((r: any) => r.businessId === businessId) || allReceiptSettings[0]
                    : allReceiptSettings[0];
                if (localReceipt) {
                    setReceiptSettings((prev: any) => {
                        if (JSON.stringify(prev) === JSON.stringify(localReceipt)) return prev;
                        return localReceipt;
                    });
                }

                // 4. Process Security Config
                const scRows = await sqliteService.query('SELECT data FROM securityconfigs');
                const allSecurityConfigs = scRows.map((r: any) => JSON.parse(r.data));
                const localSecurity = businessId
                    ? allSecurityConfigs.find((s: any) => s.businessId === businessId) || allSecurityConfigs[0]
                    : allSecurityConfigs[0];
                if (localSecurity) {
                    setSecurityConfig((prev: any) => {
                        if (JSON.stringify(prev) === JSON.stringify(localSecurity)) return prev;
                        return localSecurity;
                    });
                }

                setLoading(false);
            } catch (err) {
                console.warn('[ConfigContext] Failed to fetch config from SQLite:', err);
                setLoading(false);
            }
        };

        fetchSqliteConfigs();
        const intervalId = setInterval(fetchSqliteConfigs, 2000); // Poll every 2 seconds

        return () => {
            active = false;
            clearInterval(intervalId);
        };
    }, [isSqliteLocalEnabled, activeBranchId, businessId]);

    // Listen to branch-specific features/overrides
    useEffect(() => {
        if (isMongoLocalEnabled || isSqliteLocalEnabled) return; // Managed by polling in local mode
        if (!activeBranchId || activeBranchId === 'all') {
            setBranchFeatures({});
            return;
        }
        const unsubBranch = onSnapshot(doc(db, 'branches', activeBranchId), (branchSnap) => {
            if (branchSnap.exists()) {
                const branchData = branchSnap.data();
                setBranchFeatures(branchData.features || {});
            } else {
                setBranchFeatures({});
            }
        }, (error) => {
            console.error("Error listening to branch features:", error);
            setBranchFeatures({});
        });
        return () => unsubBranch();
    }, [activeBranchId, isMongoLocalEnabled, isSqliteLocalEnabled]);

    // Merge base features, plan features, and branch overrides
    useEffect(() => {
        const mergedFeatures = {
            ...baseFeatures,
            ...plan?.features,
            ...branchFeatures
        };
        setFeatures(prev => {
            if (JSON.stringify(prev) === JSON.stringify(mergedFeatures)) return prev;
            return mergedFeatures;
        });
    }, [baseFeatures, plan?.features, branchFeatures]);

    // Force SQLite Cloud Sync off if cloudBackup is disabled
    useEffect(() => {
        if (features && features.cloudBackup === false) {
            const { isSqliteCloudSyncEnabled, setSqliteCloudSyncEnabled } = useLocalServerStore.getState();
            if (isSqliteCloudSyncEnabled) {
                setSqliteCloudSyncEnabled(false);
            }
        }
    }, [features]);

    return (
        <ConfigContext.Provider value={{ features, branding, settings, receiptSettings, securityConfig, loading }}>
            {children}
        </ConfigContext.Provider>
    );
}

export function useConfig() {
    const context = useContext(ConfigContext);
    if (!context) throw new Error('useConfig must be used within ConfigProvider');
    return context;
}

export function FeatureToggle({ feature, children, fallback = null }: {
    feature: keyof Features,
    children: React.ReactNode,
    fallback?: React.ReactNode
}) {
    const { features, loading } = useConfig();

    if (loading) return null;
    if (!features[feature]) return <>{fallback}</>;

    return <>{children}</>;
}
