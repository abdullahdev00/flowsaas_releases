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
}

interface ConfigContextType {
    features: Features;
    branding: {
        primaryColor: string;
        logoUrl: string;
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
};

import { useAuth } from './AuthContext';

export function ConfigProvider({ children }: { children: React.ReactNode }) {
    const { activeBranchId, businessId } = useAuth();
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
        // Listen to global app features config
        const unsubConfig = onSnapshot(doc(db, 'settings', 'config'), (doc) => {
            if (doc.exists()) {
                const data = doc.data();
                if (data.features) setFeatures({ ...DEFAULT_FEATURES, ...data.features });
                if (data.branding) setBranding(prev => ({ ...prev, ...data.branding }));
            }
        });

        // Listen to restaurant specific settings
        let unsubBranch: (() => void) | null = null;
        
        const unsubSettings = onSnapshot(doc(db, 'settings', 'restaurant'), (docSnap) => {
            if (docSnap.exists()) {
                const globalData = docSnap.data();
                
                // If we have an active branch, we need to merge its overrides
                if (activeBranchId && activeBranchId !== 'all') {
                    // Start listening to the branch document if not already
                    if (unsubBranch) unsubBranch();
                    
                    unsubBranch = onSnapshot(doc(db, 'branches', activeBranchId), (branchSnap) => {
                        if (branchSnap.exists()) {
                            const branchData = branchSnap.data();
                            // Merge: branch data overrides global data
                            setSettings({
                                ...globalData,
                                ...branchData,
                                // Special case: preserve some global fields if branch doesn't have them
                                businessDate: branchData.businessDate || globalData.businessDate
                            });
                        } else {
                            setSettings(globalData);
                        }
                    });
                } else {
                    setSettings(globalData);
                }
            }
        });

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
                // Attempt one-shot read as fallback
                try {
                    const receiptQuery = businessId
                        ? query(collection(db, 'receiptSettings'), where('businessId', '==', businessId), limit(1))
                        : query(collection(db, 'receiptSettings'), limit(1));
                    const snap = await getDocs(receiptQuery);
                    if (!snap.empty) {
                        setReceiptSettings({ ...snap.docs[0].data(), _docId: snap.docs[0].id });
                    }
                } catch (_e) {
                    // Ignore
                }
                setLoading(false);
            }
        }, 5000);

        setupReceiptListener();
        setupSecurityListener();

        return () => {
            if (safetyTimeout) clearTimeout(safetyTimeout);
            unsubConfig();
            unsubSettings();
            if (unsubReceipt) unsubReceipt();
            if (unsubSecurity) unsubSecurity();
            if (unsubBranch) unsubBranch();
        };
    }, [activeBranchId, businessId]);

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
