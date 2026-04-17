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
            const { branchId, businessDate, since, limit = 50 } = filters;
            
            const selector = {
                createdAt: { $gt: null }
            };

            if (branchId && branchId !== 'all') {
                selector.branchId = branchId;
            }

            if (businessDate) {
                selector.businessDate = businessDate;
            }

            if (since) {
                selector.createdAt = { $gte: since };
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
     * Save Multiple Cloud Orders (Bulk)
     */
    async saveCloudOrdersBatch(orders) {
        try {
            if (!Array.isArray(orders) || orders.length === 0) return { success: true, count: 0 };

            const preparedDocs = [];
            const updatedAt = new Date().toISOString();

            // 1. Prepare all docs. Use get() to find existing _rev if needed.
            const existingRes = await db.orders.allDocs({
                keys: orders.map(o => o.id),
                include_docs: true
            });

            orders.forEach(orderData => {
                const existingRow = existingRes.rows.find(r => r.key === orderData.id);
                
                // Normalize createdAt to ISO string
                let createdAt = orderData.createdAt;
                if (createdAt && typeof createdAt !== 'string') {
                    if (createdAt.seconds) {
                        createdAt = new Date(createdAt.seconds * 1000).toISOString();
                    } else if (createdAt instanceof Date) {
                        createdAt = createdAt.toISOString();
                    } else {
                        createdAt = new Date(createdAt).toISOString();
                    }
                }

                const doc = {
                    _id: orderData.id,
                    ...orderData,
                    createdAt: createdAt || updatedAt,
                    syncedToCloud: true,
                    updatedAt
                };
                if (existingRow && existingRow.doc) {
                    doc._rev = existingRow.doc._rev;
                }
                preparedDocs.push(doc);
            });

            const results = await db.orders.bulkDocs(preparedDocs);
            return { success: true, count: results.length };
        } catch (err) {
            console.error('PouchDB Bulk Cloud-Save Error:', err);
            throw err;
        }
    },

    /**
     * Save Cloud Order (Incoming from Firestore)
     * This avoids adding it to the sync queue since it's already in the cloud.
     */
    async saveCloudOrder(orderData) {
        try {
            const updatedAt = new Date().toISOString();
            
            // Normalize createdAt to ISO string
            let createdAt = orderData.createdAt;
            if (createdAt && typeof createdAt !== 'string') {
                if (createdAt.seconds) { // Firestore Timestamp
                    createdAt = new Date(createdAt.seconds * 1000).toISOString();
                } else if (createdAt instanceof Date) {
                    createdAt = createdAt.toISOString();
                } else {
                    createdAt = new Date(createdAt).toISOString();
                }
            }

            const doc = {
                _id: orderData.id,
                ...orderData,
                createdAt: createdAt || updatedAt,
                syncedToCloud: true, // Mark as already synced
                updatedAt
            };

            // Check if it exists to preserve _rev
            try {
                const existing = await db.orders.get(orderData.id);
                doc._rev = existing._rev;
            } catch (e) { }

            const response = await db.orders.put(doc);
            return response;
        } catch (err) {
            console.error('PouchDB Cloud-Save Error:', err);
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
    async getUnsyncedQueue(limit = 100, branchId) {
        try {
            // 1. Get first 100 unsynced IDs from queue
            const queueItems = await db.sync_queue.find({
                selector: { synced: false },
                limit: branchId ? 999999 : limit // if branchId is provided, we must fetch more to filter locally.
            });

            if (queueItems.docs.length === 0) return [];

            // 2. Fetch actual entity data in bulk
            const orderItems = queueItems.docs.filter(i => i.entityType === 'order');
            const inventoryItems = queueItems.docs.filter(i => i.entityType === 'inventory');
            const historyItems = queueItems.docs.filter(i => i.entityType === 'inventory_history');

            let ordersData = [];
            let inventoryData = [];
            let historyData = [];

            if (orderItems.length > 0) {
                const res = await db.orders.allDocs({
                    keys: orderItems.map(i => i.entityId),
                    include_docs: true
                });
                ordersData = res.rows.filter(r => r.doc).map(r => r.doc);
            }

            if (inventoryItems.length > 0) {
                const res = await db.inventory.allDocs({
                    keys: inventoryItems.map(i => i.entityId),
                    include_docs: true
                });
                inventoryData = res.rows.filter(r => r.doc).map(r => r.doc);
            }

            if (historyItems.length > 0) {
                const res = await db.inventory_history.allDocs({
                    keys: historyItems.map(i => i.entityId),
                    include_docs: true
                });
                historyData = res.rows.filter(r => r.doc).map(r => r.doc);
            }

            // 3. Re-assemble queue objects with their data and filter if branchId
            const assembled = queueItems.docs.map(item => {
                let dataSet;
                if (item.entityType === 'order') dataSet = ordersData;
                else if (item.entityType === 'inventory') dataSet = inventoryData;
                else if (item.entityType === 'inventory_history') dataSet = historyData;
                else return null;

                const doc = dataSet.find(d => d._id === item.entityId);
                return doc ? { ...item, data: doc } : null;
            }).filter(r => r !== null);

            
            // 4. Branch Filtering
            const finalResult = branchId && branchId !== 'all' 
                ? assembled.filter(i => i.data && i.data.branchId === branchId)
                : assembled;

            return finalResult.slice(0, limit);
        } catch (err) {
            console.error('Fetch Unsynced Queue Error:', err);
            return [];
        }
    },

    /**
     * Mark an item as synced (Single item wrapper for batch)
     */
    async markAsSynced(syncId) {
        return this.markBatchAsSynced([syncId]);
    },

    /**
     * Mark multiple items as synced efficiently using bulk uploads
     */
    async markBatchAsSynced(syncIds) {
        try {
            const syncedAt = new Date().toISOString();
            
            // 1. Efficiently fetch all target queue items in bulk
            const queueRes = await db.sync_queue.allDocs({
                keys: syncIds,
                include_docs: true
            });
            const validItems = queueRes.rows.filter(r => r.doc).map(r => r.doc);
            
            // 2. Prepare bulk updates for sync queue
            const syncUpdates = validItems.map(item => ({
                ...item,
                synced: true,
                syncedAt
            }));

            // 3. Extract and fetch original orders in bulk for marking
            const orderIds = validItems.filter(i => i.entityType === 'order').map(i => i.entityId);
            let orderUpdates = [];
            
            if (orderIds.length > 0) {
                const ordersRes = await db.orders.allDocs({
                    keys: orderIds,
                    include_docs: true
                });
                orderUpdates = ordersRes.rows.filter(r => r.doc).map(r => ({
                    ...r.doc,
                    syncedToCloud: true,
                    syncedAt
                }));
            }

            // Mark inventory items as synced
            const inventoryIds = validItems.filter(i => i.entityType === 'inventory').map(i => i.entityId);
            let inventoryUpdates = [];
            if (inventoryIds.length > 0) {
                const invRes = await db.inventory.allDocs({
                    keys: inventoryIds,
                    include_docs: true
                });
                inventoryUpdates = invRes.rows.filter(r => r.doc).map(r => ({
                    ...r.doc,
                    syncedToCloud: true,
                    syncedAt
                }));
            }

            // 4. Fire bulk docs updates (extremely fast)
            const promises = [];
            if (syncUpdates.length > 0) promises.push(db.sync_queue.bulkDocs(syncUpdates));
            if (orderUpdates.length > 0) promises.push(db.orders.bulkDocs(orderUpdates));
            if (inventoryUpdates.length > 0) promises.push(db.inventory.bulkDocs(inventoryUpdates));


            await Promise.all(promises);
            return { success: true, count: validItems.length };
        } catch (err) {
            console.error('Batch Mark Synced Error:', err);
            throw err;
        }
    },

    /**
     * Delete terminal orders that have been successfully synced
     * Terminal Statuses: 'done', 'completed', 'cancelled', 'refunded', 'void'
     */
    async purgeSyncedOrders(branchId) {
        try {
            console.log(`[Purge] Request received for branch: ${branchId || 'all'}`);
            const terminalStatuses = ['done', 'completed', 'cancelled', 'refunded', 'void', 'returned', 'delivered', 'dispatched'];
            let docsToExamine = [];
            
            try {
                const selector = {
                    syncedToCloud: true,
                    status: { $in: terminalStatuses }
                };
                if (branchId && branchId !== 'all') {
                    selector.branchId = branchId;
                }
                const result = await db.orders.find({ selector, limit: 999999 });
                docsToExamine = result.docs;
                console.log(`[Purge] Index find returned ${docsToExamine.length} candidates.`);
            } catch (findErr) {
                const terminalStatuses = ['done', 'completed', 'cancelled', 'refunded', 'void', 'returned', 'delivered', 'dispatched'];
                console.warn('[Purge] Index find failed, using fallback scan.');
                const all = await db.orders.allDocs({ include_docs: true });
                docsToExamine = all.rows
                    .map(r => r.doc)
                    .filter(d => 
                        d &&
                        d.syncedToCloud === true && 
                        terminalStatuses.includes(d.status) &&
                        (!branchId || branchId === 'all' || d.branchId === branchId)
                    );
                console.log(`[Purge] Fallback scan found ${docsToExamine.length} candidates.`);
            }

            const deletedDocs = [];
            for (const doc of docsToExamine) {
                doc._deleted = true;
                deletedDocs.push(doc);
            }

            if (deletedDocs.length > 0) {
                const results = await db.orders.bulkDocs(deletedDocs);
                const errors = results.filter(r => r.error);
                if (errors.length > 0) {
                    console.warn(`[Purge] ${errors.length} docs failed to delete due to conflicts:`, errors.slice(0, 3));
                }
                console.log(`[Purge] Successfully deleted ${deletedDocs.length - errors.length} orders.`);
            } else {
                // Diagnostic check
                const allSyncedResult = await db.orders.allDocs({ include_docs: true });
                const nonTerminalSynced = allSyncedResult.rows
                    .map(r => r.doc)
                    .filter(d => d && d.syncedToCloud === true && !terminalStatuses.includes(d.status));
                
                if (nonTerminalSynced.length > 0) {
                    console.log(`[Purge] No orders deleted, but found ${nonTerminalSynced.length} synced orders with non-terminal statuses: ${[...new Set(nonTerminalSynced.map(d => d.status))].join(', ')}`);
                }
            }

            // Also cleanup the sync queue for processed items to keep things clean
            try {
                const processedItems = await db.sync_queue.find({
                    selector: { synced: true }
                });
                
                if (processedItems.docs.length > 0) {
                    const queueToDelete = processedItems.docs.map(item => ({ ...item, _deleted: true }));
                    await db.sync_queue.bulkDocs(queueToDelete);
                    console.log(`[Purge] Cleaned up ${queueToDelete.length} synced records from sync_queue.`);
                }
            } catch (queueErr) {
                console.warn('[Purge] Failed to cleanup sync queue:', queueErr.message);
            }

            return { success: true, count: deletedDocs.length };
        } catch (err) {
            console.error('[Purge] Critical error during purge:', err);
            throw err;
        }
    },

    /**
     * Get Sync Counts
     */
    async getSyncStatus(branchId) {
        try {
            let totalDocs = 0;
            let syncedCount = 0;
            let pendingCount = 0;
            
            try {
                const terminalStatuses = ['done', 'completed', 'cancelled', 'refunded', 'void', 'returned', 'delivered', 'dispatched'];
                const orderSelector = {};
                if (branchId && branchId !== 'all') orderSelector.branchId = branchId;
                
                const totalDocsResult = await db.orders.find({ selector: orderSelector, limit: 999999 });
                totalDocs = totalDocsResult.docs.length;
                
                // Only count orders that are both synced AND in a terminal state
                // This matches the criteria used in purgeSyncedOrders
                const syncedDocsResult = await db.orders.find({
                    selector: { 
                        ...orderSelector, 
                        syncedToCloud: true,
                        status: { $in: terminalStatuses } 
                    },
                    limit: 999999
                });
                syncedCount = syncedDocsResult.docs.length;
            } catch(e) {
                // strict index fallback
                const terminalStatuses = ['done', 'completed', 'cancelled', 'refunded', 'void', 'returned', 'delivered', 'dispatched'];
                const allOrders = await db.orders.allDocs({ include_docs: true });
                const branchOrders = branchId && branchId !== 'all' ? allOrders.rows.map(r=>r.doc).filter(d=>d.branchId === branchId) : allOrders.rows.map(r=>r.doc);
                totalDocs = branchOrders.length;
                syncedCount = branchOrders.filter(d => d && d.syncedToCloud === true && terminalStatuses.includes(d.status)).length;
            }

            try {
                const pendingSyncResult = await db.sync_queue.find({
                    selector: { synced: false },
                    limit: 999999
                });
                
                if (branchId && branchId !== 'all') {
                    // Queue doesn't expose branchId, so we get length of getUnsyncedQueue
                    const queueData = await this.getUnsyncedQueue(999999, branchId);
                    pendingCount = queueData.length;
                } else {
                    pendingCount = pendingSyncResult.docs.length;
                }
            } catch(e) {
               // ... ignore if queue fails
            }

            return {
                localOrders: totalDocs,
                syncedOrders: syncedCount,
                pendingSync: pendingCount,
                storageUsage: 'Unknown' // PouchDB doesn't easily expose file size
            };
        } catch (err) {
            console.error('Sync Status Error:', err);
            return { localOrders: 0, syncedOrders: 0, pendingSync: 0 };
        }
    }
};

module.exports = OrderService;
