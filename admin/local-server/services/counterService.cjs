const db = require('../db.cjs');

/**
 * Service to manage local counters (like Order Numbers)
 */
const CounterService = {
    /**
     * Get the next available order number and increment it
     */
    async getNextOrderNumber() {
        const id = 'order_number_counter';
        try {
            let doc;
            try {
                doc = await db.settings.get(id);
            } catch (err) {
                // Initialize if not exists
                doc = { _id: id, lastNumber: 0 };
            }

            doc.lastNumber += 1;
            await db.settings.put(doc);
            
            return doc.lastNumber.toString();
        } catch (err) {
            console.error('Counter Error:', err);
            throw err;
        }
    },

    /**
     * Get current counter without incrementing
     */
    async getCurrentCounter() {
        try {
            const doc = await db.settings.get('order_number_counter');
            return doc.lastNumber;
        } catch (err) {
            return 0;
        }
    }
};

module.exports = CounterService;
