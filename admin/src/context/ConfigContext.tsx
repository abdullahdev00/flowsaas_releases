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
}

interface ConfigContextType {
    features: Features;
    branding: {
        primaryColor: string;
        logoUrl: string;
        restaurantName: string;
    };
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
};

export function ConfigProvider({ children }: { children: React.ReactNode }) {
    const [features, setFeatures] = useState<Features>(DEFAULT_FEATURES);
    const [branding, setBranding] = useState({
        primaryColor: '#D4AF37',
        logoUrl: '',
        restaurantName: 'Hafiz Sons',
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Listen to global app features config in Firestore
        // Path: settings/config
        const unsub = onSnapshot(doc(db, 'settings', 'config'), (doc) => {
            if (doc.exists()) {
                const data = doc.data();
                if (data.features) setFeatures({ ...DEFAULT_FEATURES, ...data.features });
                if (data.branding) setBranding(prev => ({ ...prev, ...data.branding }));
            }
            setLoading(false);
        }, (error) => {
            console.error("Config fetch error:", error);
            setLoading(false);
        });

        return () => unsub();
    }, []);

    return (
        <ConfigContext.Provider value={{ features, branding, loading }}>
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
