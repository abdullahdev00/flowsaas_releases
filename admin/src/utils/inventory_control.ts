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

export interface InventoryLogItem {
    itemId: string;
    itemName: string;
    quantityChange: number;
    previousQuantity: number;
    newQuantity: number;
}

export interface InventoryLog {
    id?: string;
    itemId?: string;
    itemName?: string;
    type: 'add' | 'deduct' | 'correction' | 'order_deduct' | 'expiry_cleanup' | 'manual_update';
    quantity?: number;
    previousQuantity?: number;
    newQuantity?: number;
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
        const historyRef = collection(db, 'inventory_history');
        await addDoc(historyRef, {
            ...transaction,
            timestamp: new Date()
        });
    } catch (err) {
        console.error("[InventoryLog] Failed to log transaction:", err);
    }
}

/**
 * Deducts inventory based on items in an order.
 * This is designed to be called when an order is first processed in the kitchen or marked ready.
 */
export async function processOrderInventory(order: any) {
    try {
        if (!order || !order.id || !order.items) return;

        // --- PRE-FETCHING (OUTSIDE TRANSACTION) ---

        // 1. Get all Product Data related to the order
        const productIds = Array.from(new Set(order.items.map((i: any) => i.id))) as string[];
        const productSnapshots = await Promise.all(productIds.map(id => getDocs(query(collection(db, 'products'), where('__name__', '==', id)))));
        const productDataMap: Record<string, any> = {};
        productSnapshots.forEach(snap => {
            if (!snap.empty) productDataMap[snap.docs[0].id] = snap.docs[0].data();
        });

        // 2. Identify all Inventory IDs (Template IDs) needed
        const templateInventoryIds = new Set<string>();
        for (const item of order.items) {
            const pData = productDataMap[item.id];
            if (!pData) continue;

            let config = pData.inventoryConfig;
            const variantId = item.variantId || item.selectedVariant?.id;
            if (variantId && pData.variants) {
                const v = pData.variants.find((v: any) => v.id === variantId);
                if (v?.inventoryConfig && v.inventoryConfig.mode !== 'none') config = v.inventoryConfig;
            }

            if (!config) continue;
            if (config.mode === 'ready' && config.readyItemId) templateInventoryIds.add(config.readyItemId);
            if (config.mode === 'recipe' && config.recipe) {
                config.recipe.forEach((r: any) => templateInventoryIds.add(r.ingredientId));
            }
        }

        // 3. Fetch all Template Inventory Items
        const templateInventoryMap: Record<string, any> = {};
        if (templateInventoryIds.size > 0) {
            const ids = Array.from(templateInventoryIds);
            // Fetch in chunks or individuals
            await Promise.all(ids.map(async (id) => {
                const snap = await getDocs(query(collection(db, 'inventory'), where('__name__', '==', id)));
                if (!snap.empty) templateInventoryMap[id] = snap.docs[0].data();
            }));
        }

        // 4. Resolve Local Swaps (Branch-Specific Assets)
        const orderBranchId = order.branchId || '';
        const localSwapMap: Record<string, string> = {}; // templateId -> localId
        const allInventoryRefsMap: Record<string, any> = {}; // finalId -> ref

        if (orderBranchId && orderBranchId !== 'all' && Object.keys(templateInventoryMap).length > 0) {
            const namesToResolve = Array.from(new Set(Object.values(templateInventoryMap).map(inv => inv.name)));
            if (namesToResolve.length > 0) {
                const localQ = query(
                    collection(db, 'inventory'),
                    where('name', 'in', namesToResolve)
                );
                const localSnap = await getDocs(localQ);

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
        await runTransaction(db, async (transaction) => {
            const orderRef = doc(db, 'orders', order.id);
            const orderDoc = await transaction.get(orderRef);
            if (!orderDoc.exists()) return;

            const currentOrderData = orderDoc.data();
            const items = [...(currentOrderData.items || [])];
            let hasChanges = false;

            const inventoryUpdates: Record<string, { quantityChange: number, stockOutChange: number }> = {};
            const productUpdates: Record<string, any> = {};

            const productRefs: Record<string, any> = {};
            for (const id of productIds) {
                const ref = doc(db, 'products', id as string);
                productRefs[id] = ref;
                const snap = await transaction.get(ref);
                if (snap.exists()) productDataMap[id] = snap.data();
            }

            const finalInventoryIds = Array.from(new Set(Object.keys(allInventoryRefsMap))) as string[];
            for (const id of finalInventoryIds) {
                const snap = await transaction.get(allInventoryRefsMap[id as string]);
                if (snap.exists()) templateInventoryMap[id] = snap.data();
            }

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const currentQty = item.quantity || 0;
                const deductedQty = item.deductedQuantity || 0;
                const delta = currentQty - deductedQty;

                if (delta <= 0) continue;

                const pData = productUpdates[item.id] || productDataMap[item.id];
                if (!pData) continue;

                let config = pData.inventoryConfig;
                let activeVariant: any = null;
                const variantId = item.variantId || item.selectedVariant?.id;

                if (variantId && pData.variants) {
                    activeVariant = pData.variants.find((v: any) => v.id === variantId);
                    if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') config = activeVariant.inventoryConfig;
                }

                if (!config || config.mode === 'none') {
                    items[i].deductedQuantity = currentQty;
                    items[i].inventoryDeducted = true;
                    hasChanges = true;
                    continue;
                }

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
                        const newVariants = (productUpdates[item.id]?.variants || pData.variants).map((v: any) => {
                            if (v.id === activeVariant.id) {
                                return { ...v, isAvailable: isNowAvailable, inventoryConfig: { ...v.inventoryConfig, currentStock: nextStock } };
                            }
                            return v;
                        });
                        productUpdates[item.id] = { ...pData, variants: newVariants, isAvailable: pData.isAvailable && newVariants.some((v: any) => v.isAvailable) };
                    } else {
                        productUpdates[item.id] = { ...pData, isAvailable: isNowAvailable, inventoryConfig: { ...pData.inventoryConfig, currentStock: nextStock } };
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

                items[i].deductedQuantity = currentQty;
                items[i].inventoryDeducted = true;
                items[i].inventoryDeductedAt = new Date();
                hasChanges = true;
            }

            if (!hasChanges) return;

            for (const [id, data] of Object.entries(productUpdates)) transaction.update(productRefs[id], data);
            
            const historyRef = collection(db, 'inventory_history');
            const logItems: InventoryLogItem[] = [];
            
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
                    newQuantity: newQty
                });
            }

            if (logItems.length > 0) {
                const logData: Omit<InventoryLog, 'id'> = {
                    type: 'order_deduct',
                    items: logItems,
                    timestamp: new Date(),
                    branchId: order.branchId || 'global',
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    notes: `Order #${order.orderNumber} deduction`,
                    businessDate: order.businessDate || new Date().toISOString().split('T')[0]
                };
                
                transaction.set(doc(historyRef), logData);
            }
            transaction.update(orderRef, { items, inventoryProcessed: true, inventoryProcessedAt: new Date() });
        });

        console.log(`[Inventory] Deducted stock for order ${order.id}`);
        return { success: true };
    } catch (error) {
        console.error(`[Inventory] Deduction failed for order ${order.id}:`, error);
        throw error;
    }
}
