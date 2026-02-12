import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, onSnapshot } from 'firebase/firestore';

interface AuthContextType {
    user: User | null;
    isAdmin: boolean;
    role: string | null;
    permissions: string[];
    categoryAccess: string[];
    deliveryMethodAccess: string[];
    loading: boolean;
    name: string | null;
    walletBalance: number;
    shiftStart: string | null;
    shiftEnd: string | null;
    canAssignStaff: boolean;
    staffRoleAccess: string[];
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    isAdmin: false,
    role: null,
    permissions: [],
    categoryAccess: [],
    deliveryMethodAccess: [],
    loading: true,
    name: null,
    walletBalance: 0,
    shiftStart: null,
    shiftEnd: null,
    canAssignStaff: false,
    staffRoleAccess: []
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isAdmin, setIsAdmin] = useState(false);
    const [role, setRole] = useState<string | null>(null);
    const [permissions, setPermissions] = useState<string[]>([]);
    const [categoryAccess, setCategoryAccess] = useState<string[]>([]);
    const [deliveryMethodAccess, setDeliveryMethodAccess] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [name, setName] = useState<string | null>(null);
    const [walletBalance, setWalletBalance] = useState(0);
    const [shiftStart, setShiftStart] = useState<string | null>(null);
    const [shiftEnd, setShiftEnd] = useState<string | null>(null);
    const [canAssignStaff, setCanAssignStaff] = useState(false);
    const [staffRoleAccess, setStaffRoleAccess] = useState<string[]>([]);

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
                        setIsAdmin(true);
                        setRole(data.role || 'staff');
                        setPermissions(data.permissions || []);
                        setCategoryAccess(data.categoryAccess || []);
                        setDeliveryMethodAccess(data.deliveryMethodAccess || []);
                        setName(data.displayName || data.name || currentUser.displayName || 'Admin');
                        setWalletBalance(data.walletBalance || 0);
                        setShiftStart(data.shiftStart || '10:00');
                        setShiftEnd(data.shiftEnd || '22:00');
                        setCanAssignStaff(data.canAssignStaff || data.role === 'superadmin' || false);
                        setStaffRoleAccess(data.staffRoleAccess || []);
                    } else {
                        // Handle case where user is authenticated but no doc exists (fallback to claims)
                        currentUser.getIdTokenResult().then(token => {
                            if (token.claims.admin) {
                                setIsAdmin(true);
                                setRole('superadmin');
                                setPermissions([]);
                                setCategoryAccess([]);
                                setDeliveryMethodAccess([]);
                                setName(currentUser.displayName || 'Superadmin');
                                setCanAssignStaff(true);
                                setWalletBalance(0);
                                setShiftStart(null);
                                setShiftEnd(null);
                                setStaffRoleAccess([]);
                            } else {
                                setIsAdmin(false);
                                setRole(null);
                                setWalletBalance(0);
                                setShiftStart(null);
                                setShiftEnd(null);
                            }
                        });
                    }
                    setLoading(false);
                }, (error) => {
                    console.error("Auth doc listen error:", error);
                    setLoading(false);
                });
            } else {
                setIsAdmin(false);
                setRole(null);
                setPermissions([]);
                setName(null);
                setWalletBalance(0);
                setShiftStart(null);
                setShiftEnd(null);
                setCanAssignStaff(false);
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
            user, isAdmin, role, permissions, categoryAccess, deliveryMethodAccess,
            loading, name, walletBalance, shiftStart, shiftEnd, canAssignStaff, staffRoleAccess
        }}>
            {children}
        </AuthContext.Provider>
    );
};
