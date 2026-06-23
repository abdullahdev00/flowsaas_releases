import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { doc, onSnapshot, Timestamp, collection, query, where, limit, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './AuthContext';
import CryptoJS from 'crypto-js';

const SECRET_KEY = import.meta.env.VITE_OFFLINE_PLAN_SECRET_KEY || 'techdine_pos_offline_secure_plan_key_2026';

function encryptPlan(data: PlanDetails): string | null {
    try {
        const jsonStr = JSON.stringify(data);
        return CryptoJS.AES.encrypt(jsonStr, SECRET_KEY).toString();
    } catch (e) {
        console.error("Failed to encrypt plan:", e);
        return null;
    }
}

function decryptPlan(encryptedStr: string): PlanDetails | null {
    try {
        const bytes = CryptoJS.AES.decrypt(encryptedStr, SECRET_KEY);
        const decryptedText = bytes.toString(CryptoJS.enc.Utf8);
        if (!decryptedText) return null;
        const data = JSON.parse(decryptedText);

        // Convert plain date objects back to Firestore Timestamps
        if (data.startDate && typeof data.startDate.seconds === 'number') {
            data.startDate = new Timestamp(data.startDate.seconds, data.startDate.nanoseconds || 0);
        }
        if (data.expiryDate && typeof data.expiryDate.seconds === 'number') {
            data.expiryDate = new Timestamp(data.expiryDate.seconds, data.expiryDate.nanoseconds || 0);
        }
        if (data.updatedAt && typeof data.updatedAt.seconds === 'number') {
            data.updatedAt = new Timestamp(data.updatedAt.seconds, data.updatedAt.nanoseconds || 0);
        }

        return data as PlanDetails;
    } catch (e) {
        console.error("Failed to decrypt plan:", e);
        return null;
    }
}

export interface PlanDetails {
    planId?: string;
    businessId?: string;
    name: string;
    startDate: Timestamp;
    expiryDate: Timestamp;
    status: 'active' | 'expired' | 'warning';
    isLifetime?: boolean;
    price?: number;
    billingCycle?: string;
    maxBranches?: number;
    allowedPermissions?: string[];
    businessType?: string;
    features?: {
        cloudBackup?: boolean;
        [key: string]: any;
    };
    updatedAt?: Date | Timestamp | any;
    updatedBy?: string;
    devNumber?: string;
    _docId?: string;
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
    const { user, businessId } = useAuth();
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

        // 1. Try to load local decrypted plan immediately to start software instantly offline
        const cachedPlanStr = localStorage.getItem(`techdine_local_plan_${businessId || 'default'}`);
        if (cachedPlanStr) {
            const cachedPlan = decryptPlan(cachedPlanStr);
            if (cachedPlan) {
                setPlan(cachedPlan);
                if (cachedPlan.isLifetime) {
                    setIsExpired(false);
                } else {
                    const expiryDate = safeToDate(cachedPlan.expiryDate);
                    if (expiryDate) {
                        const now = new Date();
                        const isPastDate = expiryDate.getTime() <= now.getTime();
                        const isManualExpired = cachedPlan.status === 'expired';
                        setIsExpired(isPastDate || isManualExpired);
                    } else {
                        setIsExpired(cachedPlan.status === 'expired');
                    }
                }
                setLoading(false); // Disable initial loading block immediately
            }
        }

        // Build query: if businessId is available, filter by it; otherwise get first doc
        const planQuery = businessId
            ? query(collection(db, 'clientPlans'), where('businessId', '==', businessId), limit(1))
            : query(collection(db, 'clientPlans'), limit(1));

        // Safety Timeout: If loading takes more than 6 seconds, force it to false
        safetyTimeout = setTimeout(async () => {
            const nextLoadingState = await new Promise<boolean>((resolve) => {
                setLoading(prev => {
                    resolve(prev);
                    return prev;
                });
            });
            if (nextLoadingState) {
                setLoading(false);
                // Attempt one-shot read as fallback in background
                try {
                    getDocs(planQuery).then(async (snap) => {
                        if (!snap.empty) {
                            const pData = { ...snap.docs[0].data() as PlanDetails, _docId: snap.docs[0].id };
                            setPlan(pData);
                            const encrypted = encryptPlan(pData);
                            if (encrypted) {
                                localStorage.setItem(`techdine_local_plan_${businessId || 'default'}`, encrypted);
                            }
                        } else {
                            // Legacy fallback: try old settings/plan path
                            const { getDocFromServer } = await import('firebase/firestore');
                            const legacySnap = await getDocFromServer(doc(db, 'settings', 'plan'));
                            if (legacySnap.exists()) {
                                const pData = legacySnap.data() as PlanDetails;
                                setPlan(pData);
                                const encrypted = encryptPlan(pData);
                                if (encrypted) {
                                    localStorage.setItem(`techdine_local_plan_${businessId || 'default'}`, encrypted);
                                }
                            } else {
                                setIsExpired(true);
                            }
                        }
                    }).catch((e) => {
                        console.error("Plan recovery failed:", e);
                        setIsExpired(true);
                    });
                } catch (e) {
                    console.error("Plan recovery failed:", e);
                    setIsExpired(true);
                }
            }
        }, 6000);

        const unsub = onSnapshot(planQuery, async (snapshot) => {
            if (!snapshot.empty) {
                if (safetyTimeout) clearTimeout(safetyTimeout);
                const docData = snapshot.docs[0].data() as PlanDetails;
                const data = { ...docData, _docId: snapshot.docs[0].id };
                setPlan(data);
                
                // Cache locally
                const encrypted = encryptPlan(data);
                if (encrypted) {
                    localStorage.setItem(`techdine_local_plan_${businessId || 'default'}`, encrypted);
                }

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
                // Try legacy fallback
                try {
                    const legacySnap = await getDocs(query(collection(db, 'clientPlans'), limit(1)));
                    if (!legacySnap.empty) {
                        if (safetyTimeout) clearTimeout(safetyTimeout);
                        const docData = legacySnap.docs[0].data() as PlanDetails;
                        const pData = { ...docData, _docId: legacySnap.docs[0].id };
                        setPlan(pData);

                        const encrypted = encryptPlan(pData);
                        if (encrypted) {
                            localStorage.setItem(`techdine_local_plan_${businessId || 'default'}`, encrypted);
                        }

                        if (docData.isLifetime) {
                            setIsExpired(false);
                        } else {
                            const expiryDate = safeToDate(docData.expiryDate);
                            if (expiryDate) {
                                setIsExpired(expiryDate.getTime() <= new Date().getTime() || docData.status === 'expired');
                            } else {
                                setIsExpired(docData.status === 'expired');
                            }
                        }
                        setLoading(false);
                    } else {
                        // Really no plan — try old settings/plan
                        const { getDoc } = await import('firebase/firestore');
                        const oldSnap = await getDoc(doc(db, 'settings', 'plan'));
                        if (oldSnap.exists()) {
                            if (safetyTimeout) clearTimeout(safetyTimeout);
                            const pData = oldSnap.data() as PlanDetails;
                            setPlan(pData);

                            const encrypted = encryptPlan(pData);
                            if (encrypted) {
                                localStorage.setItem(`techdine_local_plan_${businessId || 'default'}`, encrypted);
                            }

                            setLoading(false);
                        } else {
                            setLoading(false);
                            setIsExpired(true);
                        }
                    }
                } catch (_e) {
                    console.error("Error in fallback plan fetch:", _e);
                    setLoading(false);
                    setIsExpired(true);
                }
                retryCount.current++;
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
    }, [refreshTrigger, user?.uid, businessId]);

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
