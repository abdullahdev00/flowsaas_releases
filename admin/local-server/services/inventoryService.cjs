const db = require('../db.cjs');

/**
 * Professional Inventory & Menu Service for PouchDB
 */
const InventoryService = {
    /**
     * Bulk Sync Menu from Firebase
     * Clears local items and inserts new ones
     */
    async bulkSyncMenu(items) {
        try {
            console.log(`📦 Smart Syncing ${items.length} items to PouchDB...`);
            
            const incomingIds = items.map(i => i.id).filter(Boolean);
            
            // 1. Fetch existing items to check sync status and get _revs
            const findResult = await db.inventory.find({
                selector: { _id: { $in: incomingIds } }
            });
            const existingMap = new Map(findResult.docs.map(d => [d._id, d]));
            
            // 2. Prepare final docs list
            const finalDocs = items.map(item => {
                const existing = existingMap.get(item.id);
                
                // If local item is unsynced, PRESERVE it (do not overwrite with cloud data)
                if (existing && existing.syncedToCloud === false) {
                    return null; 
                }

                // Prepare the doc for PouchDB
                return {
                    ...item,
                    _id: item.id,
                    _rev: existing?._rev, 
                    syncedToCloud: true,
                    // If it's a menu item, preserve its type. Otherwise, detect inventory intent.
                    type: item.type || (item.unit || item.quantity !== undefined || item.minStock !== undefined ? 'inventory' : undefined)
                };
            }).filter(Boolean);

            if (finalDocs.length > 0) {
                const result = await db.inventory.bulkDocs(finalDocs);
                console.log(`✅ Inventory Sync: Updated ${finalDocs.length} items. Total incoming: ${items.length}`);
                return result;
            }
            
            return { success: true, message: 'No updates needed' };
        } catch (err) {
            console.error('Inventory Smart Sync Error:', err);
            throw err;
        }
    },

    /**
     * Bulk Sync History from Firebase
     * Incremental sync for history logs
     */
    async bulkSyncHistory(logs) {
        try {
            console.log(`📜 Syncing ${logs.length} history logs to PouchDB...`);
            
            const docs = logs.map(log => ({
                ...log,
                _id: log.id,
                syncedToCloud: true 
            }));

            const ids = docs.map(d => d._id);
            const existing = await db.inventory_history.find({
                selector: { _id: { $in: ids } }
            });
            const revMap = new Map(existing.docs.map(d => [d._id, d._rev]));
            
            const finalDocs = docs.map(d => ({
                ...d,
                _rev: revMap.get(d._id)
            }));

            const result = await db.inventory_history.bulkDocs(finalDocs);
            return result;
        } catch (err) {
            console.error('Inventory History bulk sync error:', err);
            throw err;
        }
    },

    /**
     * Get Local Inventory
     */
    async getInventory() {
        try {
            const result = await db.inventory.allDocs({ include_docs: true });
            const inventory = result.rows
                .map(row => row.doc)
                .filter(doc => {
                    if (!doc.name) return false;
                    
                    const isInventory = doc.type === 'inventory';
                    const isTrackedProduct = (doc.type === 'product' && doc.inventoryConfig);
                    const hasInventoryFields = (doc.unit || doc.minStock !== undefined || doc.quantity !== undefined);
                    const isRestrictedType = ['category', 'deal'].includes(doc.type);

                    return isInventory || isTrackedProduct || (hasInventoryFields && !isRestrictedType);
                });
            
            if (inventory.length === 0 && result.rows.length > 0) {
                console.warn(`⚠️ getInventory: Filtered out ALL ${result.rows.length} documents. Check type/fields.`);
            }
            
            return inventory;
        } catch (err) {
            console.error('Fetch Inventory Error:', err);
            throw err;
        }
    },

    /**
     * Save/Create a new Inventory Item
     */
    async saveInventoryItem(itemData) {
        try {
            const timestamp = new Date().toISOString();
            const id = itemData.id || `item_${Math.random().toString(36).substr(2, 9)}`;
            const doc = {
                _id: id,
                ...itemData,
                id: id, // Ensure ID is consistent
                updatedAt: timestamp,
                type: itemData.type || 'inventory'
            };
            
            const result = await db.inventory.put(doc);
            
            // Add to sync queue
            const OrderService = require('./orderService.cjs');
            await OrderService.addToSyncQueue(id, 'inventory');
            
            return { success: true, id, rev: result.rev };
        } catch (err) {
            console.error('Save Inventory Item Error:', err);
            throw err;
        }
    },

    /**
     * Update an existing Inventory Item
     */
    async updateInventoryItem(id, itemData) {
        try {
            const current = await db.inventory.get(id);
            const timestamp = new Date().toISOString();
            
            const updated = {
                ...current,
                ...itemData,
                _id: id,
                updatedAt: timestamp
            };
            
            const result = await db.inventory.put(updated);
            
            // Add to sync queue
            const OrderService = require('./orderService.cjs');
            await OrderService.addToSyncQueue(id, 'inventory');
            
            return { success: true, id, rev: result.rev };
        } catch (err) {
            console.error('Update Inventory Item Error:', err);
            throw err;
        }
    },

    /**
     * Delete an Inventory Item
     */
    async deleteInventoryItem(id) {
        try {
            const current = await db.inventory.get(id);
            const result = await db.inventory.remove(current);
            
            // For deletion, we might need a special sync queue entry or just let it be
            // In a simple system, we just mark as deleted in sync queue if supported
            // Or handle it during cloud reconcile.
            
            return { success: true, id };
        } catch (err) {
            console.error('Delete Inventory Item Error:', err);
            throw err;
        }
    },

    /**
     * Deducts inventory based on an order in local PouchDB
     */
    async processOrderInLocal(order) {
        try {
            if (!order || !order.id || !order.items) return { success: false, error: 'Invalid Order' };

            // 1. Fetch current order to check idempotency
            let currentOrder;
            try {
                currentOrder = await db.orders.get(order.id);
            } catch (e) {
                // If it's a new order not yet saved, use the passed order
                currentOrder = { ...order };
            }

            // ATOMIC CHECK: If already processed, STOP IMMEDIATELY
            if (currentOrder.inventoryProcessed) {
                console.log(`Order ${order.id} already processed for inventory.`);
                return { success: true, alreadyProcessed: true };
            }
            
            // Temporary block to prevent parallel execution in the same process
            if (global.processingOrders && global.processingOrders.has(order.id)) {
                return { success: false, error: 'Processing in progress' };
            }
            if (!global.processingOrders) global.processingOrders = new Set();
            global.processingOrders.add(order.id);

            try {

            // 2. Prepare Data Structure for bulk updates
            const inventoryUpdates = new Map(); // id -> { doc, qtyChange, stockOutChange }
            const logItems = [];
            const timestamp = new Date().toISOString();

            // 3. Helper to resolve and apply deduction
            const applyDeduction = async (productId, variantId, delta) => {
                try {
                    const product = await db.inventory.get(productId).catch(() => null);
                    if (!product || product.type !== 'product') return;

                    let config = product.inventoryConfig;
                    let activeVariant = null;

                    if (variantId && product.variants) {
                        activeVariant = product.variants.find(v => v.id === variantId);
                        if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') {
                            config = activeVariant.inventoryConfig;
                        }
                    }

                    if (!config || config.mode === 'none') return;

                    if (config.mode === 'stock' || config.mode === 'ready') {
                        let targetDocId = productId;
                        if (config.mode === 'ready' && config.readyItemId) targetDocId = config.readyItemId;

                        console.log(`[InventoryDebug] Direct deduction: ${targetDocId} (-${delta})`);
                        if (!inventoryUpdates.has(targetDocId)) {
                            const doc = await db.inventory.get(targetDocId).catch(() => null);
                            if (doc) inventoryUpdates.set(targetDocId, { doc, qtyChange: 0, stockOutChange: 0 });
                        }

                        const update = inventoryUpdates.get(targetDocId);
                        if (update) {
                            update.qtyChange -= delta;
                            update.stockOutChange += delta;
                        }
                    } else if (config.mode === 'recipe' && config.recipe) {
                        console.log(`[InventoryDebug] Recipe deduction for ${productId} (Variant: ${variantId}) x ${delta}`);
                        
                        // Group identical ingredients to prevent double-processing of duplicates in config
                        const groupedRecipe = new Map();
                        for (const ing of config.recipe) {
                            const currentQty = groupedRecipe.get(ing.ingredientId) || 0;
                            groupedRecipe.set(ing.ingredientId, currentQty + Number(ing.quantity));
                        }

                        for (const [ingId, totalQty] of groupedRecipe.entries()) {
                            const deduction = totalQty * delta;
                            console.log(`[InventoryDebug]   -> Ingredient: ${ingId} (-${deduction}) [Aggregated]`);
                            
                            if (!inventoryUpdates.has(ingId)) {
                                const doc = await db.inventory.get(ingId).catch(() => null);
                                if (doc) inventoryUpdates.set(ingId, { doc, qtyChange: 0, stockOutChange: 0 });
                            }
                            const update = inventoryUpdates.get(ingId);
                            if (update) {
                                update.qtyChange -= deduction;
                                update.stockOutChange += deduction;
                            }
                        }
                    }
                } catch (e) { console.error('Deduction Error:', e); }
            };

            // 4. Process all order items
            const items = [...(currentOrder.items || [])];
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const delta = (item.quantity || 0) - (item.deductedQuantity || 0);
                if (delta <= 0) continue;

                // Main Item
                console.log(`[InventoryDebug] Processing main item: ${item.name || item.id} (Quantity: ${delta})`);
                await applyDeduction(item.id, item.variantId || item.selectedVariant?.id, delta);

                // Sub Items (Bundles / Add-ons)
                if (item.subItems && Array.isArray(item.subItems)) {
                    for (const si of item.subItems) {
                        console.log(`[InventoryDebug] Processing sub-item: ${si.name || si.id} (Quantity: ${si.quantity || 1}) for main item: ${item.name || item.id}`);
                        await applyDeduction(si.id, si.variantId || si.selectedVariant?.id, (si.quantity || 1) * delta);
                    }
                }

                items[i].deductedQuantity = item.quantity;
                items[i].inventoryDeducted = true;
            }

            // 5. Prepare results for bulkDocs
            const finalDocsToUpdate = [];
            for (const [id, update] of inventoryUpdates.entries()) {
                const prevQty = update.doc.quantity || 0;
                const newQty = prevQty + update.qtyChange;
                
                finalDocsToUpdate.push({
                    ...update.doc,
                    quantity: newQty,
                    stockOut: (update.doc.stockOut || 0) + update.stockOutChange,
                    updatedAt: timestamp
                });

                logItems.push({
                    itemId: id,
                    itemName: update.doc.name || 'Unknown',
                    quantityChange: update.qtyChange,
                    previousQuantity: prevQty,
                    newQuantity: newQty
                });
            }

            // 6. Finalize Order and History Log
            if (finalDocsToUpdate.length > 0) {
                // Update Inventory
                await db.inventory.bulkDocs(finalDocsToUpdate);

                // Create Log
                const historyLog = {
                    _id: `log_${timestamp}_${order.id}`,
                    type: 'order_deduct',
                    items: logItems,
                    timestamp,
                    businessDate: order.businessDate || null,
                    branchId: order.branchId || 'global',
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    notes: `Local Order #${order.orderNumber} deduction`
                };
                await db.inventory_history.put(historyLog);
                console.log(`[InventoryHistory] Created order log: ${historyLog._id} for businessDate: ${historyLog.businessDate}`);

                // Update Sync Queue for the history log
                const OrderService = require('./orderService.cjs');
                await OrderService.addToSyncQueue(historyLog._id, 'inventory_history');
            }

            // Mark Order as processed
            currentOrder.items = items;
            currentOrder.inventoryProcessed = true;
            currentOrder.inventoryProcessedAt = timestamp;
            await db.orders.put(currentOrder);

            } finally {
                if (global.processingOrders) global.processingOrders.delete(order.id);
            }

            return { success: true, changes: logItems.length };
        } catch (err) {
            console.error('Local Inventory Process Error:', err);
            throw err;
        }
    },

    /**
     * Reverts inventory deductions for an order locally
     */
    async revertOrderInLocal(order) {
        try {
            if (!order || !order.id) return { success: false, error: 'Invalid Order' };

            const currentOrder = await db.orders.get(order.id);
            if (!currentOrder.inventoryProcessed) return { success: true, alreadyReverted: true };

            const inventoryUpdates = new Map();
            const logItems = [];
            const timestamp = new Date().toISOString();

            // Helper to resolve and apply REVERSION
            const applyReversion = async (productId, variantId, delta) => {
                try {
                    const product = await db.inventory.get(productId).catch(() => null);
                    if (!product || product.type !== 'product') return;

                    let config = product.inventoryConfig;
                    let activeVariant = null;

                    if (variantId && product.variants) {
                        activeVariant = product.variants.find(v => v.id === variantId);
                        if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') {
                            config = activeVariant.inventoryConfig;
                        }
                    }

                    if (!config || config.mode === 'none') return;

                    if (config.mode === 'stock' || config.mode === 'ready') {
                        let targetDocId = productId;
                        if (config.mode === 'ready' && config.readyItemId) targetDocId = config.readyItemId;

                        if (!inventoryUpdates.has(targetDocId)) {
                            const doc = await db.inventory.get(targetDocId).catch(() => null);
                            if (doc) inventoryUpdates.set(targetDocId, { doc, qtyChange: 0, stockOutChange: 0 });
                        }
                        const update = inventoryUpdates.get(targetDocId);
                        if (update) {
                            update.qtyChange += delta;
                            update.stockOutChange -= delta;
                        }
                    } else if (config.mode === 'recipe' && config.recipe) {
                        const groupedRecipe = new Map();
                        for (const ing of config.recipe) {
                            const currentQty = groupedRecipe.get(ing.ingredientId) || 0;
                            groupedRecipe.set(ing.ingredientId, currentQty + Number(ing.quantity));
                        }

                        for (const [ingId, totalQty] of groupedRecipe.entries()) {
                            if (!inventoryUpdates.has(ingId)) {
                                const doc = await db.inventory.get(ingId).catch(() => null);
                                if (doc) inventoryUpdates.set(ingId, { doc, qtyChange: 0, stockOutChange: 0 });
                            }
                            const update = inventoryUpdates.get(ingId);
                            if (update) {
                                const revertVal = totalQty * delta;
                                update.qtyChange += revertVal;
                                update.stockOutChange -= revertVal;
                            }
                        }
                    }
                } catch (e) { }
            };

            const items = [...(currentOrder.items || [])];
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const deductedQty = item.deductedQuantity || 0;
                if (deductedQty <= 0) continue;

                await applyReversion(item.id, item.variantId || item.selectedVariant?.id, deductedQty);
                if (item.subItems) {
                    for (const si of item.subItems) {
                        await applyReversion(si.id, si.variantId || si.selectedVariant?.id, (si.quantity || 1) * deductedQty);
                    }
                }
                items[i].deductedQuantity = 0;
                items[i].inventoryDeducted = false;
            }

            const finalDocsToUpdate = [];
            for (const [id, update] of inventoryUpdates.entries()) {
                finalDocsToUpdate.push({
                    ...update.doc,
                    quantity: (update.doc.quantity || 0) + update.qtyChange,
                    stockOut: (update.doc.stockOut || 0) + update.stockOutChange,
                    updatedAt: timestamp
                });

                logItems.push({
                    itemId: id,
                    itemName: update.doc.name || 'Unknown',
                    quantityChange: update.qtyChange,
                    previousQuantity: update.doc.quantity || 0,
                    newQuantity: (update.doc.quantity || 0) + update.qtyChange
                });
            }

            if (finalDocsToUpdate.length > 0) {
                await db.inventory.bulkDocs(finalDocsToUpdate);
                const historyLog = {
                    _id: `revert_${timestamp}_${order.id}`,
                    type: 'correction',
                    items: logItems,
                    timestamp,
                    businessDate: order.businessDate || null,
                    branchId: order.branchId || 'global',
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    notes: `Order #${order.orderNumber} REVERTED locally`
                };
                await db.inventory_history.put(historyLog);
                console.log(`[InventoryHistory] Created revert log: ${historyLog._id} for businessDate: ${historyLog.businessDate}`);
                const OrderService = require('./orderService.cjs');
                await OrderService.addToSyncQueue(historyLog._id, 'inventory_history');
            }

            currentOrder.items = items;
            currentOrder.inventoryProcessed = false;
            currentOrder.inventoryProcessedAt = null;
            await db.orders.put(currentOrder);

            return { success: true, count: logItems.length };
        } catch (err) {
            console.error('Local Inventory Revert Error:', err);
            throw err;
        }
    },
    
    /**
     * Get Local Inventory History
     * Optimized fetch-and-filter strategy for PouchDB stability.
     */
    async getInventoryHistory(date, limitCount, branchId) {
        try {
            console.log(`[InventoryHistory] Fetching history: date=${date}, limit=${limitCount}, branchId=${branchId}`);
            
            let docs = [];
            
            // Phase 1: Selective Fetching
            if (date) {
                // Try businessDate index first
                try {
                    const result = await db.inventory_history.find({
                        selector: { businessDate: date },
                        limit: 1000
                    });
                    docs = result.docs;
                } catch (e) { console.warn("[InventoryHistory] businessDate index failed", e.message); }

                // If no docs, try timestamp range
                if (docs.length === 0) {
                    try {
                        const result = await db.inventory_history.find({
                            selector: {
                                timestamp: {
                                    $gte: `${date}T00:00:00.000Z`,
                                    $lte: `${date}T23:59:59.999Z`
                                }
                            },
                            limit: 1000
                        });
                        docs = result.docs;
                    } catch (e) { console.warn("[InventoryHistory] timestamp range failed", e.message); }
                }
            } else {
                // Fetch latest
                try {
                    const result = await db.inventory_history.find({
                        selector: { timestamp: { $exists: true } },
                        sort: [{ timestamp: 'desc' }],
                        limit: 500
                    });
                    docs = result.docs;
                } catch (e) { console.warn("[InventoryHistory] latest fetch failed", e.message); }
            }

            // Phase 2: Emergency Fallback
            if (docs.length === 0) {
                console.log("[InventoryHistory] Running allDocs fallback...");
                const all = await db.inventory_history.allDocs({ 
                    include_docs: true, 
                    limit: 500, 
                    descending: true 
                });
                docs = all.rows.map(r => r.doc).filter(d => d.timestamp);
            }

            // Phase 3: Reliable Manual Filtering
            let filtered = docs.filter(d => {
                // Date match (businessDate OR timestamp prefix)
                const dateMatches = !date || (d.businessDate === date || (d.timestamp && d.timestamp.startsWith(date)));
                
                // Branch match (target OR global OR null)
                const branchMatches = !branchId || branchId === 'all' || 
                                     d.branchId === branchId || 
                                     d.branchId === 'global' || 
                                     d.branchId === 'all' || 
                                     !d.branchId;
                
                return dateMatches && branchMatches;
            });

            // Phase 4: Sorting & Trimming
            filtered.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
            
            if (limitCount && limitCount !== 'all') {
                filtered = filtered.slice(0, parseInt(limitCount));
            }

            console.log(`[InventoryHistory] Returning ${filtered.length} records`);
            return filtered;
        } catch (err) {
            console.error('Fetch Inventory History Critical Error:', err);
            throw err;
        }
    }
};

module.exports = InventoryService;
