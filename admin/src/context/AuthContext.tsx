import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';

interface AuthContextType {
    user: User | null;
    isAdmin: boolean;
    role: string | null;
    permissions: string[];
    categoryAccess: string[];
    deliveryMethodAccess: string[];
    loading: boolean;
    name: string | null;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    isAdmin: false,
    role: null,
    permissions: [],
    categoryAccess: [],
    deliveryMethodAccess: [],
    loading: true,
    name: null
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

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            setLoading(true);
            setUser(currentUser);

            if (currentUser) {
                try {
                    const idTokenResult = await currentUser.getIdTokenResult(true);
                    const adminDoc = await getDoc(doc(db, 'admins', currentUser.email!.toLowerCase()));

                    if (adminDoc.exists()) {
                        const data = adminDoc.data();
                        setIsAdmin(true);
                        setRole(data.role || 'staff');
                        setPermissions(data.permissions || []);
                        setCategoryAccess(data.categoryAccess || []);
                        setDeliveryMethodAccess(data.deliveryMethodAccess || []);
                        setName(data.displayName || data.name || currentUser.displayName || 'Admin');
                    } else if (idTokenResult.claims.admin) {
                        setIsAdmin(true);
                        setRole('superadmin');
                        setPermissions([]);
                        setCategoryAccess([]);
                        setDeliveryMethodAccess([]);
                        setName(currentUser.displayName || 'Superadmin');
                    } else {
                        setIsAdmin(false);
                        setRole(null);
                        setPermissions([]);
                        setCategoryAccess([]);
                        setDeliveryMethodAccess([]);
                        setName(null);
                    }
                } catch (error) {
                    console.error("Auth verify error:", error);
                    setIsAdmin(false);
                    setRole(null);
                    setPermissions([]);
                    setDeliveryMethodAccess([]);
                }
            } else {
                setIsAdmin(false);
                setRole(null);
                setPermissions([]);
                setName(null);
            }

            setLoading(false);
        });

        return unsubscribe;
    }, []);

    return (
        <AuthContext.Provider value={{ user, isAdmin, role, permissions, categoryAccess, deliveryMethodAccess, loading, name }}>
            {children}
        </AuthContext.Provider>
    );
};
