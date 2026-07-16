import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';

interface AuthContextType {
    user: User | null;
    businessId: string | null;
    loading: boolean;
    role: string | null;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    businessId: null,
    loading: true,
    role: null,
    logout: async () => {}
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [businessId, setBusinessId] = useState<string | null>(null);
    const [role, setRole] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    const logout = async () => {
        await signOut(auth);
    };

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            setLoading(true);
            setUser(currentUser);

            if (currentUser && currentUser.email) {
                const emailLower = currentUser.email.toLowerCase();
                try {
                    const docRef = doc(db, 'admins', emailLower);
                    const docSnap = await getDoc(docRef);
                    if (docSnap.exists()) {
                        const data = docSnap.data();
                        setBusinessId(data.businessId || null);
                        setRole(data.role || null);
                    } else {
                        setBusinessId(null);
                        setRole(null);
                    }
                } catch (err) {
                    console.error("Failed to load user admin profile:", err);
                    setBusinessId(null);
                    setRole(null);
                }
            } else {
                setBusinessId(null);
                setRole(null);
            }
            setLoading(false);
        });

        return unsubscribe;
    }, []);

    return (
        <AuthContext.Provider value={{ user, businessId, role, loading, logout }}>
            {children}
        </AuthContext.Provider>
    );
};
