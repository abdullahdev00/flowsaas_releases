import { Timestamp } from 'firebase/firestore';

export type PlanStatus = 'active' | 'expired' | 'expiring_soon' | 'trial' | 'pending';
export type PackageType = 'admin_only' | 'full_suite';

export interface ClientPayment {
    id: string;
    amount: number;
    date: Timestamp;
    method: string;
    status: 'paid' | 'unpaid' | 'failed';
    invoiceUrl?: string;
    note?: string;
}

export interface ClientRequest {
    id: string;
    title: string;
    description: string;
    status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
    priority: 'low' | 'medium' | 'high';
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

export interface ClientConfig {
    envRaw: string;
    indexCssRaw: string;
    publicAssetsLink: string;
}

export interface ClientService {
    id: string;
    name: string;
    type: 'website' | 'admin' | 'pos' | 'mobile' | 'other';
    url: string;
    price: number;
    status: PlanStatus;
}

export interface Client {
    id: string; // Slug or unique ID
    businessName: string;
    ownerName: string;
    email: string;
    phone: string;
    address: string;
    status: PlanStatus;
    packageType: PackageType;
    services: ClientService[];
    version: string;

    dates: {
        joinedAt: Timestamp;
        planStart: Timestamp;
        planEnd: Timestamp;
        lastPaymentDate?: Timestamp;
    };

    finance: {
        totalPaid: number;
        balance: number;
        currency: string;
    };

    config: ClientConfig;

    cardDetails?: {
        last4: string;
        brand: string;
        expiry: string;
    };

    metadata?: {
        createdAt: Timestamp;
        updatedAt: Timestamp;
    };
}
