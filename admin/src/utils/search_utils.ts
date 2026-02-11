export const generateSearchKeywords = (displayName: string, phoneNumber: string, whatsappNumber?: string): string[] => {
    const keywords = new Set<string>();

    // 1. Process Name
    if (displayName) {
        const nameParts = displayName.toLowerCase().trim().split(/\s+/);
        nameParts.forEach(part => {
            // Add full words
            if (part) keywords.add(part);

            // Add prefixes for "smart" feel (min 2 chars)
            for (let i = 2; i <= part.length; i++) {
                keywords.add(part.slice(0, i));
            }
        });
    }

    // 2. Process Numbers
    const processPhone = (phone: string) => {
        if (!phone) return;
        const clean = phone.replace(/[\s-+]/g, '');
        keywords.add(clean);
        if (clean.startsWith('92')) keywords.add('0' + clean.slice(2));
        if (clean.startsWith('0')) keywords.add('92' + clean.slice(1));

        // Add last 4 digits for quick lookup
        if (clean.length >= 4) {
            keywords.add(clean.slice(-4));
        }
    };

    processPhone(phoneNumber);
    if (whatsappNumber) processPhone(whatsappNumber);

    return Array.from(keywords);
};
