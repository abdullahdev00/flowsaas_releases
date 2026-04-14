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
            console.log(`📦 Bulk Syncing ${items.length} items to PouchDB...`);
            
            const typesToSync = [...new Set(items.map(i => i.type).filter(Boolean))];
            const incomingIds = items.map(i => i.id).filter(Boolean);
            
            // 1. Identification: Find items that either:
            // - Have the same type OR
            // - Have an ID that matches an incoming item (to prevent conflicts if type was previously missing)
            const findResult = await db.inventory.find({
                selector: {
                    $or: [
                        { type: { $in: typesToSync } },
                        { _id: { $in: incomingIds } }
                    ]
                }
            });
            
            const deleteDocs = findResult.docs.map(doc => ({
                _id: doc._id,
                _rev: doc._rev,
                _deleted: true
            }));
            
            if (deleteDocs.length > 0) {
                await db.inventory.bulkDocs(deleteDocs);
            }

            // 2. Insert new items
            const newDocs = items.map(item => ({
                _id: item.id || `item_${Math.random().toString(36).substr(2, 9)}`,
                ...item
            }));

            const result = await db.inventory.bulkDocs(newDocs);
            console.log('✅ Menu Sync Complete');
            return result;
        } catch (err) {
            console.error('Inventory Sync Error:', err);
            throw err;
        }
    },

    /**
     * Get Local Inventory
     */
    async getInventory() {
        try {
            const result = await db.inventory.allDocs({ include_docs: true });
            // Manually filter by type to avoid complex query/index dependency during transition
            return result.rows
                .map(row => row.doc)
                .filter(doc => doc.type === 'inventory');
        } catch (err) {
            console.error('Fetch Inventory Error:', err);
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
                        let isProductUpdate = true;

                        if (config.mode === 'ready' && config.readyItemId) {
                            targetDocId = config.readyItemId;
                            isProductUpdate = false;
                        }

                        // Get or initialize update object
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
                        for (const ing of config.recipe) {
                            const ingId = ing.ingredientId;
                            if (!inventoryUpdates.has(ingId)) {
                                const doc = await db.inventory.get(ingId).catch(() => null);
                                if (doc) inventoryUpdates.set(ingId, { doc, qtyChange: 0, stockOutChange: 0 });
                            }
                            const update = inventoryUpdates.get(ingId);
                            if (update) {
                                const deduction = Number(ing.quantity) * delta;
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
                await applyDeduction(item.id, item.variantId || item.selectedVariant?.id, delta);

                // Sub Items (Bundles)
                if (item.subItems && Array.isArray(item.subItems)) {
                    for (const si of item.subItems) {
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
                    branchId: order.branchId || 'global',
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    notes: `Local Order #${order.orderNumber} deduction`
                };
                await db.inventory_history.put(historyLog);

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
                        for (const ing of config.recipe) {
                            const ingId = ing.ingredientId;
                            if (!inventoryUpdates.has(ingId)) {
                                const doc = await db.inventory.get(ingId).catch(() => null);
                                if (doc) inventoryUpdates.set(ingId, { doc, qtyChange: 0, stockOutChange: 0 });
                            }
                            const update = inventoryUpdates.get(ingId);
                            if (update) {
                                const revertVal = Number(ing.quantity) * delta;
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
                    branchId: order.branchId || 'global',
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    notes: `Order #${order.orderNumber} REVERTED locally`
                };
                await db.inventory_history.put(historyLog);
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
    }
};

module.exports = InventoryService;
