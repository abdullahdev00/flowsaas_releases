import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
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
    refreshPlan: () => void;
}

const PlanContext = createContext<PlanContextType | undefined>(undefined);

function safeToDate(timestamp: any): Date | null {
    if (!timestamp) return null;
    if (typeof timestamp.toDate === 'function') return timestamp.toDate();
    if (typeof timestamp.seconds === 'number') return new Timestamp(timestamp.seconds, timestamp.nanoseconds || 0).toDate();
    return null;
}

export function PlanProvider({ children }: { children: React.ReactNode }) {
    const [plan, setPlan] = useState<PlanDetails | null>(null);
    const [isExpired, setIsExpired] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const retryCount = useRef(0);

    useEffect(() => {
        let timeoutId: any = null;
        setLoading(true);

        const unsub = onSnapshot(doc(db, 'settings', 'plan'), (docSnapshot) => {
            if (docSnapshot.exists()) {
                const data = docSnapshot.data() as PlanDetails;
                setPlan(data);
                if (timeoutId) clearTimeout(timeoutId);

                const expiryDate = safeToDate(data.expiryDate);
                if (expiryDate) {
                    const now = new Date();
                    const isPastDate = expiryDate.getTime() <= now.getTime();
                    const isManualExpired = data.status === 'expired';

                    // Only expire if we are SURE it's past date or manual
                    if (isPastDate || isManualExpired) {
                        setIsExpired(true);
                    } else {
                        setIsExpired(false);
                        const timeUntilExpiry = expiryDate.getTime() - now.getTime();
                        // Refresh when it actually expires
                        if (timeUntilExpiry > 0 && timeUntilExpiry < 2147483647) {
                            timeoutId = setTimeout(() => setIsExpired(true), timeUntilExpiry);
                        }
                    }
                } else {
                    setIsExpired(data.status === 'expired');
                }
                setLoading(false);
                retryCount.current = 0;
            } else {
                // If doc doesn't exist, we wait because Firebase might be syncing
                if (retryCount.current < 5) { // Increased retries
                    retryCount.current++;
                    setTimeout(() => setRefreshTrigger(p => p + 1), 2000);
                } else {
                    // Only after 5 failed attempts (10+ seconds) we show expired
                    setPlan(null);
                    setIsExpired(true);
                    setLoading(false);
                }
            }
        }, (error) => {
            console.error("Plan check sync error:", error);
            if (retryCount.current < 5) {
                retryCount.current++;
                setTimeout(() => setRefreshTrigger(p => p + 1), 2000);
            } else {
                // If persistent error, we keep it as NOT expired but log it, 
                // unless it's a specific permission error which might imply disabled status.
                setLoading(false);
                // We keep isExpired false here to prevent locking out users due to internet fluctuations
            }
        });

        return () => {
            unsub();
            if (timeoutId) clearTimeout(timeoutId);
        };
    }, [refreshTrigger]);

    const refreshPlan = () => {
        setLoading(true);
        setRefreshTrigger(prev => prev + 1);
    };

    return (
        <PlanContext.Provider value={{ plan, isExpired, loading, refreshPlan }}>
            {children}
        </PlanContext.Provider>
    );
}

export function usePlan() {
    const context = useContext(PlanContext);
    if (!context) throw new Error('usePlan must be used within PlanProvider');
    return context;
}
