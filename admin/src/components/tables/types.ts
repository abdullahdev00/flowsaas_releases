export interface MockupConfig {
    imageUrl: string;
    qrSize: number;
    qrX: number;
    qrY: number;
    baseDomain?: string;
    _docId?: string;
}

export interface Table {
    id: string;
    number: string;
    capacity: number;
    status: 'available' | 'occupied' | 'reserved' | 'cleaning';
    qrUrl: string;
    isActive: boolean;
    createdAt?: any;
    branchId?: string;
    branchIds?: string[];
    businessId?: string | null;
    firebaseLegacy?: boolean;
}
