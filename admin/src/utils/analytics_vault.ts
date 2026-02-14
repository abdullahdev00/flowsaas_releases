import { db } from '../firebase';
import { doc, setDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';

/**
 * Utility to update the daily analytics snapshot in 'analytics_vault'.
 * Counts revenue if order is COMPLETED OR PAID (and not cancelled/returned).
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

        // Resolve Old and New States
        const oldOrder = typeof oldOrderOrStatus === 'object' ? oldOrderOrStatus : null;
        const oldStatus = oldOrder ? oldOrder.status : (typeof oldOrderOrStatus === 'string' ? oldOrderOrStatus : order.status);
        const oldPaymentStatus = oldOrder ? oldOrder.paymentStatus : (order.paymentStatus); // Fallback to current if only status changed

        const checkAccounted = (status: string, payStatus: string) => {
            const isFinished = status === 'completed';
            const isPaid = payStatus === 'paid';
            const isBadStatus = ['cancelled', 'rejected', 'returned'].includes(status);
            return (isFinished || isPaid) && !isBadStatus;
        };

        const wasAccounted = checkAccounted(oldStatus, oldPaymentStatus);
        const isNowAccounted = checkAccounted(newStatus, order.paymentStatus);

        // 1. Status Breakdown Logic (Purely status based)
        if (oldStatus !== newStatus) {
            if (oldStatus) updates[`breakdowns.status.${oldStatus}`] = increment(-1);
            updates[`breakdowns.status.${newStatus}`] = increment(1);
        }

        // 2. HELPER: Function to build atomic increments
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

            if (multiplier > 0) {
                updates[`breakdowns.payment.${paymentMethod}`] = increment(1);
                updates[`breakdowns.method.${deliveryMethod}`] = increment(1);
            } else {
                updates[`breakdowns.payment.${paymentMethod}`] = increment(-1);
                updates[`breakdowns.method.${deliveryMethod}`] = increment(-1);
            }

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

        // 3. APPLY IMPACT LOGIC
        if (isNowAccounted && !wasAccounted) {
            // New entry to analytics
            applyOrderImpact(order, 1);
        } else if (!isNowAccounted && wasAccounted) {
            // Withdrawal from analytics
            applyOrderImpact(order, -1);
        }
        // If both are true or both are false, no net impact on revenue metrics (only status counts)

        if (Object.keys(updates).length > 0) {
            await updateDoc(vaultRef, updates);
        }
    } catch (err) {
        console.error("Critical error updating analytics vault:", err);
    }
};
