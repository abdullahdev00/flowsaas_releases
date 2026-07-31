export interface Branch {
    id: string;
    name: string;
    address: string;
    phone: string;
    phone2?: string;
    ipAddress?: string;
    isActive: boolean;
    isOpen?: boolean;
    showInCustomerApp?: boolean;
    googleMapUrl?: string;
    createdAt?: any;
    updatedAt?: any;
    businessId?: string | null;
    firebaseLegacy?: boolean;
    
    // Per-Branch Configuration Overrides
    taxEnabled?: boolean;
    taxPercentage?: number;
    serviceChargeEnabled?: boolean;
    serviceChargePercentage?: number;
    deliveryCharges?: number;
    packagingCharges?: number;
    freeDeliveryMinOrder?: number;
    minimumOrderAmount?: number;
    requireLocationGPS?: boolean;
    
    // Branch-specific Schedule
    orderCutoffMinutes?: number;
    operatingDays?: {
        monday: { isOpen: boolean; openingTime: string; closingTime: string; };
        tuesday: { isOpen: boolean; openingTime: string; closingTime: string; };
        wednesday: { isOpen: boolean; openingTime: string; closingTime: string; };
        thursday: { isOpen: boolean; openingTime: string; closingTime: string; };
        friday: { isOpen: boolean; openingTime: string; closingTime: string; };
        saturday: { isOpen: boolean; openingTime: string; closingTime: string; };
        sunday: { isOpen: boolean; openingTime: string; closingTime: string; };
    };

    // Order Methods & Payments Overrides
    orderMethods?: {
        delivery: boolean;
        pickup: boolean;
        dineIn: boolean;
        counter: boolean;
    };
    paymentTiming?: {
        delivery: 'before' | 'after';
        pickup: 'before' | 'after';
        dineIn: 'before' | 'after';
        counter: 'before' | 'after';
    };
    orderVerification?: {
        delivery: boolean;
        pickup: boolean;
        dineIn: boolean;
        counter: boolean;
        staff: boolean;
    };
    dispatchSettings?: {
        assignmentMode: 'admin' | 'rider';
        maxActiveOrders: number;
    };


    taxConfig?: {
        authority: 'FBR' | 'PRA' | 'NONE';
        posId: string;
        licenseKey: string;
        sandboxUrl: string;
        productionUrl: string;
        environment: 'sandbox' | 'production';
        ntn: string;
        strn: string;
    };

    // Data Protocol Settings
    isLocalFirst?: boolean;
    autoDiscover?: boolean;
    businessDate?: string;
    businessDateMode?: 'manual' | 'auto';
    businessDateResetTime?: string;
    features?: {
        loyaltyPoints?: boolean;
        inventoryManagement?: boolean;
        menuGridMode?: boolean;
        promoSystems?: boolean;
        vipProtocol?: boolean;
        orderCutoff?: boolean;
        marketplace?: boolean;
        callerIdDetection?: boolean;
        lockProtocolMode?: boolean;
        mongoProtocolAllowed?: boolean;
        sqliteProtocolAllowed?: boolean;
        sqliteServerProtocolAllowed?: boolean;
        electronBridgeAllowed?: boolean;
        printBridgeAllowed?: boolean;
    };
}
