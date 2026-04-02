const db = require('../db.cjs');

/**
 * Professional Order Service for PouchDB
 */
const OrderService = {
    /**
     * Get all orders sorted by date
     */
    /**
     * Get all orders with optional filtering
     */
    async getAllOrders(filters = {}) {
        try {
            const { branchId, businessDate, limit = 50 } = filters;
            
            const selector = {
                createdAt: { $gt: null }
            };

            if (branchId && branchId !== 'all') {
                selector.branchId = branchId;
            }

            if (businessDate) {
                selector.businessDate = businessDate;
            }

            // Use the find() API to leverage indexes and sort properly
            const result = await db.orders.find({
                selector,
                sort: [{ createdAt: 'desc' }],
                limit
            });
            return result.docs;
        } catch (err) {
            console.error('PouchDB Fetch Error:', err);
            // Fallback if index isn't ready or fails
            const result = await db.orders.allDocs({ include_docs: true, limit: filters.limit || 50 });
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
     * Partially update an order
     */
    async patchOrder(orderId, patchData) {
        try {
            const existing = await db.orders.get(orderId);
            const updated = {
                ...existing,
                ...patchData,
                _id: orderId,
                _rev: existing._rev,
                updatedAt: new Date().toISOString()
            };

            const response = await db.orders.put(updated);
            
            // Add to sync queue for propagation
            await this.addToSyncQueue(orderId, 'order');
            
            return response;
        } catch (err) {
            console.error('PouchDB Patch Error:', err);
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
            await db.sync_queue.put(item);

            // Also mark the original document as synced if it's an order
            if (item.entityType === 'order') {
                try {
                    const order = await db.orders.get(item.entityId);
                    order.syncedToCloud = true;
                    order.syncedAt = new Date().toISOString();
                    await db.orders.put(order);
                } catch (e) {
                    console.error('Failed to mark order doc as synced:', e);
                }
            }
            return { success: true };
        } catch (err) {
            console.error('Mark Synced Error:', err);
            throw err;
        }
    },

    /**
     * Delete terminal orders that have been successfully synced
     * Terminal Statuses: 'done', 'cancelled', 'refunded', 'void'
     */
    async purgeSyncedOrders() {
        try {
            const terminalStatuses = ['done', 'cancelled', 'refunded', 'void'];
            const result = await db.orders.find({
                selector: {
                    syncedToCloud: true,
                    status: { $in: terminalStatuses }
                }
            });

            const deletedDocs = [];
            for (const doc of result.docs) {
                doc._deleted = true;
                deletedDocs.push(doc);
            }

            if (deletedDocs.length > 0) {
                await db.orders.bulkDocs(deletedDocs);
            }

            // Also cleanup the sync queue for processed items
            const processedItems = await db.sync_queue.find({
                selector: { synced: true }
            });

            const deletedQueue = processedItems.docs.map(d => ({ ...d, _deleted: true }));
            if (deletedQueue.length > 0) {
                await db.sync_queue.bulkDocs(deletedQueue);
            }

            return { success: true, count: deletedDocs.length };
        } catch (err) {
            console.error('Purge Error:', err);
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
