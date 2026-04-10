import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { useNotificationStore } from '../store/useNotificationStore';

interface AuthContextType {
    user: User | null;
    isAdmin: boolean;
    role: string | null;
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
    isDeveloper: boolean;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    isAdmin: false,
    role: null,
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
    isDeveloper: false
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isAdmin, setIsAdmin] = useState(false);
    const [role, setRole] = useState<string | null>(null);
    const [permissions, setPermissions] = useState<string[]>([]);
    const [categoryAccess, setCategoryAccess] = useState<string[]>([]);
    const [deliveryMethodAccess, setDeliveryMethodAccess] = useState<string[]>([]);
    const [financeAccountAccess, setFinanceAccountAccess] = useState<string[]>([]);
    const [branchAccess, setBranchAccess] = useState<string[]>([]);
    const [activeBranchId, setActiveBranchIdState] = useState<string | null>(localStorage.getItem('activeBranchId'));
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
    const [isDeveloper, setIsDeveloper] = useState(false);

    const setActiveBranchId = (id: string) => {
        localStorage.setItem('activeBranchId', id);
        setActiveBranchIdState(id);
    };

    useEffect(() => {
        let authUnsubscribe: () => void;
        let docUnsubscribe: () => void;

        authUnsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            setLoading(true);
            setUser(currentUser);

            if (currentUser && currentUser.email) {
                // Listen to the admin document for real-time updates (like walletBalance)
                const docRef = doc(db, 'admins', currentUser.email.toLowerCase());
                docUnsubscribe = onSnapshot(docRef, (docSnap) => {
                    if (docSnap.exists()) {
                        const data = docSnap.data();

                        // Deep compare arrays and objects before setting state to avoid excessive re-renders
                        const isDeepEqual = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);

                        setIsAdmin(true);

                        const nextRole = data.role || 'staff';
                        if (role !== nextRole) setRole(nextRole);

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
                        // Superadmins can access 'all' or any specific branch.
                        if (nextRole === 'superadmin') {
                            if (!activeBranchId && nextBranchAccess.length > 0) {
                                setActiveBranchId('all');
                            }
                        } else {
                            if (nextBranchAccess.length > 0 && (!activeBranchId || !nextBranchAccess.includes(activeBranchId) || activeBranchId === 'all')) {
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

                        const nextIsDev = (data.isDeveloper || data.isdeveloper) || false;
                        if (isDeveloper !== nextIsDev) setIsDeveloper(nextIsDev);
                    } else {
                        // Handle case where user is authenticated but no doc exists (fallback to claims)
                        currentUser.getIdTokenResult().then(token => {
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
                                setIsDeveloper(false);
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
                            }
                        });
                    }
                    setLoading(false);
                }, (_error) => {
                    useNotificationStore.getState().addNotification({
                        title: 'Authentication Error',
                        message: 'Failed to listen to authorization updates. Please check your connection.',
                        type: 'error',
                        persistent: true
                    });
                    setLoading(false);
                });
            } else {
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
                setIsDeveloper(false);
                setLoading(false);
            }
        });

        return () => {
            if (authUnsubscribe) authUnsubscribe();
            if (docUnsubscribe) docUnsubscribe();
        };
    }, []);

    return (
        <AuthContext.Provider value={{
            user, isAdmin, role, permissions, categoryAccess, deliveryMethodAccess, financeAccountAccess, branchAccess,
            activeBranchId, setActiveBranchId, loading, name, walletBalance, shiftStart, shiftEnd, canAssignStaff,
            canEditOrder, canUpdateOrderStatus, canAddDiscount, canDeleteOrder, staffRoleAccess, defaultFinanceAccount, requireOnlineVerification, stationId, allowedStatusUpdates,
            allowedQuantityReductionStatuses, isDeveloper
        }}>
            {children}
        </AuthContext.Provider>
    );
};
