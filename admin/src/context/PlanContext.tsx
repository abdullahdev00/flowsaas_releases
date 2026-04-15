import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { doc, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './AuthContext';

export interface PlanDetails {
    planId?: string;
    name: string;
    startDate: Timestamp;
    expiryDate: Timestamp;
    status: 'active' | 'expired' | 'warning';
    isLifetime?: boolean;
    price?: number;
    billingCycle?: string;
    maxBranches?: number;
    allowedPermissions?: string[];
    updatedAt?: Date | Timestamp | any;
    updatedBy?: string;
    devNumber?: string;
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
    const { user } = useAuth();
    const [plan, setPlan] = useState<PlanDetails | null>(null);
    const [isExpired, setIsExpired] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const retryCount = useRef(0);

    useEffect(() => {
        if (!user) {
            setPlan(null);
            setLoading(false);
            return;
        }

        let timeoutId: any = null;
        let safetyTimeout: any = null;
        setLoading(true);
        retryCount.current = 0; // Reset retry count on user change or manual refresh

        // Safety Timeout: If loading takes more than 6 seconds, force it to false
        safetyTimeout = setTimeout(async () => {
            if (loading) {                
                try {
                    const { getDocFromServer } = await import('firebase/firestore');
                    const snap = await getDocFromServer(doc(db, 'settings', 'plan'));
                    if (snap.exists()) {
                        setPlan(snap.data() as PlanDetails);
                        setLoading(false);
                    } else {
                        setLoading(false);
                        setIsExpired(true);
                    }
                } catch (e) {
                    console.error("Plan recovery failed:", e);
                    setLoading(false);
                    setIsExpired(true);
                }
            }
        }, 6000);

        const unsub = onSnapshot(doc(db, 'settings', 'plan'), (docSnapshot) => {
            if (docSnapshot.exists()) {
                if (safetyTimeout) clearTimeout(safetyTimeout);
                const data = docSnapshot.data() as PlanDetails;
                setPlan(data);
                if (timeoutId) clearTimeout(timeoutId);

                if (data.isLifetime) {
                    setIsExpired(false);
                } else {
                    const expiryDate = safeToDate(data.expiryDate);
                    if (expiryDate) {
                        const now = new Date();
                        const isPastDate = expiryDate.getTime() <= now.getTime();
                        const isManualExpired = data.status === 'expired';

                        if (isPastDate || isManualExpired) {
                            setIsExpired(true);
                        } else {
                            setIsExpired(false);
                            const timeUntilExpiry = expiryDate.getTime() - now.getTime();
                            if (timeUntilExpiry > 0 && timeUntilExpiry < 2147483647) {
                                timeoutId = setTimeout(() => setIsExpired(true), timeUntilExpiry);
                            }
                        }
                    } else {
                        setIsExpired(data.status === 'expired');
                    }
                }
                setLoading(false);
                retryCount.current = 0;
            } else {
                if (retryCount.current < 2) {
                    retryCount.current++;
                } else {
                    // Don't kill loading immediately, let safetyTimeout handle the fallback
                }
            }
        }, (error) => {
            console.error("Plan sync error:", error);
            if (safetyTimeout) clearTimeout(safetyTimeout);
            setLoading(false);
            setIsExpired(true);
        });

        return () => {
            unsub();
            if (timeoutId) clearTimeout(timeoutId);
            if (safetyTimeout) clearTimeout(safetyTimeout);
        };
    }, [refreshTrigger, user?.uid]);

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
