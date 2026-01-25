import { db } from '../firebase';
import { doc, setDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';

/**
 * Utility to update the daily analytics snapshot in 'analytics_vault'.
 * This ensures historical data is preserved even if raw orders are purged.
 */
export const updateAnalyticsVault = async (order: any, oldOrderOrStatus: any | string | null, newStatus: string, forcedDate?: string) => {
    try {
        let today = forcedDate;
        if (!today) {
            const now = new Date();
            today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        }

        const vaultRef = doc(db, 'analytics_vault', today);
        await setDoc(vaultRef, { metadata: { date: today, lastUpdated: serverTimestamp(), isVerified: false } }, { merge: true });

        const updates: any = {};

        // Handle if oldOrderOrStatus is a full order object (Update scenario) or just a status string
        const oldOrder = typeof oldOrderOrStatus === 'object' ? oldOrderOrStatus : null;
        const oldStatus = oldOrder ? oldOrder.status : oldOrderOrStatus;

        const safeOldStatus = typeof oldStatus === 'string' ? oldStatus : null;
        const safeNewStatus = typeof newStatus === 'string' ? newStatus : 'unknown';

        // 1. Status Breakdown Logic
        if (safeOldStatus && !oldOrder) {
            updates[`breakdowns.status.${safeOldStatus}`] = increment(-1);
        }
        if (!oldOrder) {
            updates[`breakdowns.status.${safeNewStatus}`] = increment(1);
        }

        // 2. HELPER: Function to build atomic increments (Positive or Negative)
        const applyOrderImpact = (o: any, multiplier: number) => {
            updates['totals.revenue'] = increment((o.total || 0) * multiplier);
            updates['totals.orderCount'] = increment(1 * multiplier);
            updates['totals.tax'] = increment((o.tax || 0) * multiplier);
            updates['totals.delivery'] = increment((o.deliveryFee || 0) * multiplier);
            updates['totals.packaging'] = increment((o.packagingCharges || 0) * multiplier);

            const netAmount = (o.total || 0) - ((o.tax || 0) + (o.deliveryFee || 0) + (o.packagingCharges || 0));
            updates['totals.netAmount'] = increment(netAmount * multiplier);

            let totalOrderCost = 0;
            const paymentMethod = o.paymentMethod || 'cash';
            const deliveryMethod = o.deliveryMethod || 'pickup';

            updates[`breakdowns.payment.${paymentMethod}`] = increment(1 * multiplier);
            updates[`breakdowns.method.${deliveryMethod}`] = increment(1 * multiplier);

            o.items?.forEach((item: any) => {
                const variantId = item.selectedVariant?.id || '';
                const itemKey = variantId ? `${item.id}-${variantId}` : item.id;
                const categoryId = item.category;
                const itemRevenue = (item.price || 0) * (item.quantity || 1);
                const cp = item.costPrice || item.selectedVariant?.costPrice || 0;
                const itemCost = cp * (item.quantity || 1);
                const itemProfit = itemRevenue - itemCost;
                totalOrderCost += itemCost;

                if (itemKey) {
                    if (multiplier > 0) updates[`insights.items.${itemKey}.name`] = item.title || 'Unknown';
                    updates[`insights.items.${itemKey}.qty`] = increment((item.quantity || 1) * multiplier);
                    updates[`insights.items.${itemKey}.revenue`] = increment(itemRevenue * multiplier);
                    updates[`insights.items.${itemKey}.cost`] = increment(itemCost * multiplier);
                    updates[`insights.items.${itemKey}.profit`] = increment(itemProfit * multiplier);
                }
                if (categoryId) {
                    updates[`insights.categories_revenue.${categoryId}`] = increment(itemRevenue * multiplier);
                    updates[`insights.categories_profit.${categoryId}`] = increment(itemProfit * multiplier);
                }
            });

            updates['totals.cost'] = increment(totalOrderCost * multiplier);
            updates['totals.profit'] = increment((netAmount - totalOrderCost) * multiplier);
        };

        // 3. APPLY LOGIC
        // Case A: UNDO Old Order if it was completed
        if (oldOrder && oldStatus === 'completed') {
            applyOrderImpact(oldOrder, -1);
        } else if (!oldOrder && safeOldStatus === 'completed' && safeNewStatus !== 'completed') {
            applyOrderImpact(order, -1);
        }

        // Case B: APPLY New Order if it is now completed
        if (safeNewStatus === 'completed') {
            applyOrderImpact(order, 1);
        }

        if (Object.keys(updates).length > 0) {
            await updateDoc(vaultRef, updates);
        }
    } catch (err) {
        console.error("Critical error updating analytics vault:", err);
    }
};
