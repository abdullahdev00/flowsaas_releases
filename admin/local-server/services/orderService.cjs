const db = require('../db.cjs');

/**
 * Professional Order Service for PouchDB
 */
const OrderService = {
    /**
     * Get all orders sorted by date
     */
    async getAllOrders() {
        try {
            // Use the find() API to leverage indexes and sort properly
            const result = await db.orders.find({
                selector: {
                    createdAt: { $gt: null } // Match all docs with a createdAt field
                },
                sort: [{ createdAt: 'desc' }]
            });
            return result.docs;
        } catch (err) {
            console.error('PouchDB Fetch Error:', err);
            // Fallback if index isn't ready or fails
            const result = await db.orders.allDocs({ include_docs: true });
            return result.rows.map(row => row.doc);
        }
    },

    /**
     * Save or Update an Order
     */
    async saveOrder(orderData) {
        try {
            // PouchDB requires _id. Use the order's original ID.
            const doc = {
                _id: orderData.id,
                ...orderData,
                updatedAt: new Date().toISOString()
            };

            // Check if it exists to preserve _rev for updates
            try {
                const existing = await db.orders.get(orderData.id);
                doc._rev = existing._rev;
            } catch (e) {
                // New document, ignore error
            }

            const response = await db.orders.put(doc);

            // Also add to sync queue if it's a new or updated local order
            await this.addToSyncQueue(orderData.id, 'order');

            return response;
        } catch (err) {
            console.error('PouchDB Save Error:', err);
            throw err;
        }
    },

    /**
     * Add to Sync Queue
     */
    async addToSyncQueue(entityId, entityType) {
        try {
            const syncId = `sync_${entityType}_${entityId}`;
            const syncDoc = {
                _id: syncId,
                entityId,
                entityType,
                action: 'upsert',
                synced: false,
                queuedAt: new Date().toISOString()
            };

            try {
                const existing = await db.sync_queue.get(syncId);
                syncDoc._rev = existing._rev;
            } catch (e) { }

            return await db.sync_queue.put(syncDoc);
        } catch (err) {
            console.error('Sync Queue Error:', err);
        }
    },

    /**
     * Fetch all unsynced items with their actual data
     */
    async getUnsyncedQueue() {
        try {
            const queueItems = await db.sync_queue.find({
                selector: { synced: false }
            });

            // For each queue item, fetch the actual document (order/inventory)
            const tasks = queueItems.docs.map(async (item) => {
                try {
                    const dataStore = item.entityType === 'order' ? db.orders : db.inventory;
                    const doc = await dataStore.get(item.entityId);
                    return { ...item, data: doc };
                } catch (e) {
                    return null;
                }
            });

            const results = await Promise.all(tasks);
            return results.filter(r => r !== null);
        } catch (err) {
            console.error('Fetch Unsynced Queue Error:', err);
            return [];
        }
    },

    /**
     * Mark an item as synced
     */
    async markAsSynced(syncId) {
        try {
            const item = await db.sync_queue.get(syncId);
            item.synced = true;
            item.syncedAt = new Date().toISOString();
            return await db.sync_queue.put(item);
        } catch (err) {
            console.error('Mark Synced Error:', err);
            throw err;
        }
    },

    /**
     * Get Sync Counts
     */
    async getSyncStatus() {
        try {
            const totalDocs = await db.orders.info();
            const queueInfo = await db.sync_queue.find({
                selector: { synced: false }
            });
            return {
                localOrders: totalDocs.doc_count,
                pendingSync: queueInfo.docs.length
            };
        } catch (err) {
            return { localOrders: 0, pendingSync: 0 };
        }
    }
};

module.exports = OrderService;
