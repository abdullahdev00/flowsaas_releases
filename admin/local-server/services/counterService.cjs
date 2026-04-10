const db = require('../db.cjs');

/**
 * Service to manage local counters (like Order Numbers)
 */
const CounterService = {
    /**
     * Get the current order number without incrementing
     */
    async getCurrentOrderNumber(branchId = 'default') {
        const id = `order_number_counter_${branchId}`;
        try {
            return await db.settings.get(id);
        } catch (err) {
            // Document doesn't exist yet
            return { lastNumber: 0, updatedAt: new Date().toISOString() };
        }
    },

    /**
     * Get the next available order number and increment it
     */
    async getNextOrderNumber(branchId = 'default') {
        const id = `order_number_counter_${branchId}`;
        try {
            let doc;
            try {
                doc = await db.settings.get(id);
            } catch (err) {
                // Initialize if not exists
                doc = { _id: id, lastNumber: 0 };
            }

            doc.lastNumber = (doc.lastNumber || 0) + 1;
            await db.settings.put(doc);
            
            return doc.lastNumber;
        } catch (err) {
            console.error('Counter Error:', err);
            throw err;
        }
    },

    /**
     * Sync local counter with cloud value
     */
    async syncCounter(branchId = 'default', cloudNumber) {
        const id = `order_number_counter_${branchId}`;
        try {
            let doc;
            const now = new Date().toISOString();
            try {
                doc = await db.settings.get(id);
                // Only sync if cloud value is DIFFERENT AND (Higher OR it is a Reset)
                const currentLocal = doc.lastNumber || 0;
                if (cloudNumber !== currentLocal && (cloudNumber > currentLocal || cloudNumber === 0)) {
                    doc.lastNumber = cloudNumber;
                    doc.updatedAt = now;
                    await db.settings.put(doc);
                }
            } catch (err) {
                // If document does not exist, initialize it
                doc = { _id: id, lastNumber: cloudNumber, updatedAt: now };
                await db.settings.put(doc);
            }
            return doc.lastNumber;
        } catch (err) {
            console.error('Counter Sync Error:', err);
            throw err;
        }
    },

    /**
     * Reset counter to 0
     */
    async resetCounter(branchId = 'default') {
        const id = `order_number_counter_${branchId}`;
        try {
            let doc;
            const now = new Date().toISOString();
            try {
                doc = await db.settings.get(id);
                doc.lastNumber = 0;
                doc.updatedAt = now;
                await db.settings.put(doc);
            } catch (err) {
                // Initialize if not exists
                doc = { _id: id, lastNumber: 0, updatedAt: now };
                await db.settings.put(doc);
            }
            return 0;
        } catch (err) {
            console.error('Counter Reset Error:', err);
            throw err;
        }
    }
};

module.exports = CounterService;
