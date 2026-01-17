import { db } from '../firebase';
import {
    doc,
    increment,
    runTransaction,
} from 'firebase/firestore';

export interface InventoryLog {
    itemId: string;
    change: number;
    reason: string;
    orderId?: string;
    timestamp: Date;
}

/**
 * Deducts inventory based on items in an order.
 * This is designed to be called when an order is first processed in the kitchen or marked ready.
 */
export async function processOrderInventory(order: any) {
    if (!order || !order.id || order.inventoryProcessed) {
        console.log(`[Inventory] Skipping order ${order?.id} - already processed or invalid.`);
        return;
    }

    try {
        await runTransaction(db, async (transaction) => {
            const orderRef = doc(db, 'orders', order.id);
            const orderDoc = await transaction.get(orderRef);

            if (!orderDoc.exists() || orderDoc.data().inventoryProcessed) {
                return;
            }

            // --- STEP 1: READ ALL NECESSARY DOCUMENTS ---

            // A. Get all Product Data
            const productDocsMap: Record<string, any> = {};
            const productRefsMap: Record<string, any> = {};
            for (const item of order.items) {
                if (!productDocsMap[item.id]) {
                    const pRef = doc(db, 'products', item.id);
                    const pDoc = await transaction.get(pRef);
                    if (pDoc.exists()) {
                        productDocsMap[item.id] = pDoc.data();
                        productRefsMap[item.id] = pRef;
                    }
                }
            }

            // B. Look ahead to find all Inventory IDs we need to read
            const inventoryIdsToRead = new Set<string>();
            for (const item of order.items) {
                const pData = productDocsMap[item.id];
                if (!pData) continue;

                let config = pData.inventoryConfig;
                const variantId = item.variantId || item.selectedVariant?.id;

                if (variantId && pData.variants) {
                    const v = pData.variants.find((v: any) => v.id === variantId);
                    if (v?.inventoryConfig && v.inventoryConfig.mode !== 'none') config = v.inventoryConfig;
                }

                if (!config) continue;
                if (config.mode === 'ready' && config.readyItemId) inventoryIdsToRead.add(config.readyItemId);
                if (config.mode === 'recipe' && config.recipe) {
                    config.recipe.forEach((r: any) => inventoryIdsToRead.add(r.ingredientId));
                }
            }

            // C. Read all Inventory Assets
            const inventoryDocsMap: Record<string, any> = {};
            const inventoryRefsMap: Record<string, any> = {};
            for (const invId of Array.from(inventoryIdsToRead)) {
                if (!inventoryDocsMap[invId]) {
                    const invRef = doc(db, 'inventory', invId);
                    const invDoc = await transaction.get(invRef);
                    if (invDoc.exists()) {
                        inventoryDocsMap[invId] = invDoc.data();
                        inventoryRefsMap[invId] = invRef;
                    }
                }
            }

            // --- STEP 2: CALCULATE UPDATES IN MEMORY ---

            const productUpdates: Record<string, any> = {};
            const inventoryUpdates: Record<string, { quantityChange: number, stockOutChange: number }> = {};

            for (const item of order.items) {
                const pData = productUpdates[item.id] || productDocsMap[item.id];
                if (!pData) continue;

                let config = pData.inventoryConfig;
                let activeVariant: any = null;
                const variantId = item.variantId || item.selectedVariant?.id;

                if (variantId && pData.variants) {
                    activeVariant = pData.variants.find((v: any) => v.id === variantId);
                    if (activeVariant?.inventoryConfig && activeVariant.inventoryConfig.mode !== 'none') {
                        config = activeVariant.inventoryConfig;
                    }
                }

                if (!config || config.mode === 'none') continue;
                const itemQty = item.quantity || 1;

                if (config.mode === 'stock' || config.mode === 'ready') {
                    if (config.mode === 'ready' && config.readyItemId) {
                        if (inventoryRefsMap[config.readyItemId]) {
                            const current = inventoryUpdates[config.readyItemId] || { quantityChange: 0, stockOutChange: 0 };
                            inventoryUpdates[config.readyItemId] = {
                                quantityChange: current.quantityChange - itemQty,
                                stockOutChange: current.stockOutChange + itemQty
                            };
                        }
                    } else {
                        const currentQty = config.currentStock || 0;
                        const newQty = Math.max(0, currentQty - itemQty);
                        const isNowAvailable = newQty > 0;

                        if (activeVariant) {
                            const newVariants = pData.variants.map((v: any) => {
                                if (v.id === activeVariant.id) {
                                    return { ...v, isAvailable: isNowAvailable, inventoryConfig: { ...v.inventoryConfig, currentStock: newQty } };
                                }
                                return v;
                            });
                            productUpdates[item.id] = { ...pData, variants: newVariants };
                        } else {
                            productUpdates[item.id] = {
                                ...pData,
                                isAvailable: isNowAvailable,
                                inventoryConfig: { ...pData.inventoryConfig, currentStock: newQty }
                            };
                        }
                    }
                } else if (config.mode === 'recipe' && config.recipe) {
                    for (const ingredient of config.recipe) {
                        if (inventoryRefsMap[ingredient.ingredientId]) {
                            const deduction = ingredient.quantity * itemQty;
                            const current = inventoryUpdates[ingredient.ingredientId] || { quantityChange: 0, stockOutChange: 0 };
                            inventoryUpdates[ingredient.ingredientId] = {
                                quantityChange: current.quantityChange - deduction,
                                stockOutChange: current.stockOutChange + deduction
                            };
                        }
                    }
                }
            }

            // --- STEP 3: PERFORM ALL WRITES ---

            // Update Products
            for (const [id, data] of Object.entries(productUpdates)) {
                transaction.update(productRefsMap[id], data);
            }

            // Update Inventory Assets
            for (const [id, changes] of Object.entries(inventoryUpdates)) {
                // Ensure we are not writing NaN or invalid values
                const qtyChange = changes.quantityChange || 0;
                const stockOutChange = changes.stockOutChange || 0;

                if (qtyChange === 0 && stockOutChange === 0) continue;

                transaction.update(inventoryRefsMap[id], {
                    quantity: increment(qtyChange),
                    stockOut: increment(stockOutChange),
                    updatedAt: new Date()
                });
            }

            // Mark order as processed
            transaction.update(orderRef, {
                inventoryProcessed: true,
                inventoryProcessedAt: new Date()
            });
        });

        console.log(`[Inventory] Successfully processed stock for order ${order.id}`);
        return { success: true };
    } catch (error) {
        console.error(`[Inventory] Error processing order ${order.id}:`, error);
        throw error;
    }
}
