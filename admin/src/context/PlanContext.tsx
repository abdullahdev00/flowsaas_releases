import React, { createContext, useContext, useState, useEffect } from 'react';
import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';

export interface PlanDetails {
    name: string;
    startDate: Timestamp;
    expiryDate: Timestamp;
    status: 'active' | 'expired';
    price?: number;
    billingCycle?: string;
}

interface PlanContextType {
    plan: PlanDetails | null;
    isExpired: boolean;
    loading: boolean;
}

const PlanContext = createContext<PlanContextType | undefined>(undefined);

export function PlanProvider({ children }: { children: React.ReactNode }) {
    const [plan, setPlan] = useState<PlanDetails | null>(null);
    const [isExpired, setIsExpired] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let timeoutId: any = null;

        const unsub = onSnapshot(doc(db, 'settings', 'plan'), (doc) => {
            if (doc.exists()) {
                const data = doc.data() as PlanDetails;
                setPlan(data);

                if (timeoutId) clearTimeout(timeoutId);

                if (data.expiryDate) {
                    const now = new Date();
                    const expiry = data.expiryDate.toDate();
                    const timeUntilExpiry = expiry.getTime() - now.getTime();

                    if (timeUntilExpiry > 0) {
                        setIsExpired(false || data.status === 'expired');

                        // Set a high-precision timeout for the exact moment of expiry
                        timeoutId = setTimeout(() => {
                            setIsExpired(true);
                        }, timeUntilExpiry);
                    } else {
                        setIsExpired(true);
                    }
                } else {
                    setIsExpired(false);
                }
            } else {
                setPlan(null);
                setIsExpired(true);
                if (timeoutId) clearTimeout(timeoutId);
            }
            setLoading(false);
        }, (error) => {
            console.error("Plan check error:", error);
            setLoading(false);
            setIsExpired(true);
            if (timeoutId) clearTimeout(timeoutId);
        });

        return () => {
            unsub();
            if (timeoutId) clearTimeout(timeoutId);
        };
    }, []);

    return (
        <PlanContext.Provider value={{ plan, isExpired, loading }}>
            {children}
        </PlanContext.Provider>
    );
}

export function usePlan() {
    const context = useContext(PlanContext);
    if (!context) throw new Error('usePlan must be used within PlanProvider');
    return context;
}
