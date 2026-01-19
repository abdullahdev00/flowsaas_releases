import { db } from '../firebase';
import { doc, setDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';

/**
 * Utility to update the daily analytics snapshot in 'analytics_vault'.
 * This ensures historical data is preserved even if raw orders are purged.
 */
export const updateAnalyticsVault = async (order: any, oldStatus: string | null, newStatus: string, forcedDate?: string) => {
    try {
        let today = forcedDate;
        if (!today) {
            const now = new Date();
            today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        }

        const vaultRef = doc(db, 'analytics_vault', today);

        // 1. Ensure document exists and metadata is correct (using nested structure)
        await setDoc(vaultRef, {
            metadata: {
                date: today,
                lastUpdated: serverTimestamp(),
                isVerified: false
            }
        }, { merge: true });

        // 2. Prepare atomic updates using dot-notation (works with updateDoc)
        const updates: any = {};

        // Status Breakdown Transitions
        if (oldStatus) {
            updates[`breakdowns.status.${oldStatus}`] = increment(-1);
        }
        updates[`breakdowns.status.${newStatus}`] = increment(1);

        // Totals and Insights (When status moves to 'completed')
        const isMovedToCompleted = newStatus === 'completed' && oldStatus !== 'completed';
        const isMovedFromCompleted = oldStatus === 'completed' && newStatus !== 'completed';

        if (isMovedToCompleted) {
            updates['totals.revenue'] = increment(order.total || 0);
            updates['totals.orderCount'] = increment(1);
            updates['totals.tax'] = increment(order.tax || 0);
            updates['totals.delivery'] = increment(order.deliveryFee || 0);
            updates['totals.packaging'] = increment(order.packagingCharges || 0);

            const netAmount = (order.total || 0) - ((order.tax || 0) + (order.deliveryFee || 0) + (order.packagingCharges || 0));
            updates['totals.netAmount'] = increment(netAmount);

            let totalOrderCost = 0;

            const paymentMethod = order.paymentMethod || 'cash';
            const deliveryMethod = order.deliveryMethod || 'pickup';
            updates[`breakdowns.payment.${paymentMethod}`] = increment(1);
            updates[`breakdowns.method.${deliveryMethod}`] = increment(1);

            order.items?.forEach((item: any) => {
                const variantId = item.selectedVariant?.id || '';
                const itemKey = variantId ? `${item.id}-${variantId}` : item.id;
                const categoryId = item.category;
                const itemRevenue = (item.price || 0) * (item.quantity || 1);

                // Determine item cost price
                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                const itemCost = cp * (item.quantity || 1);
                const itemProfit = itemRevenue - itemCost;
                totalOrderCost += itemCost;

                if (itemKey) {
                    const displayName = item.selectedVariant?.label
                        ? `${item.title || 'Unknown'} (${item.selectedVariant.label})`
                        : (item.title || 'Unknown');

                    updates[`insights.items.${itemKey}.name`] = displayName;
                    updates[`insights.items.${itemKey}.qty`] = increment(item.quantity || 1);
                    updates[`insights.items.${itemKey}.revenue`] = increment(itemRevenue);
                    updates[`insights.items.${itemKey}.cost`] = increment(itemCost);
                    updates[`insights.items.${itemKey}.profit`] = increment(itemProfit);
                }

                if (categoryId) {
                    updates[`insights.categories_revenue.${categoryId}`] = increment(itemRevenue);
                    updates[`insights.categories_profit.${categoryId}`] = increment(itemProfit);
                }
            });

            updates['totals.cost'] = increment(totalOrderCost);
            updates['totals.profit'] = increment(netAmount - totalOrderCost);

        } else if (isMovedFromCompleted) {
            updates['totals.revenue'] = increment(-(order.total || 0));
            updates['totals.orderCount'] = increment(-1);
            updates['totals.tax'] = increment(-(order.tax || 0));
            updates['totals.delivery'] = increment(-(order.deliveryFee || 0));
            updates['totals.packaging'] = increment(-(order.packagingCharges || 0));

            const netAmount = (order.total || 0) - ((order.tax || 0) + (order.deliveryFee || 0) + (order.packagingCharges || 0));
            updates['totals.netAmount'] = increment(-netAmount);

            let totalOrderCost = 0;

            const paymentMethod = order.paymentMethod || 'cash';
            const deliveryMethod = order.deliveryMethod || 'pickup';
            updates[`breakdowns.payment.${paymentMethod}`] = increment(-1);
            updates[`breakdowns.method.${deliveryMethod}`] = increment(-1);

            order.items?.forEach((item: any) => {
                const variantId = item.selectedVariant?.id || '';
                const itemKey = variantId ? `${item.id}-${variantId}` : item.id;
                const categoryId = item.category;
                const itemRevenue = (item.price || 0) * (item.quantity || 1);

                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                const itemCost = cp * (item.quantity || 1);
                const itemProfit = itemRevenue - itemCost;
                totalOrderCost += itemCost;

                if (itemKey) {
                    updates[`insights.items.${itemKey}.qty`] = increment(-(item.quantity || 1));
                    updates[`insights.items.${itemKey}.revenue`] = increment(-itemRevenue);
                    updates[`insights.items.${itemKey}.cost`] = increment(-itemCost);
                    updates[`insights.items.${itemKey}.profit`] = increment(-itemProfit);
                }

                if (categoryId) {
                    updates[`insights.categories_revenue.${categoryId}`] = increment(-itemRevenue);
                    updates[`insights.categories_profit.${categoryId}`] = increment(-itemProfit);
                }
            });

            updates['totals.cost'] = increment(-totalOrderCost);
            updates['totals.profit'] = increment(-(netAmount - totalOrderCost));
        }

        // 3. Execution using updateDoc to correctly handle nested paths
        await updateDoc(vaultRef, updates);
    } catch (err) {
        console.error("Critical error updating analytics vault:", err);
    }
};
