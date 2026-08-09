import { db } from '../firebase';
import {
    doc,
    increment,
    runTransaction,
    query,
    where,
    getDocs,
    collection,
    addDoc
} from 'firebase/firestore';
import { useNotificationStore } from '../store/useNotificationStore';
import { useLocalServerStore } from '../store/useLocalServerStore';

export interface InventoryLogItem {
    itemId: string;
    itemName: string;
    quantityChange: number;
    previousQuantity: number;
    newQuantity: number;
    trackingMode?: 'recipe' | 'stock' | 'ready';
    itemCategory?: 'ingredient' | 'menu_item';
}

export interface InventoryLog {
    id?: string;
    itemId?: string;
    itemName?: string;
    type: 'add' | 'deduct' | 'correction' | 'order_deduct' | 'expiry_cleanup' | 'manual_update';
    quantity?: number;
    previousQuantity?: number;
    newQuantity?: number;
    trackingMode?: 'recipe' | 'stock' | 'ready';
    itemCategory?: 'ingredient' | 'menu_item';
    items?: InventoryLogItem[];
    timestamp: any;
    branchId: string;
    userId?: string;
    userName?: string;
    orderId?: string;
    orderNumber?: string;
    notes?: string;
    businessDate?: string;
}

export async function logInventoryTransaction(transaction: Omit<InventoryLog, 'id' | 'timestamp'>) {
    try {
        const { isLocalFirst, isMongoLocalEnabled, mongoIp, localServerIp, isMongoOnline, isServerOnline, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
        const isAnyLocalMode = isLocalFirst || isMongoLocalEnabled;
        const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
        const isAnyOnline = isMongoLocalEnabled ? isMongoOnline : isServerOnline;

        // --- SQLITE MODE ---
        if (isSqliteLocalEnabled) {
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            const logId = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            const logData: any = {
                ...transaction,
                id: logId,
                timestamp: new Date().toISOString()
            };

            let syncStatus = 'pending';
            if (isSqliteCloudSyncEnabled && navigator.onLine) {
                try {
                    const historyRef = collection(db, 'inventory_history');
                    await addDoc(historyRef, { ...transaction, timestamp: new Date() });
                    syncStatus = 'synced';
                } catch (fbErr) {
                    console.error('[logInventoryTransaction] Firestore sync failed:', fbErr);
                }
            }

            await sqliteService.run(
                'INSERT INTO inventoryhistories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [logId, JSON.stringify(logData), new Date().toISOString(), syncStatus]
            );
            return;
        }

        if (isAnyLocalMode) {
            const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
            if (isTauri) {
                const { mongoService } = await import('../services/mongoService');
                const logId = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                await mongoService.updateOne('inventory_history', { id: logId }, {
                    ...transaction,
                    timestamp: new Date().toISOString(),
                    id: logId
                }, true);
                return;
            }

            if (!isAnyOnline) {
                throw new Error('Local server is offline. Cannot record inventory transaction.');
            }
            // Push history log to local MongoDB server
            const res = await fetch(`http://${activeIp}:3001/api/inventory/history`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...transaction,
                    timestamp: new Date().toISOString(),
                    id: `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
                })
            });
            if (!res.ok) throw new Error('Local history log failed');
            return;
        }

        const historyRef = collection(db, 'inventory_history');
        await addDoc(historyRef, {
            ...transaction,
            timestamp: new Date()
        });
    } catch (err) {
        useNotificationStore.getState().addNotification({
            title: 'Inventory Log Error',
            message: 'Failed to record inventory transaction history.',
            type: 'error',
            persistent: false
        });
    }
}

const getActiveDealItems = (item: any) => {
    const activeItems: any[] = [];
    if (item.category !== 'deals') return activeItems;
    
    // Swapped selections
    if (item.selectedSelections && Array.isArray(item.selectedSelections)) {
        item.selectedSelections.forEach((sel: any) => {
            if (sel) {
                activeItems.push({
                    id: sel.productId,
                    variantId: sel.variantId,
                    flavorId: sel.flavorId,
                    quantity: sel.quantity || 1
                });
            }
        });
    }
    
    // Non-swapped fixed defaults
    if (item.items && Array.isArray(item.items)) {
        item.items.forEach((sub: any, idx: number) => {
            if (sub.selectionType !== 'category' && !sub.isFlavorDynamic) {
                const isSwapped = item.selectedSelections?.some((sel: any) => sel && sel.itemIndex === idx);
                if (!isSwapped) {
                    activeItems.push({
                        id: sub.productId,
                        variantId: sub.variantId,
                        flavorId: sub.flavorId,
                        quantity: sub.quantity || 1
                    });
                }
            }
        });
    }
    return activeItems;
};

/**
 * Deducts inventory based on items in an order.
 * This is designed to be called when an order is first processed in the kitchen or marked ready.
 */
export async function processOrderInventory(order: any) {
    const { localServerIp, isServerOnline, isMongoLocalEnabled, mongoIp, isMongoOnline, isSqliteLocalEnabled } = useLocalServerStore.getState();
    const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
    const isAnyOnline = isMongoLocalEnabled ? isMongoOnline : isServerOnline;

    const terminalStatuses = ['cancelled', 'void', 'refunded'];
    if (order && order.status && terminalStatuses.includes(order.status)) {
        return { success: true, skipped: true, message: "Skipping inventory for terminal status" };
    }

    const isLocalOrder = order?._source === 'mongo_local' || order?._source === 'local_server';

    // --- SQLITE MODE ---
    if (isSqliteLocalEnabled) {
        try {
            if (!order || !order.id || !order.items) return;
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            // Check idempotency
            const orderRows = await sqliteService.query('SELECT data FROM orders WHERE id = ?', [order.id]);
            if (orderRows.length > 0) {
                const orderData = JSON.parse(orderRows[0].data);
                if (orderData.inventoryProcessed) return { success: true };
            }

            // Load products from SQLite
            const productRows = await sqliteService.query('SELECT id, data FROM products');
            const productDataMap: Record<string, any> = {};
            productRows.forEach((r: any) => { const d = JSON.parse(r.data); productDataMap[r.id] = d; });

            // Load inventories from SQLite
            const invRows = await sqliteService.query('SELECT id, data FROM inventories');
            const inventoryDataMap: Record<string, any> = {};
            invRows.forEach((r: any) => { const d = JSON.parse(r.data); inventoryDataMap[r.id] = { ...d, id: r.id }; });

            // Collect product IDs from order
            const collectProductIds = (items: any[]): string[] => {
                const ids = new Set<string>();
                items.forEach(item => {
                    if (item.id) ids.add(item.id);
                    if (item.subItems && Array.isArray(item.subItems)) {
                        item.subItems.forEach((si: any) => { if (si.id) ids.add(si.id); });
                    }
                    if (item.category === 'deals') {
                        const activeDealItems = getActiveDealItems(item);
                        activeDealItems.forEach(di => { if (di.id) ids.add(di.id); });
                    }
                });
                return Array.from(ids);
            };
            const productIds = collectProductIds(order.items);
            if (productIds.length === 0) return;

            // Identify inventory IDs
            const templateInventoryIds = new Set<string>();
            const identifyInventoryIds = (items: any[]) => {
                for (const item of items) {
                    const pData = productDataMap[item.id];
                    if (pData) {
                        let config = pData.inventoryConfig;
                        const variantId = item.variantId || item.selectedVariant?.id;
                        if (variantId && pData.variants) {
                            const v = pData.variants.find((v: any) => v.id === variantId);
                            if (v?.inventoryConfig && v.inventoryConfig.mode !== 'none') config = v.inventoryConfig;
                        }
                        if (config) {
                            if (config.mode === 'ready' && config.readyItemId) templateInventoryIds.add(config.readyItemId);
                            if (config.mode === 'recipe' && config.recipe) {
                                config.recipe.forEach((r: any) => templateInventoryIds.add(r.ingredientId));
                            }
                        }
                    }
                    if (item.subItems && Array.isArray(item.subItems)) identifyInventoryIds(item.subItems);
                    if (item.category === 'deals') {
                        const activeDealItems = getActiveDealItems(item);
                        identifyInventoryIds(activeDealItems);
                    }
                }
            };
            identifyInventoryIds(order.items);

            // Resolve local swaps (branch-specific)
            const orderBranchId = order.branchId || '';
            const localSwapMap: Record<string, string> = {};
            if (orderBranchId && orderBranchId !== 'all') {
                for (const [tid] of Object.entries(Object.fromEntries([...templateInventoryIds].map(id => [id, true])))) {
                    const tData = inventoryDataMap[tid];
                    if (!tData) continue;
                    // Find a local branch-specific item with the same name
                    const localMatch = Object.entries(inventoryDataMap).find(([localId, localData]: [string, any]) => {
                        if (localId === tid) return false;
                        return localData.name === tData.name && (localData.branchId === orderBranchId || (localData.branchIds && localData.branchIds.includes(orderBranchId)));
                    });
                    if (localMatch) localSwapMap[tid] = localMatch[0];
                }
            }

            // Deduction accumulators
            const inventoryUpdates: Record<string, { quantityChange: number; stockOutChange: number }> = {};
            const productUpdates: Record<string, any> = {};
            const items = [...order.items];
            let hasChanges = false;

            const deductProduct = (productId: string, variantId: string | null, delta: number) => {
                const pData = productUpdates[productId] || productDataMap[productId];
                if (!pData) return;
                let config = pData.inventoryConfig;
                let activeVariant: any = null;
                if (variantId && pData.variants) {
                    activeVariant = pData.variants.find((v: any) => v.id === variantId);
                    if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') config = activeVariant.inventoryConfig;
                }
                if (!config || config.mode === 'none') return;

                if (config.mode === 'stock' || config.mode === 'ready') {
                    let isNowAvailable = true;
                    let nextStock = config.currentStock || 0;
                    if (config.mode === 'ready' && config.readyItemId) {
                        const finalInvId = localSwapMap[config.readyItemId] || config.readyItemId;
                        const invDoc = inventoryDataMap[finalInvId];
                        if (invDoc) {
                            const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                            const calculatedQty = (invDoc.quantity || 0) + cur.quantityChange - delta;
                            inventoryUpdates[finalInvId] = { quantityChange: cur.quantityChange - delta, stockOutChange: cur.stockOutChange + delta };
                            isNowAvailable = calculatedQty > 0;
                        }
                    } else {
                        nextStock = Math.max(0, (config.currentStock || 0) - delta);
                        isNowAvailable = nextStock > 0;
                        config.currentStock = nextStock;
                    }
                    if (activeVariant) {
                        const currentVariants = productUpdates[productId]?.variants || pData.variants;
                        const newVariants = currentVariants.map((v: any) => v.id === activeVariant.id ? { ...v, isAvailable: isNowAvailable, inventoryConfig: { ...v.inventoryConfig, currentStock: nextStock } } : v);
                        productUpdates[productId] = { ...pData, variants: newVariants, isAvailable: pData.isAvailable && newVariants.some((v: any) => v.isAvailable) };
                    } else {
                        productUpdates[productId] = { ...pData, isAvailable: isNowAvailable, inventoryConfig: { ...pData.inventoryConfig, currentStock: nextStock } };
                    }
                } else if (config.mode === 'recipe' && config.recipe) {
                    for (const ing of config.recipe) {
                        const finalInvId = localSwapMap[ing.ingredientId] || ing.ingredientId;
                        const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                        const deduction = Number(ing.quantity) * delta;
                        inventoryUpdates[finalInvId] = { quantityChange: cur.quantityChange - deduction, stockOutChange: cur.stockOutChange + deduction };
                    }
                }
            };

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const currentQty = item.quantity || 0;
                const deductedQty = item.deductedQuantity || 0;
                const delta = currentQty - deductedQty;
                if (delta <= 0) continue;
                deductProduct(item.id, item.variantId || item.selectedVariant?.id, delta);
                if (item.subItems && Array.isArray(item.subItems)) {
                    for (const si of item.subItems) deductProduct(si.id, si.variantId || si.selectedVariant?.id, (si.quantity || 1) * delta);
                }
                if (item.category === 'deals') {
                    const activeDealItems = getActiveDealItems(item);
                    for (const di of activeDealItems) {
                        deductProduct(di.id, di.variantId || null, di.quantity * delta);
                    }
                }
                items[i].deductedQuantity = currentQty;
                items[i].inventoryDeducted = true;
                items[i].inventoryDeductedAt = new Date().toISOString();
                hasChanges = true;
            }

            if (!hasChanges) return { success: true };

            const now = new Date().toISOString();

            // Write inventory updates to SQLite
            const logItems: InventoryLogItem[] = [];
            for (const [id, changes] of Object.entries(inventoryUpdates)) {
                if (changes.quantityChange === 0 && changes.stockOutChange === 0) continue;
                const invDoc = inventoryDataMap[id];
                const prevQty = invDoc?.quantity || 0;
                const newQty = prevQty + changes.quantityChange;
                const updatedInv = { ...invDoc, quantity: newQty, stockOut: (invDoc?.stockOut || 0) + changes.stockOutChange, updatedAt: now };
                await sqliteService.run(
                    'INSERT INTO inventories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [id, JSON.stringify(updatedInv), now, 'pending']
                );
                logItems.push({ itemId: id, itemName: invDoc?.name || 'Unknown Item', quantityChange: changes.quantityChange, previousQuantity: prevQty, newQuantity: newQty, trackingMode: 'recipe', itemCategory: 'ingredient' });
            }

            // Write product updates to SQLite and record direct stock logs
            for (const [id, data] of Object.entries(productUpdates)) {
                await sqliteService.run(
                    'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [id, JSON.stringify(data), now, 'pending']
                );

                const oldData = productDataMap[id];
                const prevStock = oldData?.inventoryConfig?.currentStock || 0;
                const newStock = data?.inventoryConfig?.currentStock || 0;
                const stockChange = newStock - prevStock;
                if (stockChange !== 0 || oldData?.inventoryConfig?.mode === 'stock') {
                    logItems.push({
                        itemId: id,
                        itemName: `${data.title || oldData?.title || 'Menu Item'} (Direct Stock)`,
                        quantityChange: stockChange,
                        previousQuantity: prevStock,
                        newQuantity: newStock,
                        trackingMode: 'stock',
                        itemCategory: 'menu_item'
                    });
                }
            }

            // Write history log
            if (logItems.length > 0) {
                const logId = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const logData = {
                    id: logId, type: 'order_deduct', items: logItems, timestamp: now,
                    branchId: order.branchId || 'global', orderId: order.id, orderNumber: order.orderNumber,
                    notes: `Order #${order.orderNumber} deduction (with bundles)`,
                    businessDate: order.businessDate || new Date().toISOString().split('T')[0]
                };
                await sqliteService.run(
                    'INSERT INTO inventoryhistories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                    [logId, JSON.stringify(logData), now, 'pending']
                );
            }

            // Update order in SQLite
            const updatedOrder = { ...order, items, inventoryProcessed: true, inventoryProcessedAt: now };
            await sqliteService.run(
                'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [order.id, JSON.stringify(updatedOrder), now, 'pending']
            );

            useNotificationStore.getState().addNotification({
                id: `inv_deduct_${order.id}`, title: 'Inventory Deducted (Offline)',
                message: `Successfully updated stock for Order #${order.orderNumber}.`, type: 'success'
            });
            return { success: true };
        } catch (error: any) {
            useNotificationStore.getState().addNotification({
                title: 'Inventory Sync Failed', message: `Could not process inventory for order #${order.orderNumber}: ${error.message}`,
                type: 'error', persistent: true
            });
            throw error;
        }
    }


    // LOCAL ROUTING: If it's a local order, we MUST update the local server
    // LOCAL ROUTING: If it's a local order, we MUST update the local server
    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
    if (isLocalOrder && isTauri) {
        try {
            const { mongoService } = await import('../services/mongoService');
            const productList = await mongoService.find('products', {}).catch(() => []);
            const inventoryList = await mongoService.find('inventory', {}).catch(() => []);

            const productDataMap: Record<string, any> = {};
            productList.forEach((p: any) => { productDataMap[p.id] = p; });

            const inventoryDataMap: Record<string, any> = {};
            inventoryList.forEach((inv: any) => { inventoryDataMap[inv.id] = inv; });

            const inventoryUpdates: Record<string, { quantityChange: number, stockOutChange: number }> = {};
            const productUpdates: Record<string, any> = {};
            const items = [...(order.items || [])];
            let hasChanges = false;

            const deductProduct = (productId: string, variantId: string | null, delta: number) => {
                const pData = productUpdates[productId] || productDataMap[productId];
                if (!pData) return;
                let config = pData.inventoryConfig;
                let activeVariant: any = null;
                if (variantId && pData.variants) {
                    activeVariant = pData.variants.find((v: any) => v.id === variantId);
                    if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') config = activeVariant.inventoryConfig;
                }
                if (!config || config.mode === 'none') return;

                if (config.mode === 'stock' || config.mode === 'ready') {
                    let isNowAvailable = true;
                    let nextStock = config.currentStock || 0;
                    if (config.mode === 'ready' && config.readyItemId) {
                        const finalInvId = config.readyItemId;
                        const invDoc = inventoryDataMap[finalInvId];
                        if (invDoc) {
                            const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                            const calculatedQty = (invDoc.quantity || 0) + cur.quantityChange - delta;
                            inventoryUpdates[finalInvId] = { quantityChange: cur.quantityChange - delta, stockOutChange: cur.stockOutChange + delta };
                            isNowAvailable = calculatedQty > 0;
                        }
                    } else {
                        nextStock = Math.max(0, (config.currentStock || 0) - delta);
                        isNowAvailable = nextStock > 0;
                        config.currentStock = nextStock;
                    }
                    if (activeVariant) {
                        const currentVariants = productUpdates[productId]?.variants || pData.variants;
                        const newVariants = currentVariants.map((v: any) => v.id === activeVariant.id ? { ...v, isAvailable: isNowAvailable, inventoryConfig: { ...v.inventoryConfig, currentStock: nextStock } } : v);
                        productUpdates[productId] = { ...pData, variants: newVariants, isAvailable: pData.isAvailable && newVariants.some((v: any) => v.isAvailable) };
                    } else {
                        productUpdates[productId] = { ...pData, isAvailable: isNowAvailable, inventoryConfig: { ...pData.inventoryConfig, currentStock: nextStock } };
                    }
                } else if (config.mode === 'recipe' && config.recipe) {
                    for (const ing of config.recipe) {
                        const finalInvId = ing.ingredientId;
                        const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                        const deduction = Number(ing.quantity) * delta;
                        inventoryUpdates[finalInvId] = { quantityChange: cur.quantityChange - deduction, stockOutChange: cur.stockOutChange + deduction };
                    }
                }
            };

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const currentQty = item.quantity || 0;
                const deductedQty = item.deductedQuantity || 0;
                const delta = currentQty - deductedQty;
                if (delta <= 0) continue;

                deductProduct(item.id, item.variantId || item.selectedVariant?.id, delta);
                if (item.subItems && Array.isArray(item.subItems)) {
                    for (const si of item.subItems) deductProduct(si.id, si.variantId || si.selectedVariant?.id, (si.quantity || 1) * delta);
                }
                if (item.category === 'deals') {
                    const activeDealItems = getActiveDealItems(item);
                    for (const di of activeDealItems) deductProduct(di.id, di.variantId || null, di.quantity * delta);
                }
                items[i].deductedQuantity = currentQty;
                items[i].inventoryDeducted = true;
                items[i].inventoryDeductedAt = new Date().toISOString();
                hasChanges = true;
            }

            if (hasChanges) {
                const now = new Date().toISOString();
                const logItems: InventoryLogItem[] = [];

                for (const [id, changes] of Object.entries(inventoryUpdates)) {
                    if (changes.quantityChange === 0 && changes.stockOutChange === 0) continue;
                    const invDoc = inventoryDataMap[id];
                    const prevQty = invDoc?.quantity || 0;
                    const newQty = prevQty + changes.quantityChange;
                    const updatedInv = { ...invDoc, quantity: newQty, stockOut: (invDoc?.stockOut || 0) + changes.stockOutChange, updatedAt: now };
                    await mongoService.updateOne('inventory', { id }, updatedInv, true);
                    logItems.push({ itemId: id, itemName: invDoc?.name || 'Unknown Item', quantityChange: changes.quantityChange, previousQuantity: prevQty, newQuantity: newQty, trackingMode: 'recipe', itemCategory: 'ingredient' });
                }

                for (const [id, data] of Object.entries(productUpdates)) {
                    await mongoService.updateOne('products', { id }, { ...data, updatedAt: now }, true);
                }

                if (logItems.length > 0) {
                    const logId = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    await mongoService.updateOne('inventory_history', { id: logId }, {
                        id: logId, type: 'order_deduct', items: logItems, timestamp: now,
                        branchId: order.branchId || 'global', orderId: order.id, orderNumber: order.orderNumber,
                        notes: `Order #${order.orderNumber} deduction (with bundles)`,
                        businessDate: order.businessDate || new Date().toISOString().split('T')[0]
                    }, true);
                }

                const updatedOrder = { ...order, items, inventoryProcessed: true, inventoryProcessedAt: now };
                await mongoService.updateOne('orders', { id: order.id }, updatedOrder, true);

                useNotificationStore.getState().addNotification({
                    id: `inv_deduct_${order.id}`,
                    title: 'Local Inventory Deducted',
                    message: `Successfully updated local stock for Order #${order.orderNumber}.`,
                    type: 'success'
                });
            }
            return { success: true };
        } catch (err: any) {
            console.error('Tauri Mongo Inventory Process Error:', err);
        }
    }

    if (isLocalOrder && isAnyOnline) {
        try {
            const res = await fetch(`http://${activeIp}:3001/api/inventory/process-order`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ order })
            });

            if (!res.ok) throw new Error('Local Inventory Process Failed');
            const data = await res.json();
            
            if (data.success && !data.alreadyProcessed) {
                useNotificationStore.getState().addNotification({
                    id: `inv_deduct_${order.id}`,
                    title: 'Local Inventory Deducted',
                    message: `Successfully updated local stock for Order #${order.orderNumber}.`,
                    type: 'success'
                });
            }
            return { success: true };
        } catch (error: any) {
            console.error('Local Inventory Error:', error);
        }
    }

    // CLOUD ROUTING: Only process in cloud if it's a cloud order or if we are in a fallback scenario
    if (isLocalOrder) return { success: false, error: 'Local server offline for local order inventory' };

    // CLOUD PRIMARY
    try {
        if (!order || !order.id || !order.items) return;

        // --- PRE-FETCHING (OUTSIDE TRANSACTION) ---

        // Helper to flatten items and subItems to get all unique product IDs
        const collectProductIds = (items: any[]): string[] => {
            const ids = new Set<string>();
            items.forEach(item => {
                if (item.id) ids.add(item.id);
                if (item.subItems && Array.isArray(item.subItems)) {
                    item.subItems.forEach((si: any) => {
                        if (si.id) ids.add(si.id);
                    });
                }
                if (item.category === 'deals') {
                    const activeDealItems = getActiveDealItems(item);
                    activeDealItems.forEach(di => { if (di.id) ids.add(di.id); });
                }
            });
            return Array.from(ids);
        };

        const productIds = collectProductIds(order.items);
        if (productIds.length === 0) return;

        const productSnapshots = await Promise.all(productIds.map(id => getDocs(query(collection(db, 'products'), where('__name__', '==', id)))));
        const productDataMap: Record<string, any> = {};
        productSnapshots.forEach(snap => {
            if (!snap.empty) productDataMap[snap.docs[0].id] = snap.docs[0].data();
        });

        // Identify all Inventory IDs needed (including those from subItems)
        const templateInventoryIds = new Set<string>();
        
        const identifyInventoryIds = (items: any[]) => {
            for (const item of items) {
                const pData = productDataMap[item.id];
                if (pData) {
                    let config = pData.inventoryConfig;
                    const variantId = item.variantId || item.selectedVariant?.id;
                    if (variantId && pData.variants) {
                        const v = pData.variants.find((v: any) => v.id === variantId);
                        if (v?.inventoryConfig && v.inventoryConfig.mode !== 'none') config = v.inventoryConfig;
                    }

                    if (config) {
                        if (config.mode === 'ready' && config.readyItemId) templateInventoryIds.add(config.readyItemId);
                        if (config.mode === 'recipe' && config.recipe) {
                            config.recipe.forEach((r: any) => templateInventoryIds.add(r.ingredientId));
                        }
                    }
                }

                // Recurse for subItems
                if (item.subItems && Array.isArray(item.subItems)) {
                    identifyInventoryIds(item.subItems);
                }
                if (item.category === 'deals') {
                    const activeDealItems = getActiveDealItems(item);
                    identifyInventoryIds(activeDealItems);
                }
            }
        };

        identifyInventoryIds(order.items);

        // 3. Fetch all Template Inventory Items
        const templateInventoryMap: Record<string, any> = {};
        if (templateInventoryIds.size > 0) {
            const ids = Array.from(templateInventoryIds);
            await Promise.all(ids.map(async (id) => {
                const snap = await getDocs(query(collection(db, 'inventory'), where('__name__', '==', id)));
                if (!snap.empty) templateInventoryMap[id] = snap.docs[0].data();
            }));
        }

        // 4. Resolve Local Swaps
        const orderBranchId = order.branchId || '';
        const localSwapMap: Record<string, string> = {}; 
        const allInventoryRefsMap: Record<string, any> = {}; 

        if (orderBranchId && orderBranchId !== 'all' && Object.keys(templateInventoryMap).length > 0) {
            const namesToResolve = Array.from(new Set(Object.values(templateInventoryMap).map(inv => inv.name)));
            if (namesToResolve.length > 0) {
                // Fetch local inventory items for current branch that match template names
                const localSnap = await getDocs(query(collection(db, 'inventory'), where('name', 'in', namesToResolve)));
                localSnap.forEach(doc => {
                    const data = doc.data();
                    const belongsToOrderBranch = data.branchId === orderBranchId || (data.branchIds && data.branchIds.includes(orderBranchId));
                    if (belongsToOrderBranch) {
                        const template = Object.entries(templateInventoryMap).find(([, tData]) => tData.name === data.name);
                        if (template) {
                            localSwapMap[template[0]] = doc.id;
                            allInventoryRefsMap[doc.id] = doc.ref;
                        }
                    }
                });
            }
        }

        for (const tid of Array.from(templateInventoryIds)) {
            const finalId = localSwapMap[tid] || tid;
            if (!allInventoryRefsMap[finalId]) {
                allInventoryRefsMap[finalId] = doc(db, 'inventory', finalId);
            }
        }

        // --- STEP 4: TRANSACTION ---
        const result = await runTransaction(db, async (transaction) => {
            const orderRef = doc(db, 'orders', order.id);
            const orderDoc = await transaction.get(orderRef);
            if (!orderDoc.exists()) return { changesMade: false };

            const currentOrderData = orderDoc.data();
            
            // 🛡️ IDEMPOTENCY CHECK: If already processed, stop here
            if (currentOrderData.inventoryProcessed) return { changesMade: false };

            const items = [...(currentOrderData.items || [])];
            let hasChanges = false;

            const inventoryUpdates: Record<string, { quantityChange: number, stockOutChange: number }> = {};
            const productUpdates: Record<string, any> = {};
            const productRefs: Record<string, any> = {};
            const logItems: InventoryLogItem[] = [];

            // Initialize references and data for all involved products
            for (const id of productIds) {
                const ref = doc(db, 'products', id);
                productRefs[id] = ref;
                const snap = await transaction.get(ref);
                if (snap.exists()) productDataMap[id] = snap.data();
            }

            // Initialize data for all involved inventory items
            const finalInventoryIds = Array.from(new Set(Object.keys(allInventoryRefsMap)));
            for (const id of finalInventoryIds) {
                const snap = await transaction.get(allInventoryRefsMap[id]);
                if (snap.exists()) templateInventoryMap[id] = snap.data();
            }

            // Helper to deduct a single product unit
            const deductProduct = (productId: string, variantId: string | null, delta: number) => {
                const pData = productUpdates[productId] || productDataMap[productId];
                if (!pData) return;

                let config = pData.inventoryConfig;
                let activeVariant: any = null;

                if (variantId && pData.variants) {
                    activeVariant = pData.variants.find((v: any) => v.id === variantId);
                    if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') config = activeVariant.inventoryConfig;
                }

                if (!config || config.mode === 'none') return;

                if (config.mode === 'stock' || config.mode === 'ready') {
                    let isNowAvailable = true;
                    let nextStock = config.currentStock || 0;

                    if (config.mode === 'ready' && config.readyItemId) {
                        const finalInvId = localSwapMap[config.readyItemId] || config.readyItemId;
                        const invDoc = templateInventoryMap[finalInvId];
                        if (invDoc) {
                            const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                            const calculatedQty = (invDoc.quantity || 0) + cur.quantityChange - delta;
                            inventoryUpdates[finalInvId] = {
                                quantityChange: cur.quantityChange - delta,
                                stockOutChange: cur.stockOutChange + delta
                            };
                            isNowAvailable = calculatedQty > 0;
                        }
                    } else {
                        nextStock = Math.max(0, (config.currentStock || 0) - delta);
                        isNowAvailable = nextStock > 0;
                        config.currentStock = nextStock;
                    }

                    if (activeVariant) {
                        const currentVariants = productUpdates[productId]?.variants || pData.variants;
                        const newVariants = currentVariants.map((v: any) => {
                            if (v.id === activeVariant.id) {
                                return { ...v, isAvailable: isNowAvailable, inventoryConfig: { ...v.inventoryConfig, currentStock: nextStock } };
                            }
                            return v;
                        });
                        productUpdates[productId] = { ...pData, variants: newVariants, isAvailable: pData.isAvailable && newVariants.some((v: any) => v.isAvailable) };
                    } else {
                        productUpdates[productId] = { ...pData, isAvailable: isNowAvailable, inventoryConfig: { ...pData.inventoryConfig, currentStock: nextStock } };
                    }
                } else if (config.mode === 'recipe' && config.recipe) {
                    for (const ing of config.recipe) {
                        const finalInvId = localSwapMap[ing.ingredientId] || ing.ingredientId;
                        const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                        const deduction = Number(ing.quantity) * delta;
                        inventoryUpdates[finalInvId] = {
                            quantityChange: cur.quantityChange - deduction,
                            stockOutChange: cur.stockOutChange + deduction
                        };
                    }
                }
            };

            // Main loop through order items
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const currentQty = item.quantity || 0;
                const deductedQty = item.deductedQuantity || 0;
                const delta = currentQty - deductedQty;

                if (delta <= 0) continue;

                // 1. Deduct main item
                deductProduct(item.id, item.variantId || item.selectedVariant?.id, delta);

                // 2. Deduct sub-items (Bundles)
                if (item.subItems && Array.isArray(item.subItems)) {
                    for (const si of item.subItems) {
                        // Sub-item quantity is usually per-unit of parent. So we multiply by delta.
                        const siQty = si.quantity || 1;
                        deductProduct(si.id, si.variantId || si.selectedVariant?.id, siQty * delta);
                    }
                }

                if (item.category === 'deals') {
                    const activeDealItems = getActiveDealItems(item);
                    for (const di of activeDealItems) {
                        deductProduct(di.id, di.variantId || null, di.quantity * delta);
                    }
                }

                items[i].deductedQuantity = currentQty;
                items[i].inventoryDeducted = true;
                items[i].inventoryDeductedAt = new Date();
                hasChanges = true;
            }

            if (!hasChanges) return;

            // Commit Product Updates & Prepare direct stock logs
            for (const [id, data] of Object.entries(productUpdates)) {
                transaction.update(productRefs[id], data);

                const oldData = productDataMap[id];
                const prevStock = oldData?.inventoryConfig?.currentStock || 0;
                const newStock = data?.inventoryConfig?.currentStock || 0;
                const stockChange = newStock - prevStock;
                if (stockChange !== 0 || oldData?.inventoryConfig?.mode === 'stock') {
                    logItems.push({
                        itemId: id,
                        itemName: `${data.title || oldData?.title || 'Menu Item'} (Direct Stock)`,
                        quantityChange: stockChange,
                        previousQuantity: prevStock,
                        newQuantity: newStock,
                        trackingMode: 'stock',
                        itemCategory: 'menu_item'
                    });
                }
            }
            
            // Commit Inventory Updates & Prepare Logs
            for (const [id, changes] of Object.entries(inventoryUpdates)) {
                if (changes.quantityChange === 0 && changes.stockOutChange === 0) continue;
                
                const invDoc = templateInventoryMap[id];
                const prevQty = invDoc?.quantity || 0;
                const newQty = prevQty + changes.quantityChange;

                transaction.update(allInventoryRefsMap[id], {
                    quantity: increment(changes.quantityChange),
                    stockOut: increment(changes.stockOutChange),
                    updatedAt: new Date()
                });

                logItems.push({
                    itemId: id,
                    itemName: invDoc?.name || 'Unknown Item',
                    quantityChange: changes.quantityChange,
                    previousQuantity: prevQty,
                    newQuantity: newQty,
                    trackingMode: 'recipe',
                    itemCategory: 'ingredient'
                });
            }

            // Write Logs
            if (logItems.length > 0) {
                const logData: Omit<InventoryLog, 'id'> = {
                    type: 'order_deduct',
                    items: logItems,
                    timestamp: new Date(),
                    branchId: order.branchId || 'global',
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    notes: `Order #${order.orderNumber} deduction (with bundles)`,
                    businessDate: order.businessDate || new Date().toISOString().split('T')[0]
                };
                transaction.set(doc(collection(db, 'inventory_history')), logData);
            }

            // Finalize Order state
            transaction.update(orderRef, { items, inventoryProcessed: true, inventoryProcessedAt: new Date() });
            return { changesMade: true, orderNumber: order.orderNumber };
        });

        if (result?.changesMade) {
            useNotificationStore.getState().addNotification({
                id: `inv_deduct_${order.id}`,
                title: 'Inventory Deducted',
                message: `Successfully updated stock for Order #${result.orderNumber || order.orderNumber}.`,
                type: 'success'
            });
        }
        return { success: true };
    } catch (error: any) {
        useNotificationStore.getState().addNotification({
            title: 'Inventory Sync Failed',
            message: `Could not process inventory for order #${order.orderNumber}: ${error.message}`,
            type: 'error',
            persistent: true
        });
        throw error;
    }
}
/**
 * Reverts inventory deductions for an order (e.g., on cancellation).
 */
