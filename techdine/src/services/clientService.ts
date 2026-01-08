import {
    collection,
    doc,
    setDoc,
    getDoc,
    getDocs,
    updateDoc,
    deleteDoc,
    query,
    orderBy,
    serverTimestamp,
    Timestamp
} from 'firebase/firestore';
import { db } from '../firebase/config';

export interface ClientConfig {
    features: {
        onlinePayment: boolean;
        loyaltyPoints: boolean;
        tableOrdering: boolean;
        analytics: boolean;
        inventory: boolean;
        thermalPrinting: boolean;
        directPrinting: boolean;
    };
    branding: {
        primaryColor: string;
        secondaryColor: string;
    };
}

export interface Client {
    id: string; // projectKey
    name: string;
    email?: string;
    phone?: string;
    folderPath: string;
    plan: 'Trial' | 'Basic' | 'Pro' | 'Enterprise';
    status: 'active' | 'expired' | 'suspended';
    cardLast4: string;
    config: ClientConfig;
    createdAt?: Timestamp;
    updatedAt?: Timestamp;
}

const COLLECTION_NAME = 'clients';

export const clientService = {
    async getAllClients() {
        const q = query(collection(db, COLLECTION_NAME), orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Client));
    },

    async getClient(id: string) {
        const docRef = doc(db, COLLECTION_NAME, id);
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? (docSnap.data() as Client) : null;
    },

    async createClient(client: Client) {
        const docRef = doc(db, COLLECTION_NAME, client.id);
        const data = {
            ...client,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        };
        await setDoc(docRef, data);
    },

    async updateClient(id: string, updates: Partial<Client>) {
        const docRef = doc(db, COLLECTION_NAME, id);
        await updateDoc(docRef, {
            ...updates,
            updatedAt: serverTimestamp()
        });
    },

    async deleteClient(id: string) {
        const docRef = doc(db, COLLECTION_NAME, id);
        await deleteDoc(docRef);
    }
};
