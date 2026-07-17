import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import CryptoJS from 'crypto-js';

const SECRET_KEY = import.meta.env.VITE_OFFLINE_PLAN_SECRET_KEY || 'techdine_pos_offline_secure_plan_key_2026';

function encryptData(data: any): string | null {
    try {
        const jsonStr = JSON.stringify(data);
        return CryptoJS.AES.encrypt(jsonStr, SECRET_KEY).toString();
    } catch (e) {
        console.error("Failed to encrypt auth data:", e);
        return null;
    }
}

function decryptData(encryptedStr: string): any | null {
    try {
        const bytes = CryptoJS.AES.decrypt(encryptedStr, SECRET_KEY);
        const decryptedText = bytes.toString(CryptoJS.enc.Utf8);
        if (!decryptedText) return null;
        return JSON.parse(decryptedText);
    } catch (e) {
        console.error("Failed to decrypt auth data:", e);
        return null;
    }
}


interface AuthContextType {
    user: User | null;
    isAdmin: boolean;
    role: string | null;
    businessId: string | null;
    permissions: string[];
    categoryAccess: string[];
    deliveryMethodAccess: string[];
    financeAccountAccess: string[];
    branchAccess: string[];
    activeBranchId: string | null;
    setActiveBranchId: (id: string) => void;
    loading: boolean;
    name: string | null;
    walletBalance: number;
    shiftStart: string | null;
    shiftEnd: string | null;
    canAssignStaff: boolean;
    canEditOrder: boolean;
    canUpdateOrderStatus: boolean;
    canAddDiscount: boolean;
    canDeleteOrder: boolean;
    staffRoleAccess: string[];
    defaultFinanceAccount: string | null;
    requireOnlineVerification: boolean;
    stationId: string | null;
    allowedStatusUpdates: string[];
    allowedQuantityReductionStatuses: string[];
    websiteOrdersOnly: boolean;
    isDeveloper: boolean;
    isFirebaseLegacy: boolean;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    isAdmin: false,
    role: null,
    businessId: null,
    permissions: [],
    categoryAccess: [],
    deliveryMethodAccess: [],
    financeAccountAccess: [],
    branchAccess: [],
    activeBranchId: null,
    setActiveBranchId: () => { },
    loading: true,
    name: null,
    walletBalance: 0,
    shiftStart: null,
    shiftEnd: null,
    canAssignStaff: false,
    canEditOrder: false,
    canUpdateOrderStatus: false,
    canAddDiscount: false,
    canDeleteOrder: false,
    staffRoleAccess: [],
    defaultFinanceAccount: null,
    requireOnlineVerification: true,
    stationId: null,
    allowedStatusUpdates: [],
    allowedQuantityReductionStatuses: [],
    websiteOrdersOnly: false,
    isDeveloper: false,
    isFirebaseLegacy: false
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isAdmin, setIsAdmin] = useState(false);
    const [role, setRole] = useState<string | null>(null);
    const [businessId, setBusinessId] = useState<string | null>(null);
    const [permissions, setPermissions] = useState<string[]>([]);
    const [categoryAccess, setCategoryAccess] = useState<string[]>([]);
    const [deliveryMethodAccess, setDeliveryMethodAccess] = useState<string[]>([]);
    const [financeAccountAccess, setFinanceAccountAccess] = useState<string[]>([]);
    const [branchAccess, setBranchAccess] = useState<string[]>([]);
    const [activeBranchId, setActiveBranchIdState] = useState<string | null>(() => {
        return localStorage.getItem('pos_active_branch_id');
    });
    // Ref to track latest activeBranchId inside closures (prevents stale closure in onSnapshot)
    const activeBranchIdRef = useRef(activeBranchId);
    const [loading, setLoading] = useState(true);
    const [name, setName] = useState<string | null>(null);
    const [walletBalance, setWalletBalance] = useState(0);
    const [shiftStart, setShiftStart] = useState<string | null>(null);
    const [shiftEnd, setShiftEnd] = useState<string | null>(null);
    const [canAssignStaff, setCanAssignStaff] = useState(false);
    const [canEditOrder, setCanEditOrder] = useState(false);
    const [canUpdateOrderStatus, setCanUpdateOrderStatus] = useState(false);
    const [canAddDiscount, setCanAddDiscount] = useState(false);
    const [canDeleteOrder, setCanDeleteOrder] = useState(false);
    const [staffRoleAccess, setStaffRoleAccess] = useState<string[]>([]);
    const [defaultFinanceAccount, setDefaultFinanceAccount] = useState<string | null>(null);
    const [requireOnlineVerification, setRequireOnlineVerification] = useState(true);
    const [stationId, setStationId] = useState<string | null>(null);
    const [allowedStatusUpdates, setAllowedStatusUpdates] = useState<string[]>([]);
    const [allowedQuantityReductionStatuses, setAllowedQuantityReductionStatuses] = useState<string[]>([]);
    const [websiteOrdersOnly, setWebsiteOrdersOnly] = useState(false);
    const [isDeveloper, setIsDeveloper] = useState(false);
    const [isFirebaseLegacy, setIsFirebaseLegacy] = useState(false);

    const setActiveBranchId = (id: string) => {
        activeBranchIdRef.current = id;
        setActiveBranchIdState(id);
        if (id) {
            localStorage.setItem('pos_active_branch_id', id);
        } else {
            localStorage.removeItem('pos_active_branch_id');
        }
    };

    useEffect(() => {
        let authUnsubscribe: () => void;
        let docUnsubscribe: () => void;
        let safetyTimeout: any;

        authUnsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            // Clear any existing subscriptions or timeouts
            if (docUnsubscribe) docUnsubscribe();
            if (safetyTimeout) clearTimeout(safetyTimeout);

            setLoading(true);
            setUser(currentUser);

            if (currentUser && currentUser.email) {
                // Determine the correct casing for the document ID in Firestore
                const emailOriginal = currentUser.email;
                const emailLower = currentUser.email.toLowerCase();
                let docRef = doc(db, 'admins', emailLower);

                // 1. Immediately load local decrypted auth settings if running in local SQLite or MongoDB mode
                const isLocalServerActive = localStorage.getItem('sqlite_local_enabled') === 'true' || localStorage.getItem('mongo_local_enabled') === 'true';
                if (isLocalServerActive) {
                    const cachedAuthStr = localStorage.getItem(`techdine_local_auth_${emailLower}`);
                    if (cachedAuthStr) {
                        const cachedAuth = decryptData(cachedAuthStr);
                        if (cachedAuth) {
                            setIsAdmin(true);
                            setRole(cachedAuth.role || 'staff');
                            setName(cachedAuth.displayName || cachedAuth.name || currentUser.displayName || 'Admin');
                            setBusinessId(cachedAuth.businessId || null);
                            setPermissions(cachedAuth.permissions || []);
                            setCategoryAccess(cachedAuth.categoryAccess || []);
                            setDeliveryMethodAccess(cachedAuth.deliveryMethodAccess || []);
                            setStaffRoleAccess(cachedAuth.staffRoleAccess || []);
                            setFinanceAccountAccess(cachedAuth.financeAccountAccess || []);
                            setBranchAccess(cachedAuth.branchAccess || []);
                            setWalletBalance(cachedAuth.walletBalance || 0);
                            setShiftStart(cachedAuth.shiftStart || '10:00');
                            setShiftEnd(cachedAuth.shiftEnd || '22:00');
                            setCanAssignStaff(cachedAuth.canAssignStaff || cachedAuth.role === 'superadmin' || false);
                            setCanEditOrder(cachedAuth.canEditOrder || cachedAuth.role === 'superadmin' || false);
                            setCanUpdateOrderStatus(cachedAuth.canUpdateOrderStatus || cachedAuth.role === 'superadmin' || false);
                            setCanAddDiscount(cachedAuth.canAddDiscount || cachedAuth.role === 'superadmin' || false);
                            setCanDeleteOrder(cachedAuth.role === 'superadmin');
                            setDefaultFinanceAccount(cachedAuth.defaultFinanceAccount || null);
                            setRequireOnlineVerification(cachedAuth.requireOnlineVerification ?? true);
                            setStationId(cachedAuth.stationId || null);
                            setAllowedStatusUpdates(cachedAuth.allowedStatusUpdates || []);
                            setAllowedQuantityReductionStatuses(cachedAuth.allowedQuantityReductionStatuses || []);
                            setWebsiteOrdersOnly(cachedAuth.websiteOrdersOnly || false);
                            setIsDeveloper((cachedAuth.isDeveloper || cachedAuth.isdeveloper) || false);
                            setIsFirebaseLegacy(cachedAuth.firebaseLegacy || false);
                            
                            // Instantly allow app startup without blocking
                            setLoading(false);
                        }
                    }

                    // Background fresh load from local database to ensure latest permissions/updates are captured
                    const loadFromLocalDB = async () => {
                        try {
                            let data: any = null;
                            const isSqlite = localStorage.getItem('sqlite_local_enabled') === 'true';
                            const isMongo = localStorage.getItem('mongo_local_enabled') === 'true';
                            
                            if (isSqlite) {
                                const { sqliteService } = await import('../services/sqliteService');
                                await sqliteService.initialize();
                                const rows = await sqliteService.query('SELECT data FROM admins WHERE id = ?', [emailLower]);
                                if (rows.length > 0) {
                                    data = JSON.parse(rows[0].data);
                                }
                            } else if (isMongo) {
                                const localServerIp = localStorage.getItem('mongo_ip') || 'localhost';
                                const res = await fetch(`http://${localServerIp}:3001/api/admins/${emailLower}`);
                                if (res.ok) {
                                    const json = await res.json();
                                    data = json.data;
                                }
                            }

                            if (data) {
                                const encrypted = encryptData(data);
                                if (encrypted) {
                                    localStorage.setItem(`techdine_local_auth_${emailLower}`, encrypted);
                                }

                                setIsAdmin(true);
                                setRole(data.role || 'staff');
                                setName(data.displayName || data.name || currentUser.displayName || 'Admin');
                                setBusinessId(data.businessId || null);
                                setPermissions(data.permissions || []);
                                setCategoryAccess(data.categoryAccess || []);
                                setDeliveryMethodAccess(data.deliveryMethodAccess || []);
                                setStaffRoleAccess(data.staffRoleAccess || []);
                                setFinanceAccountAccess(data.financeAccountAccess || []);
                                setBranchAccess(data.branchAccess || []);
                                setWalletBalance(data.walletBalance || 0);
                                setShiftStart(data.shiftStart || '10:00');
                                setShiftEnd(data.shiftEnd || '22:00');
                                setCanAssignStaff(data.canAssignStaff || data.role === 'superadmin' || false);
                                setCanEditOrder(data.canEditOrder || data.role === 'superadmin' || false);
                                setCanUpdateOrderStatus(data.canUpdateOrderStatus || data.role === 'superadmin' || false);
                                setCanAddDiscount(data.canAddDiscount || data.role === 'superadmin' || false);
                                setCanDeleteOrder(data.role === 'superadmin');
                                setDefaultFinanceAccount(data.defaultFinanceAccount || null);
                                setRequireOnlineVerification(data.requireOnlineVerification ?? true);
                                setStationId(data.stationId || null);
                                setAllowedStatusUpdates(data.allowedStatusUpdates || []);
                                setAllowedQuantityReductionStatuses(data.allowedQuantityReductionStatuses || []);
                                setWebsiteOrdersOnly(data.websiteOrdersOnly || false);
                                setIsDeveloper((data.isDeveloper || data.isdeveloper) || false);
                                setIsFirebaseLegacy(data.firebaseLegacy || false);
                            }
                        } catch (err) {
                            console.error('Failed to load fresh auth from local database:', err);
                        }
                    };
                    loadFromLocalDB();
                }

                try {
                    // Try exact casing first to handle clients with Capitalized emails in Firestore
                    const { getDoc, getDocFromServer } = await import('firebase/firestore');
                    const originalRef = doc(db, 'admins', emailOriginal);
                    let originalSnap;
                    try {
                        originalSnap = await getDocFromServer(originalRef);
                    } catch (e) {
                        console.warn('[AuthContext] Failed to getDocFromServer for casing check, trying cache:', e);
                        originalSnap = await getDoc(originalRef);
                    }
                    if (originalSnap.exists()) {
                        docRef = originalRef;
                    }
                } catch (e) {
                    console.warn('[AuthContext] Error checking original email casing:', e);
                }
                
                // Safety Timeout: If loading takes more than 6 seconds, force it to false
                // Proactively check claims AND try getDoc while waiting for doc, as a fallback
                safetyTimeout = setTimeout(async () => {
                    const nextLoadingState = await new Promise<boolean>((resolve) => {
                        setLoading(prev => {
                            resolve(prev);
                            return prev;
                        });
                    });

                    if (nextLoadingState) {
                        setLoading(false);
                        // Run fallback verification in the background (non-blocking)
                        try {
                            import('firebase/firestore').then(async ({ getDoc, getDocFromServer }) => {
                                getDocFromServer(docRef)
                                    .catch((e) => {
                                        console.warn('[AuthContext] getDocFromServer fallback failed, trying getDoc:', e);
                                        return getDoc(docRef);
                                    })
                                    .then(async (docSnap) => {
                                        if (docSnap.exists()) {
                                            const data = docSnap.data();
                                            setIsAdmin(true);
                                            setRole(data.role || 'staff');
                                            setName(data.displayName || data.name || currentUser.displayName || 'Admin');
                                        } else {
                                        // 2. Try claims fallback
                                        const token = await currentUser.getIdTokenResult(true);
                                        if (token.claims.admin) {
                                            setIsAdmin(true);
                                            setRole('superadmin');
                                            setName(currentUser.displayName || 'Admin');
                                        }
                                    }
                                }).catch(async () => {
                                    // Try claims fallback on getDoc error
                                    const token = await currentUser.getIdTokenResult(true);
                                    if (token.claims.admin) {
                                        setIsAdmin(true);
                                        setRole('superadmin');
                                        setName(currentUser.displayName || 'Admin');
                                    }
                                });
                            });
                        } catch (e) {
                            // Ignore error
                        }
                    }
                }, 6000);

                docUnsubscribe = onSnapshot(docRef, async (docSnap) => {
                    if (safetyTimeout) clearTimeout(safetyTimeout);
                    if (docSnap.exists()) {
                        const data = docSnap.data();

                        // Save details to secure local cache for offline/instant launch
                        const encrypted = encryptData(data);
                        if (encrypted) {
                            localStorage.setItem(`techdine_local_auth_${currentUser.email?.toLowerCase()}`, encrypted);
                        }

                        // Deep compare arrays and objects before setting state to avoid excessive re-renders
                        const isDeepEqual = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);

                        setIsAdmin(true);

                        const nextRole = data.role || 'staff';
                        if (role !== nextRole) setRole(nextRole);

                        let nextBusinessId = data.businessId || null;
                        if (nextBusinessId) {
                            try {
                                const { getDoc, doc } = await import('firebase/firestore');
                                const busDoc = await getDoc(doc(db, 'businesses', nextBusinessId));
                                if (!busDoc.exists()) {
                                    nextBusinessId = null;
                                }
                            } catch (e) {
                                // Ignore
                            }
                        }

                        if (!nextBusinessId) {
                            try {
                                const { getDocs, collection } = await import('firebase/firestore');
                                const busSnap = await getDocs(collection(db, 'businesses'));
                                if (!busSnap.empty) {
                                    nextBusinessId = busSnap.docs[0].id;
                                }
                            } catch (e) {
                                console.warn('[AuthContext] Error getting fallback businessId:', e);
                            }
                        }

                        if (businessId !== nextBusinessId) setBusinessId(nextBusinessId);

                        const nextPermissions = data.permissions || [];
                        const nextCategoryAccess = data.categoryAccess || [];
                        const nextDeliveryMethodAccess = data.deliveryMethodAccess || [];
                        const nextStaffRoleAccess = data.staffRoleAccess || [];
                        const nextFinanceAccountAccess = data.financeAccountAccess || [];
                        const nextBranchAccess = data.branchAccess || [];

                        if (!isDeepEqual(permissions, nextPermissions)) setPermissions(nextPermissions);
                        if (!isDeepEqual(categoryAccess, nextCategoryAccess)) setCategoryAccess(nextCategoryAccess);
                        if (!isDeepEqual(deliveryMethodAccess, nextDeliveryMethodAccess)) setDeliveryMethodAccess(nextDeliveryMethodAccess);
                        if (!isDeepEqual(staffRoleAccess, nextStaffRoleAccess)) setStaffRoleAccess(nextStaffRoleAccess);
                        if (!isDeepEqual(financeAccountAccess, nextFinanceAccountAccess)) setFinanceAccountAccess(nextFinanceAccountAccess);
                        if (!isDeepEqual(branchAccess, nextBranchAccess)) setBranchAccess(nextBranchAccess);

                        // If the currently selected branch is no longer in the user's access list, reset it.
                        // Use ref to get the LATEST value (avoids stale closure from useEffect([]))
                        const currentBranch = activeBranchIdRef.current;
                        if (nextRole === 'superadmin') {
                            if (!currentBranch) {
                                setActiveBranchId('all');
                            }
                        } else {
                            if (nextBranchAccess.length > 0 && (!currentBranch || !nextBranchAccess.includes(currentBranch) || currentBranch === 'all')) {
                                setActiveBranchId(nextBranchAccess[0]);
                            }
                        }

                        const nextName = data.displayName || data.name || currentUser.displayName || 'Admin';
                        setName(nextName);

                        setWalletBalance(data.walletBalance || 0);

                        const nextShiftStart = data.shiftStart || '10:00';
                        const nextShiftEnd = data.shiftEnd || '22:00';
                        setShiftStart(nextShiftStart);
                        setShiftEnd(nextShiftEnd);

                        const nextCanAssign = data.canAssignStaff || data.role === 'superadmin' || false;
                        setCanAssignStaff(nextCanAssign);

                        const nextCanEditOrder = data.canEditOrder || data.role === 'superadmin' || false;
                        setCanEditOrder(nextCanEditOrder);

                        const nextCanUpdateOrderStatus = data.canUpdateOrderStatus || data.role === 'superadmin' || false;
                        setCanUpdateOrderStatus(nextCanUpdateOrderStatus);

                        const nextCanAddDiscount = data.canAddDiscount || data.role === 'superadmin' || false;
                        setCanAddDiscount(nextCanAddDiscount);

                        const nextCanDelete = data.role === 'superadmin';
                        setCanDeleteOrder(nextCanDelete);

                        const nextDefaultAccount = data.defaultFinanceAccount || null;
                        setDefaultFinanceAccount(nextDefaultAccount);

                        const nextRequireVerification = data.requireOnlineVerification ?? true;
                        setRequireOnlineVerification(nextRequireVerification);

                        const nextStationId = data.stationId || null;
                        if (stationId !== nextStationId) setStationId(nextStationId);

                        const nextAllowedStatusUpdates = data.allowedStatusUpdates || [];
                        if (!isDeepEqual(allowedStatusUpdates, nextAllowedStatusUpdates)) setAllowedStatusUpdates(nextAllowedStatusUpdates);

                        const nextAllowedReduction = data.allowedQuantityReductionStatuses || [];
                        if (!isDeepEqual(allowedQuantityReductionStatuses, nextAllowedReduction)) setAllowedQuantityReductionStatuses(nextAllowedReduction);

                        const nextWebsiteOrdersOnly = data.websiteOrdersOnly || false;
                        if (websiteOrdersOnly !== nextWebsiteOrdersOnly) setWebsiteOrdersOnly(nextWebsiteOrdersOnly);

                        const nextIsDev = (data.isDeveloper || data.isdeveloper) || false;
                        if (isDeveloper !== nextIsDev) setIsDeveloper(nextIsDev);

                        const nextFirebaseLegacy = data.firebaseLegacy || false;
                        if (isFirebaseLegacy !== nextFirebaseLegacy) setIsFirebaseLegacy(nextFirebaseLegacy);
                    } else {
                        // Fallback to claims if document doesn't exist
                        currentUser.getIdTokenResult(true).then(async (token) => {
                            if (token.claims.admin) {
                                setIsAdmin(true);
                                setRole('superadmin');
                                setPermissions([]);
                                setCategoryAccess([]);
                                setDeliveryMethodAccess([]);
                                setFinanceAccountAccess([]);
                                setBranchAccess([]);
                                setName(currentUser.displayName || 'Superadmin');
                                setCanAssignStaff(true);
                                setCanEditOrder(true);
                                setCanUpdateOrderStatus(true);
                                setCanAddDiscount(true);
                                setCanDeleteOrder(true);
                                setWalletBalance(0);
                                setShiftStart(null);
                                setShiftEnd(null);
                                setStaffRoleAccess([]);
                                setAllowedStatusUpdates(['pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'cancelled']);
                                setAllowedQuantityReductionStatuses(['pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'cancelled']);
                                setWebsiteOrdersOnly(false);
                                setIsDeveloper(false);
                                setIsFirebaseLegacy(false);

                                // Fallback businessId query
                                let nextBusinessId = null;
                                try {
                                    const { getDocs, collection } = await import('firebase/firestore');
                                    const busSnap = await getDocs(collection(db, 'businesses'));
                                    if (!busSnap.empty) {
                                        nextBusinessId = busSnap.docs[0].id;
                                    }
                                } catch (e) {
                                    console.warn('[AuthContext] Error getting fallback businessId in claims:', e);
                                }
                                setBusinessId(nextBusinessId);

                                if (!activeBranchIdRef.current) {
                                    setActiveBranchId('all');
                                }
                            } else {
                                setIsAdmin(false);
                                setRole(null);
                                setPermissions([]);
                                setCategoryAccess([]);
                                setDeliveryMethodAccess([]);
                                setFinanceAccountAccess([]);
                                setBranchAccess([]);
                                setCanEditOrder(false);
                                setCanUpdateOrderStatus(false);
                                setCanAddDiscount(false);
                                setCanDeleteOrder(false);
                                setWalletBalance(0);
                                setShiftStart(null);
                                setShiftEnd(null);
                                setStaffRoleAccess([]);
                                setDefaultFinanceAccount(null);
                                setRequireOnlineVerification(true);
                                setStationId(null);
                                setAllowedStatusUpdates([]);
                                setAllowedQuantityReductionStatuses([]);
                                setWebsiteOrdersOnly(false);
                                setIsFirebaseLegacy(false);
                            }
                        }).catch(() => {
                            setIsAdmin(false);
                        }).finally(() => {
                            setLoading(false);
                            if (safetyTimeout) clearTimeout(safetyTimeout);
                        });
                    }
                    setLoading(false);
                    if (safetyTimeout) clearTimeout(safetyTimeout);
                }, (_error) => {
                    console.error("Auth snapshot error:", _error);
                    
                    // Fallback to claims on snapshot error too
                    currentUser.getIdTokenResult(true).then(token => {
                        if (token.claims.admin) {
                            setIsAdmin(true);
                            setRole('superadmin');
                        }
                    }).finally(() => {
                        setLoading(false);
                        if (safetyTimeout) clearTimeout(safetyTimeout);
                    });
                });
            } else {
                // Immediately reset and unsubscribe all Firestore listeners from stores to prevent permission errors on logout
                import('../store/useOrderStore').then(({ useOrderStore }) => {
                    useOrderStore.getState().reset();
                }).catch(() => {});
                import('../store/useStaffStore').then(({ useStaffStore }) => {
                    useStaffStore.getState().reset();
                }).catch(() => {});

                setIsAdmin(false);
                setRole(null);
                setPermissions([]);
                setCategoryAccess([]);
                setDeliveryMethodAccess([]);
                setFinanceAccountAccess([]);
                setBranchAccess([]);
                setName(null);
                setWalletBalance(0);
                setShiftStart(null);
                setShiftEnd(null);
                setCanAssignStaff(false);
                setCanEditOrder(false);
                setCanUpdateOrderStatus(false);
                setCanAddDiscount(false);
                setAllowedStatusUpdates([]);
                setAllowedQuantityReductionStatuses([]);
                setWebsiteOrdersOnly(false);
                setIsDeveloper(false);
                setIsFirebaseLegacy(false);
                setLoading(false);
                if (safetyTimeout) clearTimeout(safetyTimeout);
            }
        });

        return () => {
            if (authUnsubscribe) authUnsubscribe();
            if (docUnsubscribe) docUnsubscribe();
            if (safetyTimeout) clearTimeout(safetyTimeout);
        };
    }, []);

    return (
        <AuthContext.Provider value={{
            user, isAdmin, role, businessId, permissions, categoryAccess, deliveryMethodAccess, financeAccountAccess, branchAccess,
            activeBranchId: loading ? null : activeBranchId, setActiveBranchId, loading, name, walletBalance, shiftStart, shiftEnd, canAssignStaff,
            canEditOrder, canUpdateOrderStatus, canAddDiscount, canDeleteOrder, staffRoleAccess, defaultFinanceAccount, requireOnlineVerification, stationId, allowedStatusUpdates,
            allowedQuantityReductionStatuses, websiteOrdersOnly, isDeveloper, isFirebaseLegacy
        }}>
            {children}
        </AuthContext.Provider>
    );
};