export async function revertOrderInventory(order: any, force = false) {
    const { localServerIp, isServerOnline, isMongoLocalEnabled, mongoIp, isMongoOnline, isSqliteLocalEnabled } = useLocalServerStore.getState();
    const activeIp = isMongoLocalEnabled ? mongoIp : localServerIp;
    const isAnyOnline = isMongoLocalEnabled ? isMongoOnline : isServerOnline;

    const isLocalOrder = order?._source === 'mongo_local' || order?._source === 'local_server';

    // --- SQLITE MODE ---
    if (isSqliteLocalEnabled) {
        try {
            if (!order || !order.id || !order.items) return;
            const { sqliteService } = await import('../services/sqliteService');
            await sqliteService.initialize();

            // Idempotency: check if already reverted
            if (!force) {
                const orderRows = await sqliteService.query('SELECT data FROM orders WHERE id = ?', [order.id]);
                if (orderRows.length > 0) {
                    const orderData = JSON.parse(orderRows[0].data);
                    if (!orderData.inventoryProcessed) return { success: true };
                }
            }

            // Load products & inventories from SQLite
            const productRows = await sqliteService.query('SELECT id, data FROM products');
            const productDataMap: Record<string, any> = {};
            productRows.forEach((r: any) => { productDataMap[r.id] = JSON.parse(r.data); });

            const invRows = await sqliteService.query('SELECT id, data FROM inventories');
            const inventoryDataMap: Record<string, any> = {};
            invRows.forEach((r: any) => { inventoryDataMap[r.id] = { ...JSON.parse(r.data), id: r.id }; });

            const collectProductIds = (items: any[]): string[] => {
                const ids = new Set<string>();
                items.forEach(item => {
                    if (item.id) ids.add(item.id);
                    if (item.subItems && Array.isArray(item.subItems)) {
                        item.subItems.forEach((si: any) => { if (si.id) ids.add(si.id); });
                    }
                    if (item.category === 'deals') {
                        const activeDealItems = getActiveDealItems(item);
                        activeDealItems.forEach(di => { if (di.id) ids.add(di.id); });
                    }
                });
                return Array.from(ids);
            };
            const productIds = collectProductIds(order.items);
            if (productIds.length === 0) return;

            const templateInventoryIds = new Set<string>();
            const identifyInventoryIds = (items: any[]) => {
                for (const item of items) {
                    const pData = productDataMap[item.id];
                    if (pData) {
                        let config = pData.inventoryConfig;
                        const variantId = item.variantId || item.selectedVariant?.id;
                        if (variantId && pData.variants) {
                            const v = pData.variants.find((v: any) => v.id === variantId);
                            if (v?.inventoryConfig && v.inventoryConfig.mode !== 'none') config = v.inventoryConfig;
                        }
                        if (config) {
                            if (config.mode === 'ready' && config.readyItemId) templateInventoryIds.add(config.readyItemId);
                            if (config.mode === 'recipe' && config.recipe) config.recipe.forEach((r: any) => templateInventoryIds.add(r.ingredientId));
                        }
                    }
                    if (item.subItems) identifyInventoryIds(item.subItems);
                    if (item.category === 'deals') {
                        const activeDealItems = getActiveDealItems(item);
                        identifyInventoryIds(activeDealItems);
                    }
                }
            };
            identifyInventoryIds(order.items);

            const orderBranchId = order.branchId || '';
            const localSwapMap: Record<string, string> = {};
            if (orderBranchId && orderBranchId !== 'all') {
                for (const tid of Array.from(templateInventoryIds)) {
                    const tData = inventoryDataMap[tid];
                    if (!tData) continue;
                    const localMatch = Object.entries(inventoryDataMap).find(([localId, localData]: [string, any]) => {
                        if (localId === tid) return false;
                        return localData.name === tData.name && (localData.branchId === orderBranchId || (localData.branchIds && localData.branchIds.includes(orderBranchId)));
                    });
                    if (localMatch) localSwapMap[tid] = localMatch[0];
                }
            }

            const inventoryUpdates: Record<string, { quantityChange: number; stockOutChange: number }> = {};
            const productUpdates: Record<string, any> = {};
            const items = [...order.items];
            let hasChanges = false;

            const revertProduct = (productId: string, variantId: string | null, delta: number) => {
                const pData = productUpdates[productId] || productDataMap[productId];
                if (!pData) return;
                let config = pData.inventoryConfig;
                let activeVariant: any = null;
                if (variantId && pData.variants) {
                    activeVariant = pData.variants.find((v: any) => v.id === variantId);
                    if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') config = activeVariant.inventoryConfig;
                }
                if (!config || config.mode === 'none') return;

                if (config.mode === 'stock' || config.mode === 'ready') {
                    let nextStock = config.currentStock || 0;
                    if (config.mode === 'ready' && config.readyItemId) {
                        const finalInvId = localSwapMap[config.readyItemId] || config.readyItemId;
                        const invDoc = inventoryDataMap[finalInvId];
                        if (invDoc) {
                            const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                            inventoryUpdates[finalInvId] = { quantityChange: cur.quantityChange + delta, stockOutChange: cur.stockOutChange - delta };
                        }
                    } else {
                        nextStock = (config.currentStock || 0) + delta;
                        config.currentStock = nextStock;
                    }
                    if (activeVariant) {
                        const currentVariants = productUpdates[productId]?.variants || pData.variants;
                        const newVariants = currentVariants.map((v: any) => v.id === activeVariant.id ? { ...v, isAvailable: true, inventoryConfig: { ...v.inventoryConfig, currentStock: nextStock } } : v);
                        productUpdates[productId] = { ...pData, isAvailable: true, variants: newVariants };
                    } else {
                        productUpdates[productId] = { ...pData, isAvailable: true, inventoryConfig: { ...pData.inventoryConfig, currentStock: nextStock } };
                    }
                } else if (config.mode === 'recipe' && config.recipe) {
                    for (const ing of config.recipe) {
                        const finalInvId = localSwapMap[ing.ingredientId] || ing.ingredientId;
                        const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                        const addition = Number(ing.quantity) * delta;
                        inventoryUpdates[finalInvId] = { quantityChange: cur.quantityChange + addition, stockOutChange: cur.stockOutChange - addition };
                    }
                }
            };

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const deductedQty = item.deductedQuantity || 0;
                if (deductedQty <= 0) continue;
                revertProduct(item.id, item.variantId || item.selectedVariant?.id, deductedQty);
                if (item.subItems) {
                    for (const si of item.subItems) revertProduct(si.id, si.variantId || si.selectedVariant?.id, (si.quantity || 1) * deductedQty);
                }
                if (item.category === 'deals') {
                    const activeDealItems = getActiveDealItems(item);
                    for (const di of activeDealItems) {
                        revertProduct(di.id, di.variantId || null, di.quantity * deductedQty);
                    }
                }
                items[i].deductedQuantity = 0;
                items[i].inventoryDeducted = false;
                hasChanges = true;
            }

            if (!hasChanges) return { success: true };

            const now = new Date().toISOString();

            // Write inventory updates
            const logItems: InventoryLogItem[] = [];
            for (const [id, changes] of Object.entries(inventoryUpdates)) {
                if (changes.quantityChange === 0 && changes.stockOutChange === 0) continue;
                const invDoc = inventoryDataMap[id];
                const prevQty = invDoc?.quantity || 0;
                const newQty = prevQty + changes.quantityChange;
                const updatedInv = { ...invDoc, quantity: newQty, stockOut: (invDoc?.stockOut || 0) + changes.stockOutChange, updatedAt: now };
                await sqliteService.run(
                    'INSERT INTO inventories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [id, JSON.stringify(updatedInv), now, 'pending']
                );
                logItems.push({ itemId: id, itemName: invDoc?.name || 'Unknown Item', quantityChange: changes.quantityChange, previousQuantity: prevQty, newQuantity: newQty });
            }

            // Write product updates
            for (const [id, data] of Object.entries(productUpdates)) {
                await sqliteService.run(
                    'INSERT INTO products (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [id, JSON.stringify(data), now, 'pending']
                );
            }

            // Write revert log
            if (logItems.length > 0) {
                const logId = `hist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const logData = {
                    id: logId, type: 'correction' as const, items: logItems, timestamp: now,
                    branchId: order.branchId || 'global', orderId: order.id, orderNumber: order.orderNumber,
                    notes: `Order #${order.orderNumber} REVERTED (Reason: Status Change)`
                };
                await sqliteService.run(
                    'INSERT INTO inventoryhistories (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)',
                    [logId, JSON.stringify(logData), now, 'pending']
                );
            }

            // Update order
            const updatedOrder = { ...order, items, inventoryProcessed: false, inventoryProcessedAt: null };
            await sqliteService.run(
                'INSERT INTO orders (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                [order.id, JSON.stringify(updatedOrder), now, 'pending']
            );

            useNotificationStore.getState().addNotification({
                id: `inv_revert_${order.id}`, title: 'Inventory Reverted (Offline)',
                message: `Stock returned for Order #${order.orderNumber}.`, type: 'warning'
            });
            return { success: true };
        } catch (error: any) {
            useNotificationStore.getState().addNotification({
                title: 'Inventory Reversion Failed', message: `Could not revert inventory for order #${order.orderNumber}: ${error.message}`,
                type: 'error', persistent: true
            });
            throw error;
        }
    }


    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
    if (isLocalOrder && isTauri) {
        try {
            const { mongoService } = await import('../services/mongoService');
            const updatedOrder = { ...order, inventoryProcessed: false, inventoryProcessedAt: null };
            await mongoService.updateOne('orders', { id: order.id }, updatedOrder, true);
            useNotificationStore.getState().addNotification({
                id: `inv_revert_${order.id}`,
                title: 'Local Inventory Reverted',
                message: `Stock returned for Order #${order.orderNumber}.`,
                type: 'warning'
            });
            return { success: true };
        } catch (err: any) {
            console.error('Tauri Mongo Inventory Revert Error:', err);
        }
    }

    if (isLocalOrder && isAnyOnline) {
        try {
            const res = await fetch(`http://${activeIp}:3001/api/inventory/revert-order`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ order })
            });

            if (!res.ok) throw new Error('Local Inventory Revert Failed');
            const data = await res.json();
            
            if (data.success && !data.alreadyReverted) {
                useNotificationStore.getState().addNotification({
                    id: `inv_revert_${order.id}`,
                    title: 'Local Inventory Reverted',
                    message: `Stock returned for Order #${order.orderNumber}.`,
                    type: 'warning'
                });
            }
            return { success: true };
        } catch (error: any) {
            console.error('Local Inventory Revert Error:', error);
        }
    }

    if (isLocalOrder) return { success: false, error: 'Local server offline for local order inventory revert' };

    // CLOUD FALLBACK
    try {
        if (!order || !order.id || !order.items) return;

        const collectProductIds = (items: any[]): string[] => {
            const ids = new Set<string>();
            items.forEach(item => {
                if (item.id) ids.add(item.id);
                if (item.subItems && Array.isArray(item.subItems)) {
                    item.subItems.forEach((si: any) => { if (si.id) ids.add(si.id); });
                }
                if (item.category === 'deals') {
                    const activeDealItems = getActiveDealItems(item);
                    activeDealItems.forEach(di => { if (di.id) ids.add(di.id); });
                }
            });
            return Array.from(ids);
        };
        const productIds = collectProductIds(order.items);
        if (productIds.length === 0) return;

        const productSnapshots = await Promise.all(productIds.map(id => getDocs(query(collection(db, 'products'), where('__name__', '==', id)))));
        const productDataMap: Record<string, any> = {};
        productSnapshots.forEach(snap => {
            if (!snap.empty) productDataMap[snap.docs[0].id] = snap.docs[0].data();
        });

        const templateInventoryIds = new Set<string>();
        const identifyInventoryIds = (items: any[]) => {
            for (const item of items) {
                const pData = productDataMap[item.id];
                if (pData) {
                    let config = pData.inventoryConfig;
                    const variantId = item.variantId || item.selectedVariant?.id;
                    if (variantId && pData.variants) {
                        const v = pData.variants.find((v: any) => v.id === variantId);
                        if (v?.inventoryConfig && v.inventoryConfig.mode !== 'none') config = v.inventoryConfig;
                    }
                    if (config) {
                        if (config.mode === 'ready' && config.readyItemId) templateInventoryIds.add(config.readyItemId);
                        if (config.mode === 'recipe' && config.recipe) {
                            config.recipe.forEach((r: any) => templateInventoryIds.add(r.ingredientId));
                        }
                    }
                }
                if (item.subItems) identifyInventoryIds(item.subItems);
                if (item.category === 'deals') {
                    const activeDealItems = getActiveDealItems(item);
                    identifyInventoryIds(activeDealItems);
                }
            }
        };
        identifyInventoryIds(order.items);

        const templateInventoryMap: Record<string, any> = {};
        if (templateInventoryIds.size > 0) {
            const ids = Array.from(templateInventoryIds);
            await Promise.all(ids.map(async (id) => {
                const snap = await getDocs(query(collection(db, 'inventory'), where('__name__', '==', id)));
                if (!snap.empty) templateInventoryMap[id] = snap.docs[0].data();
            }));
        }

        const orderBranchId = order.branchId || '';
        const localSwapMap: Record<string, string> = {}; 
        const allInventoryRefsMap: Record<string, any> = {}; 

        if (orderBranchId && orderBranchId !== 'all' && Object.keys(templateInventoryMap).length > 0) {
            const namesToResolve = Array.from(new Set(Object.values(templateInventoryMap).map(inv => inv.name)));
            const localSnap = await getDocs(query(collection(db, 'inventory'), where('name', 'in', namesToResolve)));
            localSnap.forEach(doc => {
                const data = doc.data();
                if (data.branchId === orderBranchId || (data.branchIds && data.branchIds.includes(orderBranchId))) {
                    const template = Object.entries(templateInventoryMap).find(([, tData]) => tData.name === data.name);
                    if (template) {
                        localSwapMap[template[0]] = doc.id;
                        allInventoryRefsMap[doc.id] = doc.ref;
                    }
                }
            });
        }

        for (const tid of Array.from(templateInventoryIds)) {
            const finalId = localSwapMap[tid] || tid;
            if (!allInventoryRefsMap[finalId]) allInventoryRefsMap[finalId] = doc(db, 'inventory', finalId);
        }

        const result = await runTransaction(db, async (transaction) => {
            const orderRef = doc(db, 'orders', order.id);
            const orderDoc = await transaction.get(orderRef);
            if (!orderDoc.exists()) return { changesMade: false };

            const currentOrderData = orderDoc.data();

            // 🛡️ IDEMPOTENCY CHECK: If already reverted or never processed, stop here
            if (!force && !currentOrderData.inventoryProcessed) return { changesMade: false };

            const items = force ? [...(order.items || [])] : [...(currentOrderData.items || [])];
            let hasChanges = false;

            const inventoryUpdates: Record<string, { quantityChange: number, stockOutChange: number }> = {};
            const productUpdates: Record<string, any> = {};
            const productRefs: Record<string, any> = {};

            for (const id of productIds) {
                const ref = doc(db, 'products', id);
                productRefs[id] = ref;
                const snap = await transaction.get(ref);
                if (snap.exists()) productDataMap[id] = snap.data();
            }

            const finalInventoryIds = Array.from(new Set(Object.keys(allInventoryRefsMap)));
            for (const id of finalInventoryIds) {
                const snap = await transaction.get(allInventoryRefsMap[id]);
                if (snap.exists()) templateInventoryMap[id] = snap.data();
            }

            const revertProduct = (productId: string, variantId: string | null, delta: number) => {
                const pData = productUpdates[productId] || productDataMap[productId];
                if (!pData) return;
                let config = pData.inventoryConfig;
                let activeVariant: any = null;
                if (variantId && pData.variants) {
                    activeVariant = pData.variants.find((v: any) => v.id === variantId);
                    if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') config = activeVariant.inventoryConfig;
                }
                if (!config || config.mode === 'none') return;

                if (config.mode === 'stock' || config.mode === 'ready') {
                    let nextStock = config.currentStock || 0;
                    if (config.mode === 'ready' && config.readyItemId) {
                        const finalInvId = localSwapMap[config.readyItemId] || config.readyItemId;
                        const invDoc = templateInventoryMap[finalInvId];
                        if (invDoc) {
                            const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                            inventoryUpdates[finalInvId] = {
                                quantityChange: cur.quantityChange + delta,
                                stockOutChange: cur.stockOutChange - delta
                            };
                        }
                    } else {
                        nextStock = (config.currentStock || 0) + delta;
                        config.currentStock = nextStock;
                    }

                    if (activeVariant) {
                        const currentVariants = productUpdates[productId]?.variants || pData.variants;
                        const newVariants = currentVariants.map((v: any) => {
                            if (v.id === activeVariant.id) {
                                return { ...v, isAvailable: true, inventoryConfig: { ...v.inventoryConfig, currentStock: nextStock } };
                            }
                            return v;
                        });
                        productUpdates[productId] = { ...pData, isAvailable: true, variants: newVariants };
                    } else {
                        productUpdates[productId] = { ...pData, isAvailable: true, inventoryConfig: { ...pData.inventoryConfig, currentStock: nextStock } };
                    }
                } else if (config.mode === 'recipe' && config.recipe) {
                    for (const ing of config.recipe) {
                        const finalInvId = localSwapMap[ing.ingredientId] || ing.ingredientId;
                        const cur = inventoryUpdates[finalInvId] || { quantityChange: 0, stockOutChange: 0 };
                        const addition = Number(ing.quantity) * delta;
                        inventoryUpdates[finalInvId] = {
                            quantityChange: cur.quantityChange + addition,
                            stockOutChange: cur.stockOutChange - addition
                        };
                    }
                }
            };

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const deductedQty = item.deductedQuantity || 0;
                if (deductedQty <= 0) continue;

                revertProduct(item.id, item.variantId || item.selectedVariant?.id, deductedQty);
                if (item.subItems) {
                    for (const si of item.subItems) {
                        revertProduct(si.id, si.variantId || si.selectedVariant?.id, (si.quantity || 1) * deductedQty);
                    }
                }
                if (item.category === 'deals') {
                    const activeDealItems = getActiveDealItems(item);
                    for (const di of activeDealItems) {
                        revertProduct(di.id, di.variantId || null, di.quantity * deductedQty);
                    }
                }

                items[i].deductedQuantity = 0;
                items[i].inventoryDeducted = false;
                hasChanges = true;
            }

            if (!hasChanges) return;

            for (const [id, data] of Object.entries(productUpdates)) transaction.update(productRefs[id], data);
            
            const logItems: InventoryLogItem[] = [];
            for (const [id, changes] of Object.entries(inventoryUpdates)) {
                if (changes.quantityChange === 0 && changes.stockOutChange === 0) continue;
                const invDoc = templateInventoryMap[id];
                transaction.update(allInventoryRefsMap[id], {
                    quantity: increment(changes.quantityChange),
                    stockOut: increment(changes.stockOutChange),
                    updatedAt: new Date()
                });
                logItems.push({
                    itemId: id,
                    itemName: invDoc?.name || 'Unknown Item',
                    quantityChange: changes.quantityChange,
                    previousQuantity: invDoc?.quantity || 0,
                    newQuantity: (invDoc?.quantity || 0) + changes.quantityChange
                });
            }

            if (logItems.length > 0) {
                const logData: Omit<InventoryLog, 'id'> = {
                    type: 'correction',
                    items: logItems,
                    timestamp: new Date(),
                    branchId: order.branchId || 'global',
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    notes: `Order #${order.orderNumber} REVERTED (Reason: Status Change)`,
                };
                transaction.set(doc(collection(db, 'inventory_history')), logData);
            }

            transaction.update(orderRef, { items, inventoryProcessed: false, inventoryProcessedAt: null });
            return { changesMade: true, orderNumber: order.orderNumber };
        });

        if (result?.changesMade) {
            useNotificationStore.getState().addNotification({
                id: `inv_revert_${order.id}`,
                title: 'Inventory Reverted',
                message: `Successfully returned stock for Order #${result.orderNumber || order.orderNumber}.`,
                type: 'warning'
            });
        }
        return { success: true };
    } catch (error: any) {
        useNotificationStore.getState().addNotification({
            title: 'Inventory Reversion Failed',
            message: `Could not revert inventory for order #${order.orderNumber}: ${error.message}`,
            type: 'error',
            persistent: true
        });
        throw error;
    }
}
