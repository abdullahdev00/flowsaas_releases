import { db } from '../firebase/config';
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
    Timestamp
} from 'firebase/firestore';

export interface PaymentRecord {
    id: string;
    amount: number;
    currency: string;
    date: Timestamp;
    status: 'paid' | 'failed' | 'pending';
    description: string;
}

export interface Client {
    id: string; // projectKey/folder
    name: string;
    folderPath: string;
    status: 'active' | 'suspended' | 'deactivated';

    // Versioning
    versions: {
        admin: string;
        customer: string;
    };

    // Google Cloud & Billing Account Requirements
    billing: {
        fullName: string;
        email: string;
        address: string;
        city: string;
        country: string;
        billingAccountId?: string;
        card: {
            nameOnCard: string;
            cardNumber: string; // Stored masked in real app, vault here
            expiry: string;
            cvc: string;
        };
    };

    // Subscription Plan
    plan: {
        type: 'Trial' | 'Monthly' | 'Yearly' | 'Enterprise';
        startDate: Timestamp;
        expiryDate: Timestamp;
        price: number;
    };

    // Deployment Context
    firebaseConfig?: {
        apiKey: string;
        authDomain: string;
        projectId: string;
        storageBucket: string;
        messagingSenderId: string;
        appId: string;
        measurementId?: string;
        googleClientId?: string;
        adminSiteId?: string;
    };

    appConfig?: {
        title: string;
        name: string;
        description: string;
        themeColor: string;
    };

    // Automation States
    lastDeployedAt?: Timestamp;
    deactivatedAt?: Timestamp;
    createdAt: Timestamp;
    updatedAt: Timestamp;

    // Payment Logs
    paymentHistory: PaymentRecord[];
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
        const now = Timestamp.now();
        const clientData = {
            ...client,
            createdAt: now,
            updatedAt: now,
            paymentHistory: client.paymentHistory || []
        };
        await setDoc(docRef, clientData);
    },

    async updateClient(id: string, updates: Partial<Client>) {
        const docRef = doc(db, COLLECTION_NAME, id);
        await updateDoc(docRef, {
            ...updates,
            updatedAt: Timestamp.now()
        });
    },

    async deleteClient(id: string) {
        const docRef = doc(db, COLLECTION_NAME, id);
        await deleteDoc(docRef);
    },

    // Automation Actions
    async deployNode(id: string) {
        const client = await this.getClient(id);
        if (!client) throw new Error('Client not found');
        if (client.status === 'deactivated') throw new Error('Cannot deploy deactivated node');

        // Expiry Check
        if (client.plan.expiryDate.toDate() < new Date()) {
            throw new Error('Subscription expired. Deployment locked.');
        }

        await this.updateClient(id, {
            lastDeployedAt: Timestamp.now(),
            status: 'active'
        });
    },

    async deactivateNode(id: string) {
        await this.updateClient(id, {
            status: 'deactivated',
            deactivatedAt: Timestamp.now()
        });
    }
};
