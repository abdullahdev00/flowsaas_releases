/**
 * Utility for managing and generating unique barcodes.
 */

/**
 * Generates a unique 12-digit barcode starting with prefix '200' (standard for internal store codes).
 * It scans all existing products and their variants to prevent any collision.
 * 
 * @param existingProducts Array of all current products in the catalog
 * @returns A unique 12-digit numeric barcode string
 */
export function generateUniqueBarcode(existingProducts: any[]): string {
    const activeBarcodes = new Set<string>();

    existingProducts.forEach((item: any) => {
        if (item.barcode) {
            const bc = String(item.barcode).trim();
            if (bc) activeBarcodes.add(bc.toLowerCase());
        }
        if (item.barcodes && Array.isArray(item.barcodes)) {
            item.barcodes.forEach((bcStr: any) => {
                const bc = String(bcStr).trim();
                if (bc) activeBarcodes.add(bc.toLowerCase());
            });
        }
        if (item.variants && Array.isArray(item.variants)) {
            item.variants.forEach((v: any) => {
                if (v.barcode) {
                    const bc = String(v.barcode).trim();
                    if (bc) activeBarcodes.add(bc.toLowerCase());
                }
            });
        }
    });

    let attempts = 0;
    // Attempt to generate a unique random 12-digit number starting with '200'
    while (attempts < 1000) {
        // Generate 9 random digits (between 100,000,000 and 999,999,999)
        const randPart = Math.floor(100000000 + Math.random() * 900000000);
        const candidate = `200${randPart}`;

        if (!activeBarcodes.has(candidate)) {
            return candidate;
        }
        attempts++;
    }

    // Ultimate fallback using the timestamp suffix
    return `200${Date.now().toString().slice(-9)}`;
}
