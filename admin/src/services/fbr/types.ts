/**
 * FBR IMS Technical Types (V1.12)
 */

export interface FBRInvoiceRequest {
    InvoiceNumber: string;
    POSID: number;
    USIN: string; // Unique System Identification Number
    DateTime: string; // Format: yyyy-MM-dd HH:mm:ss
    BuyerNTN: string | null;
    BuyerCNIC: string | null;
    BuyerName: string | null;
    BuyerPhoneNumber: string | null;
    TotalBillAmount: number;
    TotalQuantity: number;
    TotalSalesTaxAmount: number;
    TotalFurtherTaxAmount: number;
    TotalDiscount: number;
    OrderNumber: string;
    PaymentMode: number; // 1: Cash, 2: Card, 3: Gift, 4: Mixed
    InvoiceType: number; // 1: New, 2: Debit Note, 3: Credit Note
    Items: FBRItem[];
}

export interface FBRItem {
    ItemCode: string;
    ItemName: string;
    PCTCode: string; // Mandatory standard field
    Quantity: number;
    TaxRate: number;
    SaleValue: number; // Excl. Tax
    TaxAmount: number;
    TotalAmount: number; // Incl. Tax
    Discount: number;
}

export interface FBRResponse {
    InvoiceNumber: string;
    FBRInvoiceNumber: string;
    DateTime: string;
    Code: string;
    Response: string;
    Errors?: string[];
}

export interface FBRSettings {
    enabled: boolean;
    ntn: string;
    strn: string;
    posId: string;
    licenseKey: string;
    baseUrl: string;
    isSandbox: boolean;
    taxPercentage: number;
}
