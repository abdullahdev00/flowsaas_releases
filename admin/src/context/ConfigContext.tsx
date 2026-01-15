import React, { createContext, useContext, useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

interface Features {
    loyaltyPoints: boolean;
    inventoryManagement: boolean;
    expenseTracking: boolean;
    advancedAnalytics: boolean;
    onlineOrders: boolean;
    orderTaker: boolean;
    kitchenDisplay: boolean;
    dispatchPanel: boolean;
    directPrinting: boolean;
    barcodeScanner: boolean;
}

interface ConfigContextType {
    features: Features;
    branding: {
        primaryColor: string;
        logoUrl: string;
        restaurantName: string;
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
    } | null;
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
    barcodeScanner: true,
};

export function ConfigProvider({ children }: { children: React.ReactNode }) {
    const [features, setFeatures] = useState<Features>(DEFAULT_FEATURES);
    const [branding, setBranding] = useState({
        primaryColor: '#D4AF37',
        logoUrl: '',
        restaurantName: 'Hafiz Sons',
    });
    const [settings, setSettings] = useState<any>(null);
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
        const unsubSettings = onSnapshot(doc(db, 'settings', 'restaurant'), (doc) => {
            if (doc.exists()) {
                setSettings(doc.data());
            }
            setLoading(false);
        }, (error) => {
            console.error("Settings fetch error:", error);
            setLoading(false);
        });

        return () => {
            unsubConfig();
            unsubSettings();
        };
    }, []);

    return (
        <ConfigContext.Provider value={{ features, branding, settings, loading }}>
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
