import React, { createContext, useContext, useState, useEffect } from 'react';
import { onSnapshot, collection, query, where, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface Features {
    loyaltyPoints: boolean;
    onlinePayments: boolean;
    tableOrdering: boolean;
    deliveryService: boolean;
    pickupService: boolean;
    promotions: boolean;
    menuGridMode: boolean;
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
    loading: boolean;
}

const ConfigContext = createContext<ConfigContextType | undefined>(undefined);

const DEFAULT_FEATURES: Features = {
    loyaltyPoints: true,
    onlinePayments: true,
    tableOrdering: true,
    deliveryService: true,
    pickupService: true,
    promotions: true,
    menuGridMode: true,
};

export function ConfigProvider({ children }: { children: React.ReactNode }) {
    const [features, setFeatures] = useState<Features>(DEFAULT_FEATURES);
    const [branding, setBranding] = useState({
        primaryColor: '#D4AF37',
        logoUrl: '',
        restaurantName: '',
        socials: {
            facebook: '',
            instagram: '',
            tiktok: '',
            youtube: '',
        },
        googleMapUrl: '',
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const businessId = import.meta.env.VITE_BUSINESS_ID;
        let unsub: (() => void) | null = null;

        // Modern unified query: if businessId is specified, query by businessId; otherwise fall back to first document
        const configQuery = businessId
            ? query(collection(db, 'clientConfigs'), where('businessId', '==', businessId), limit(1))
            : query(collection(db, 'clientConfigs'), limit(1));

        unsub = onSnapshot(configQuery, (snapshot) => {
            if (!snapshot.empty) {
                const data = snapshot.docs[0].data();
                if (data.features) setFeatures({ ...DEFAULT_FEATURES, ...data.features });
                if (data.branding) setBranding(prev => ({ ...prev, ...data.branding }));
            }
            setLoading(false);
        }, (error) => {
            console.error("Error syncing client config:", error);
            setLoading(false);
        });

        return () => {
            if (unsub) unsub();
        };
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
