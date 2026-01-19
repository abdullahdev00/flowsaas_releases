import { collection, getDocs, Timestamp, query, orderBy, setDoc, doc, where } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Syncs specific dates or all historical data to the analytics vault.
 * @param dateIds Optional array of date strings (YYYY-MM-DD) to sync. If omitted, syncs ALL historical data.
 */
export const syncVaultDates = async (
    dateIds?: string[],
    progressCallback?: (stats: { processed: number, total: number, date: string }) => void
) => {
    try {
        console.log("Starting vault sync...");

        // 1. Determine which orders to fetch
        const ordersRef = collection(db, 'orders');
        let q;

        if (dateIds && dateIds.length > 0) {
            // Fetch orders only for specific dates
            // Note: dateIds might be large, so we might need to chunk or just fetch within range
            // For simplicity and safety, if dates are provided, we fetch orders with createdAt within those days
            const startStr = dateIds.sort()[0];
            const endStr = dateIds.sort()[dateIds.length - 1];

            const startDate = new Date(startStr);
            startDate.setHours(0, 0, 0, 0);
            const endDate = new Date(endStr);
            endDate.setHours(23, 59, 59, 999);

            q = query(
                ordersRef,
                where('createdAt', '>=', Timestamp.fromDate(startDate)),
                where('createdAt', '<=', Timestamp.fromDate(endDate)),
                orderBy('createdAt', 'asc')
            );
        } else {
            // Full Backfill
            q = query(ordersRef, orderBy('createdAt', 'asc'));
        }

        const querySnapshot = await getDocs(q);
        const allOrders = querySnapshot.docs;

        // 1.5 Fetch current products/deals for cost fallback
        const [prodSnap, dealSnap] = await Promise.all([
            getDocs(collection(db, 'products')),
            getDocs(collection(db, 'deals'))
        ]);
        const productsMap = prodSnap.docs.reduce((acc: any, d) => {
            acc[d.id] = d.data();
            return acc;
        }, {});
        const dealsMap = dealSnap.docs.reduce((acc: any, d) => {
            acc[d.id] = d.data();
            return acc;
        }, {});

        // 2. Group and aggregate orders by date
        const dailyAggregates: Record<string, any> = {};

        allOrders.forEach(docSnap => {
            const data = docSnap.data();
            const createdAt = data.createdAt;
            if (!createdAt) return;

            const date = createdAt instanceof Timestamp ? createdAt.toDate() : new Date(createdAt);
            const dateId = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

            // If we are syncing specific dates, skip others in the range
            if (dateIds && !dateIds.includes(dateId)) return;

            if (!dailyAggregates[dateId]) {
                dailyAggregates[dateId] = {
                    metadata: { date: dateId, lastUpdated: Timestamp.now(), isVerified: false },
                    totals: { revenue: 0, orderCount: 0, discount: 0, tax: 0, cost: 0, profit: 0, netAmount: 0 },
                    breakdowns: {
                        status: {},
                        payment: {},
                        method: {}
                    },
                    insights: {
                        items: {},
                        categories_revenue: {},
                        categories_profit: {}
                    }
                };
            }

            const agg = dailyAggregates[dateId];
            const status = data.status || 'pending';
            const method = data.deliveryMethod || 'dine_in';
            const payment = data.paymentMethod || 'cash';

            agg.breakdowns.status[status] = (agg.breakdowns.status[status] || 0) + 1;

            if (status === 'completed') {
                agg.totals.orderCount++;
                agg.totals.revenue += (data.total || 0);
                agg.totals.discount += (data.discount || 0);
                agg.totals.tax += (data.tax || 0);

                const netAmount = (data.total || 0) - ((data.tax || 0) + (data.deliveryFee || 0) + (data.packagingCharges || 0));
                agg.totals.netAmount += netAmount;

                agg.breakdowns.method[method] = (agg.breakdowns.method[method] || 0) + 1;
                agg.breakdowns.payment[payment] = (agg.breakdowns.payment[payment] || 0) + 1;

                if (data.items) {
                    let orderCost = 0;
                    data.items.forEach((item: any) => {
                        const variantId = item.selectedVariant?.id || '';
                        const itemKey = variantId ? `${item.id}-${variantId}` : item.id;
                        const variantLabel = item.selectedVariant?.label ? ` (${item.selectedVariant.label})` : '';
                        const displayName = `${item.title || 'Unknown'}${variantLabel}`;
                        const categoryId = item.category || 'Uncategorized';

                        const itemRevenue = (item.price || 0) * (item.quantity || 1);

                        // Cost Fallback
                        let cp = item.costPrice || item.selectedVariant?.costPrice;
                        if (cp === undefined) {
                            const master = productsMap[item.id] || dealsMap[item.id];
                            if (master) {
                                if (variantId && master.variants) {
                                    const v = master.variants.find((v: any) => v.id === variantId);
                                    cp = v?.costPrice || 0;
                                } else {
                                    cp = master.costPrice || 0;
                                }
                            }
                        }

                        const itemCost = (cp || 0) * (item.quantity || 1);
                        const itemProfit = itemRevenue - itemCost;
                        orderCost += itemCost;

                        if (!agg.insights.items[itemKey]) {
                            agg.insights.items[itemKey] = {
                                name: displayName,
                                qty: 0,
                                revenue: 0,
                                cost: 0,
                                profit: 0
                            };
                        }
                        agg.insights.items[itemKey].qty += (item.quantity || 1);
                        agg.insights.items[itemKey].revenue += itemRevenue;
                        agg.insights.items[itemKey].cost += itemCost;
                        agg.insights.items[itemKey].profit += itemProfit;

                        agg.insights.categories_revenue[categoryId] = (agg.insights.categories_revenue[categoryId] || 0) + itemRevenue;
                        agg.insights.categories_profit[categoryId] = (agg.insights.categories_profit[categoryId] || 0) + itemProfit;
                    });

                    agg.totals.cost += orderCost;
                    agg.totals.profit += (netAmount - orderCost);
                }
            }
        });

        const targetDates = Object.keys(dailyAggregates).sort();
        const totalDates = targetDates.length;

        // 3. Save to Firestore
        for (let i = 0; i < totalDates; i++) {
            const dateId = targetDates[i];
            const agg = dailyAggregates[dateId];

            if (progressCallback) {
                progressCallback({ processed: i + 1, total: totalDates, date: dateId });
            }

            const vaultRef = doc(db, 'analytics_vault', dateId);
            await setDoc(vaultRef, agg);
        }

        console.log("Sync completed.");
        return true;
    } catch (err) {
        console.error("Sync failed:", err);
        throw err;
    }
};

/**
 * Deprecated: Kept for compatibility. Use syncVaultDates instead.
 */
export const backfillAnalyticsVault = async (progressCallback?: any) => {
    return syncVaultDates(undefined, progressCallback);
};
