import React, { createContext, useContext, useState, useEffect } from 'react';
import { collection, getDocs, query } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { onAuthStateChanged } from 'firebase/auth';
import { clientService, Client, ClientRequest } from '../services/clientService';
import { planService, Plan } from '../services/planService';
import { userService, UserProfile } from '../services/userService';

export interface FlattenedRequest extends ClientRequest {
    clientName: string;
    clientId: string;
}

export interface Lead {
    id: string;
    name: string;
    email: string;
    restaurant: string;
    phone: string;
    timestamp: any;
}

interface TechDineContextType {
    clients: Client[];
    plans: Plan[];
    requests: FlattenedRequest[];
    leads: Lead[];
    users: UserProfile[];
    leadsCount: number;
    loading: boolean;
    user: any;
    refreshData: () => Promise<void>;
}

const TechDineContext = createContext<TechDineContextType | undefined>(undefined);

export const TechDineProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<any>(null);
    const [clients, setClients] = useState<Client[]>([]);
    const [plans, setPlans] = useState<Plan[]>([]);
    const [requests, setRequests] = useState<FlattenedRequest[]>([]);
    const [leads, setLeads] = useState<Lead[]>([]);
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [leadsCount, setLeadsCount] = useState(0);
    const [loading, setLoading] = useState(true);

    const loadInitialData = async () => {
        try {
            // Fetch everything in parallel
            const [clientsData, plansData, leadsSnap, usersData] = await Promise.all([
                clientService.getAllClients(),
                planService.getAllPlans(),
                getDocs(query(collection(db, 'leads'))),
                userService.getAllUsers()
            ]);

            // Flatten requests from clients
            const allRequests: FlattenedRequest[] = [];
            clientsData.forEach(client => {
                if (client.requests) {
                    client.requests.forEach(req => {
                        allRequests.push({
                            ...req,
                            clientName: client.name,
                            clientId: client.id
                        });
                    });
                }
            });
            // Sort by date (newest first)
            allRequests.sort((a, b) => b.createdAt.toDate().getTime() - a.createdAt.toDate().getTime());

            // Process leads
            const leadsData = leadsSnap.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as Lead));
            // Sort by timestamp (newest first)
            leadsData.sort((a, b) => {
                const timeA = a.timestamp?.toDate ? a.timestamp.toDate().getTime() : 0;
                const timeB = b.timestamp?.toDate ? b.timestamp.toDate().getTime() : 0;
                return timeB - timeA;
            });

            setClients(clientsData);
            setPlans(plansData);
            setRequests(allRequests);
            setLeads(leadsData);
            setUsers(usersData);
            setLeadsCount(leadsData.length);
        } catch (err) {
            console.error('Error loading TechDine data:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (u) => {
            if (u) {
                setUser(u);
                loadInitialData();
            } else {
                setUser(null);
                setClients([]);
                setPlans([]);
                setRequests([]);
                setLeads([]);
                setUsers([]);
                setLeadsCount(0);
                setLoading(false);
            }
        });
        return () => unsubscribe();
    }, []);

    const refreshData = async () => {
        setLoading(true);
        await loadInitialData();
    };

    return (
        <TechDineContext.Provider value={{ clients, plans, requests, leads, users, leadsCount, loading, user, refreshData }}>
            {children}
        </TechDineContext.Provider>
    );
};

export const useTechDine = () => {
    const context = useContext(TechDineContext);
    if (context === undefined) {
        throw new Error('useTechDine must be used within a TechDineProvider');
    }
    return context;
};
