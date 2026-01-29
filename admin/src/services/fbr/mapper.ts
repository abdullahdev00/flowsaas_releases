import type { FBRInvoiceRequest, FBRItem } from './types';

/**
 * Handles the mapping of internal Firestore data to FBR-compliant JSON
 */
export class FBRMapper {
    public static mapOrderToFBR(order: any, fbrSettings: any): FBRInvoiceRequest {
        const taxPercentage = fbrSettings.taxPercentage || 13;

        const items: FBRItem[] = (order.items || []).map((item: any) => {
            const qty = item.quantity || 1;
            const itemTotal = (item.price || 0) * qty;

            // FBR usually expects SaleValue to be the amount BEFORE tax
            const itemTax = itemTotal * (taxPercentage / 100);
            const saleValue = itemTotal;

            return {
                ItemCode: item.id?.slice(0, 20) || "000",
                ItemName: item.title?.toUpperCase().slice(0, 50) || "ITEM",
                PCTCode: "0000.0000",
                Quantity: qty,
                TaxRate: taxPercentage,
                SaleValue: Number(saleValue.toFixed(2)),
                TaxAmount: Number(itemTax.toFixed(2)),
                TotalAmount: Number((saleValue + itemTax).toFixed(2)),
                Discount: 0
            };
        });

        const now = new Date();
        const formattedDate = now.getFullYear() + '-' +
            String(now.getMonth() + 1).padStart(2, '0') + '-' +
            String(now.getDate()).padStart(2, '0') + ' ' +
            String(now.getHours()).padStart(2, '0') + ':' +
            String(now.getMinutes()).padStart(2, '0') + ':' +
            String(now.getSeconds()).padStart(2, '0');

        return {
            InvoiceNumber: order.orderNumber || order.id.slice(0, 10),
            POSID: parseInt(fbrSettings.posId) || 0,
            USIN: order.id,
            DateTime: formattedDate,
            BuyerNTN: null,
            BuyerCNIC: null,
            BuyerName: order.contactInfo?.fullName || "CASH CUSTOMER",
            BuyerPhoneNumber: order.contactInfo?.phoneNumber || null,
            TotalBillAmount: Number(order.total?.toFixed(2)) || 0,
            TotalQuantity: items.reduce((acc, i) => acc + i.Quantity, 0),
            TotalSalesTaxAmount: Number(order.tax?.toFixed(2)) || 0,
            TotalFurtherTaxAmount: 0,
            TotalDiscount: Number(order.discount?.toFixed(2)) || 0,
            OrderNumber: order.orderNumber || order.id.slice(-6),
            PaymentMode: order.paymentMethod === 'card' ? 2 : 1,
            InvoiceType: 1,
            Items: items
        };
    }
}
