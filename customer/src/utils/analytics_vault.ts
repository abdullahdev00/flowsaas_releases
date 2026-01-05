import { db } from '../lib/firebase';
import { doc, setDoc, increment, serverTimestamp } from 'firebase/firestore';

/**
 * Utility to update the daily analytics snapshot in 'analytics_vault'.
 * This ensures historical data is preserved even if raw orders are purged.
 */
export const updateAnalyticsVault = async (order: any, oldStatus: string | null, newStatus: string) => {
    try {
        // Use local date for daily snapshots
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const today = `${year}-${month}-${day}`;

        const vaultRef = doc(db, 'analytics_vault', today);

        const updates: any = {
            'metadata.lastUpdated': serverTimestamp(),
            'metadata.date': today,
            'metadata.isVerified': false
        };

        // 1. Handle Status Breakdown Transitions
        if (oldStatus) {
            updates[`breakdowns.status.${oldStatus}`] = increment(-1);
        }
        updates[`breakdowns.status.${newStatus}`] = increment(1);

        // Note: For customer app, we usually only handle CREATION (newStatus = initial status)
        // Completion is handled by the admin app.

        const isMovedToCompleted = newStatus === 'completed' && oldStatus !== 'completed';

        if (isMovedToCompleted) {
            updates['totals.revenue'] = increment(order.total || 0);
            updates['totals.orderCount'] = increment(1);
            updates['totals.tax'] = increment(order.tax || 0);
            updates['totals.delivery'] = increment(order.deliveryFee || 0);
            updates['totals.packaging'] = increment(order.packagingCharges || 0);

            const netAmount = (order.total || 0) - ((order.tax || 0) + (order.deliveryFee || 0) + (order.packagingCharges || 0));
            updates['totals.netAmount'] = increment(netAmount);

            const paymentMethod = order.paymentMethod || 'cash';
            const deliveryMethod = order.deliveryMethod || 'pickup';
            updates[`breakdowns.payment.${paymentMethod}`] = increment(1);
            updates[`breakdowns.method.${deliveryMethod}`] = increment(1);

            order.items?.forEach((item: any) => {
                const productId = item.id;
                const categoryId = item.category;
                const itemRevenue = (item.price || 0) * (item.quantity || 1);

                if (productId) {
                    updates[`insights.items.${productId}.name`] = item.title || 'Unknown Item';
                    updates[`insights.items.${productId}.qty`] = increment(item.quantity || 1);
                    updates[`insights.items.${productId}.revenue`] = increment(itemRevenue);
                }

                if (categoryId) {
                    updates[`insights.categories.${categoryId}`] = increment(itemRevenue);
                }
            });
        }

        await setDoc(vaultRef, updates, { merge: true });
    } catch (err) {
        console.error("Critical error updating analytics vault:", err);
    }
};
