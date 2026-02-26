
import { db } from '../firebase';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';

/**
 * Service to handle Tax Compliance Synchronization (FBR/PRA)
 */
export const syncOrderWithTaxAuthority = async (order: any, taxConfig: any) => {
    if (!order || !taxConfig || taxConfig.authority === 'NONE') {
        return { success: false, error: 'Tax integration disabled or invalid config' };
    }

    const { authority, posId, licenseKey, environment, sandboxUrl, productionUrl } = taxConfig;
    const apiUrl = environment === 'sandbox' ? sandboxUrl : productionUrl;

    if (!apiUrl) {
        return { success: false, error: 'API URL not configured' };
    }

    try {
        console.log(`[TaxSync] Syncing Order #${order.orderNumber} with ${authority}...`);

        // 1. Format Payload based on Authority
        let payload: any = {};

        if (authority === 'FBR') {
            payload = {
                POSID: posId,
                USIN: order.orderNumber?.toString() || order.id.slice(-6),
                DateTime: new Date().toISOString(),
                BuyerNTN: order.contactInfo?.ntn || "0000000-0",
                BuyerName: order.contactInfo?.fullName || "Walking Customer",
                BuyerPhoneNumber: order.contactInfo?.phoneNumber || "00000000000",
                TotalBillAmount: order.total,
                TotalQuantity: order.items.reduce((acc: number, item: any) => acc + item.quantity, 0),
                TotalSaleValue: order.subtotal,
                TotalTaxCharged: order.tax,
                Discount: order.discount || 0,
                FurtherTax: 0,
                InvoiceType: 1, // Sales Invoice
                PaymentMode: order.paymentMethod === 'cash' ? 1 : 2, // 1 for Cash, 2 for Card
                Items: order.items.map((item: any) => ({
                    ItemCode: item.productId || item.id,
                    ItemName: item.title,
                    PCTCode: "0000.0000",
                    Quantity: item.quantity,
                    TaxRate: (order.tax / order.subtotal) * 100 || 0,
                    SaleValue: item.price * item.quantity,
                    TaxCharged: (item.price * item.quantity * ((order.tax / order.subtotal) || 0)),
                    Discount: 0,
                    TotalAmount: (item.price * item.quantity)
                }))
            };
        } else if (authority === 'PRA') {
            // PRA also uses the standardized PRAL format
            payload = {
                POSID: posId,
                USIN: order.orderNumber?.toString() || order.id.slice(-6),
                DateTime: new Date().toISOString(),
                BuyerNTN: order.contactInfo?.ntn || "0000000-0",
                BuyerName: order.contactInfo?.fullName || "Walking Customer",
                BuyerPhoneNumber: order.contactInfo?.phoneNumber || "00000000000",
                TotalBillAmount: order.total,
                TotalQuantity: order.items.reduce((acc: number, item: any) => acc + item.quantity, 0),
                TotalSaleValue: order.subtotal,
                TotalTaxCharged: order.tax,
                Discount: order.discount || 0,
                FurtherTax: 0,
                InvoiceType: 1, // Sales Invoice
                PaymentMode: order.paymentMethod === 'cash' ? 1 : 2,
                Items: order.items.map((item: any) => ({
                    ItemCode: item.productId || item.id,
                    ItemName: item.title,
                    PCTCode: "0000.0000",
                    Quantity: item.quantity,
                    TaxRate: (order.tax / order.subtotal) * 100 || 0,
                    SaleValue: item.price * item.quantity,
                    TaxCharged: (item.price * item.quantity * ((order.tax / order.subtotal) || 0)),
                    Discount: 0,
                    TotalAmount: (item.price * item.quantity)
                }))
            };
        }

        // 2. Execute API Call
        console.log(`[TaxSync] ${authority} Payload:`, payload);

        let result: any;

        // -- SIMULATION BLOCK FOR TESTING --
        if (licenseKey === 'SIMULATE') {
            console.log(`[TaxSync] Running in SIMULATION mode...`);
            await new Promise(r => setTimeout(r, 1000)); // Simulate delay
            result = {
                InvoiceNumber: `${authority === 'FBR' ? 'FBR' : 'PRA'}${Date.now().toString().slice(-12)}`,
                Code: "100",
                Response: "Simulated Success - Local Testing Only",
                QRData: `SIMULATED_AUTHORITY_VERIFICATION_DATA_${Date.now()}`
            };
        } else {
            // WARNING: Browser-side calls may fail due to CORS or IP Whitelisting (Error 104).
            // In production, this should ideally be routed through a Proxy or Cloud Function.
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${licenseKey}`
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Authority API Error: ${response.status} - ${errorText}`);
            }

            result = await response.json();
        }

        console.log(`[TaxSync] ${authority} Response:`, result);

        // 3. Process Response
        // FBR usually returns 'InvoiceNumber' or 'FBRInvoiceNumber'
        // PRA usually returns 'InvoiceReferenceNumber' or 'InvoiceNumber'
        const irn = result.InvoiceNumber || result.FBRInvoiceNumber || result.InvoiceReferenceNumber || result.irn;
        const qrData = result.QRData || result.qr_data || irn;

        if (!irn || irn === 'Not Available') {
            console.error(`[TaxSync] No valid IRN found in response:`, result);
            throw new Error(result.Response || 'Response received but no valid IRN found.');
        }

        // 4. Update Order in Firestore
        const orderRef = doc(db, 'orders', order.id);
        const taxRegistration = {
            authority,
            posId,
            irn,
            qrData,
            syncedAt: new Date().toISOString(),
            environment
        };

        await updateDoc(orderRef, {
            taxSyncStatus: 'synced',
            taxRegistration,
            timeline: arrayUnion({
                action: 'tax_sync_success',
                value: `Synced with ${authority}. IRN: ${irn}`,
                at: new Date().toISOString(),
                user: { name: 'System (Tax Sync)', role: 'automation' }
            })
        });

        return { success: true, irn, qrData };

    } catch (error: any) {
        console.error(`[TaxSync] Failed for Order #${order.orderNumber}:`, error);

        // Update status to failed
        try {
            const orderRef = doc(db, 'orders', order.id);
            await updateDoc(orderRef, {
                taxSyncStatus: 'failed',
                taxSyncError: error.message,
                timeline: arrayUnion({
                    action: 'tax_sync_failed',
                    value: `Sync Failed: ${error.message}`,
                    at: new Date().toISOString(),
                    user: { name: 'System (Tax Sync)', role: 'automation' }
                })
            });
        } catch (e) {
            console.error('[TaxSync] Could not update failure status in Firestore', e);
        }

        return { success: false, error: error.message };
    }
};
