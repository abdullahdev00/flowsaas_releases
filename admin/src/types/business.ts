import { Timestamp } from 'firebase/firestore';

// ============================================================
// 🏢 Business — Multi-Tenant Identity
// ============================================================
// Collection: businesses/{businessId}
// Format: biz_{slug} (e.g., biz_hafizsons)
// 
// Sirf identity + status. 
// Baaki sab (features, branding, limits) Settings page handle karti hai.
// ============================================================

export type BusinessStatus = 'active' | 'suspended' | 'trial' | 'expired';

export interface Business {
    name: string;                   // "Hafiz Sons"
    slug: string;                   // "hafizsons"
    status: BusinessStatus;         // "active"
    ownerEmail: string;             // Owner's email
    firebaseLegacy?: boolean;       // Bypass businessId filters for legacy clients
    createdAt: Timestamp;
}
