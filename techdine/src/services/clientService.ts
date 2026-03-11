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

export type PlanStatus = 'active' | 'suspended' | 'deactivated' | 'trial' | 'grace_period';
export type PackageType = 'admin_only' | 'full_suite';

export interface PaymentRecord {
    id: string;
    amount: number;
    currency: string;
    date: Timestamp;
    status: 'paid' | 'failed' | 'pending';
    description: string;
}

export interface ClientRequest {
    id: string;
    title: string;
    description: string;
    status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
    createdAt: Timestamp;
}

export interface ClientService {
    id: string;
    name: string;
    type: 'website' | 'admin' | 'pos' | 'mobile' | 'other';
    url: string;
    price: number;
    status: PlanStatus;
    createdAt: Timestamp;
}

export interface Client {
    id: string; // projectKey/folder (Master ID)
    name: string;
    folderPath: string;
    userId?: string; // Link to user in 'users' collection
    status: PlanStatus;
    packageType: PackageType;

    // Multiple Services Support
    services: ClientService[];

    // Versioning
    versions: {
        admin: string;
        customer: string;
    };

    // Billing & Metadata
    billing: {
        fullName: string;
        email: string;
        phone: string;
        address: string;
        city: string;
        country: string;
        card: {
            nameOnCard: string;
            cardNumber: string;
            expiry: string;
            cvc: string;
        };
    };

    // Subscription Plan (Global or Aggregate)
    plan: {
        type: 'Trial' | 'Monthly' | 'Yearly' | 'Enterprise';
        startDate: Timestamp;
        expiryDate: Timestamp;
        price: number; // Suggested: Total price of all services
    };

    // RAW Configuration Blocks
    config: {
        envRaw: string;
        indexCssRaw: string;
        restaurantTsRaw: string;
        publicAssetsLink?: string;
    };

    // Firebase Specific
    firebaseConfig?: {
        apiKey: string;
        authDomain: string;
        projectId: string;
        storageBucket: string;
        messagingSenderId: string;
        appId: string;
        measurementId?: string;
    };

    // Universal App Configuration
    appConfig?: {
        googleClientId?: string;
        appTitle?: string;
        appName?: string;
        appDescription?: string;
        themeColor?: string;
        adminSiteId?: string;
    };

    // Automation & History
    requests: ClientRequest[];
    paymentHistory: PaymentRecord[];
    lastDeployedAt?: Timestamp;
    deactivatedAt?: Timestamp;
    createdAt: Timestamp;
    updatedAt: Timestamp;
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
    async deployClient(id: string) {
        const client = await this.getClient(id);
        if (!client) throw new Error('Client not found');
        if (client.status === 'deactivated') throw new Error('Cannot deploy deactivated client');

        // Expiry Check
        if (client.plan.expiryDate.toDate() < new Date()) {
            throw new Error('Subscription expired. Store locked.');
        }

        await this.updateClient(id, {
            lastDeployedAt: Timestamp.now(),
            status: 'active'
        });
    },

    async deactivateClient(id: string) {
        await this.updateClient(id, {
            status: 'deactivated',
            deactivatedAt: Timestamp.now()
        });
    }
};
