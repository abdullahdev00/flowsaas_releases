"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, collection, query, where, getDocs } from "firebase/firestore";
import { UserProfile } from "@/lib/userService";

interface DashboardContextType {
    clients: any[];
    profile: UserProfile | null;
    loading: boolean;
    user: any;
    refreshData: () => Promise<void>;
}

const DashboardContext = createContext<DashboardContextType | undefined>(undefined);

export function DashboardProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<any>(null);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [clients, setClients] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    const loadUserData = async (u: any) => {
        if (!u?.email) return;
        try {
            // Fetch profile and clients in parallel
            const [profileSnap, clientsSnap] = await Promise.all([
                getDoc(doc(db, "users", u.uid)),
                getDocs(query(collection(db, "clients"), where("billing.email", "==", u.email)))
            ]);

            if (profileSnap.exists()) {
                setProfile(profileSnap.data() as UserProfile);
            }

            const userClients = clientsSnap.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setClients(userClients);
        } catch (error) {
            console.error("Error loading dashboard data:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (u) => {
            if (u) {
                setUser(u);
                loadUserData(u);
            } else {
                setUser(null);
                setProfile(null);
                setClients([]);
                setLoading(false);
            }
        });
        return () => unsubscribe();
    }, []);

    const refreshData = async () => {
        if (user) {
            await loadUserData(user);
        }
    };

    return (
        <DashboardContext.Provider value={{ clients, profile, loading, user, refreshData }}>
            {children}
        </DashboardContext.Provider>
    );
}

export function useDashboard() {
    const context = useContext(DashboardContext);
    if (context === undefined) {
        throw new Error("useDashboard must be used within a DashboardProvider");
    }
    return context;
}
