import { db } from '../../firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import type { FBRResponse } from './types';
import { FBRMapper } from './mapper';
import { FBRMockService } from './mock';

/**
 * Main Entry Point for FBR POS Integration
 * Modular Architecture: Extracted Types, Mapping, and Mocking logic.
 */
export class FBRService {
    private static instance: FBRService;

    private constructor() { }

    public static getInstance(): FBRService {
        if (!FBRService.instance) {
            FBRService.instance = new FBRService();
        }
        return FBRService.instance;
    }

    /**
     * Orchestrates the FBR Sync process
     */
    public async syncOrder(orderId: string): Promise<FBRResponse | null> {
        try {
            // 1. Load context (Order & Settings)
            const orderDoc = await getDoc(doc(db, 'orders', orderId));
            const settingsDoc = await getDoc(doc(db, 'settings', 'restaurant'));

            if (!orderDoc.exists() || !settingsDoc.exists()) {
                throw new Error("Missing Document: Order or Restaurant Settings");
            }

            const order = orderDoc.data();
            const fbrSettings = settingsDoc.data().fbrSettings;

            // 2. Feature Toggle Check
            if (!fbrSettings?.enabled || !fbrSettings?.posId) {
                console.log("[FBR] Sync skipped: Integration is disabled or not configured.");
                return null;
            }

            // 3. Map to FBR Standard Format (V1.12)
            const fbrPayload = FBRMapper.mapOrderToFBR(order, fbrSettings);

            // 4. Handle Execution (Sandbox vs Production)
            let response: FBRResponse;

            if (fbrSettings.isSandbox) {
                response = await FBRMockService.simulateSync(fbrPayload);
            } else {
                // PRODUCTION logic (Requires secure backend bridge / Firebase Functions)
                console.warn("[FBR] Production mode requires a secure backend bridge (Firebase Functions).");
                return null;
            }

            // 5. Update Order with FBR Metadata
            await this.finalizeOrderSync(orderId, response, fbrPayload);

            return response;

        } catch (error) {
            await this.handleSyncError(orderId, error);
            return null;
        }
    }

    /**
     * Updates Firestore with successful sync results
     */
    private async finalizeOrderSync(orderId: string, response: FBRResponse, payload: any) {
        await updateDoc(doc(db, 'orders', orderId), {
            fbr_invoice_number: response.FBRInvoiceNumber,
            fbr_sync_status: 'synced',
            fbr_sync_at: new Date().toISOString(),
            fbr_qr_data: `https://fbr.gov.pk/verify/${response.FBRInvoiceNumber}`,
            fbr_request_payload: payload // For audit and troubleshooting
        });
        console.log(`[FBR] Successfully synced Order: ${orderId} -> FBR-INV: ${response.FBRInvoiceNumber}`);
    }

    /**
     * Logs and updates error status
     */
    private async handleSyncError(orderId: string, error: any) {
        console.error(`[FBR] Sync Error for Order ${orderId}:`, error);
        await updateDoc(doc(db, 'orders', orderId), {
            fbr_sync_status: 'failed',
            fbr_last_error: error instanceof Error ? error.message : "Unknown communication error"
        });
    }
}

export const fbrService = FBRService.getInstance();
