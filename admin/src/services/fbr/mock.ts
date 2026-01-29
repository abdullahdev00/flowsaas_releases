import type { FBRInvoiceRequest, FBRResponse } from './types';

/**
 * Handles Sandbox/Simulation for FBR Integration
 */
export class FBRMockService {
    public static async simulateSync(request: FBRInvoiceRequest): Promise<FBRResponse> {
        console.log("[FBR SIMULATOR] Intercepting Request:", request);

        // Simulate network latency
        await new Promise(resolve => setTimeout(resolve, 1200));

        return {
            InvoiceNumber: request.InvoiceNumber,
            FBRInvoiceNumber: `FBR-SB-${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
            DateTime: request.DateTime,
            Code: "100",
            Response: "Successfully Verified (SIMULATED)"
        };
    }
}
