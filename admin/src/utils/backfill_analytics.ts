import { collection, getDocs, Timestamp, query, orderBy, setDoc, doc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useNotificationStore } from '../store/useNotificationStore';

/**
 * Syncs specific dates or all historical data to the analytics vault.
 * @param dateIds Optional array of date strings (YYYY-MM-DD) to sync. If omitted, syncs ALL historical data.
 */
export const syncVaultDates = async (
    dateIds?: string[],
    progressCallback?: (stats: { processed: number, total: number, date: string }) => void
) => {
    try {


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
                    metadata: { date: dateId, lastUpdated: Timestamp.now(), isVerified: true },
                    totals: { revenue: 0, orderCount: 0, discount: 0, tax: 0, cost: 0, profit: 0, netAmount: 0, delivery: 0, packaging: 0 },
                    breakdowns: {
                        status: {},
                        payment: {},
                        payment_revenue: {},
                        method: {},
                        method_revenue: {},
                        hourly: {}
                    },
                    insights: {
                        items: {},
                        categories_revenue: {},
                        categories_profit: {}
                    }
                };
            }

            const agg = dailyAggregates[dateId];
            const status = (data.status || 'pending').toLowerCase();
            const method = (data.deliveryMethod || 'pickup').toLowerCase();
            const payment = (data.paymentMethod || 'cash').toLowerCase();
            const payStatus = (data.paymentStatus || 'unpaid').toLowerCase();
            const source = (data.source || '').toLowerCase();
            const hour = date.getHours();

            // Status Breakdown (Daily)
            agg.breakdowns.status[status] = (agg.breakdowns.status[status] || 0) + 1;

            // Hourly Initialization
            if (!agg.breakdowns.hourly[hour]) {
                agg.breakdowns.hourly[hour] = {
                    orders: 0, revenue: 0, profit: 0,
                    cash: 0, online: 0, ledger: 0,
                    dineIn: 0, delivery: 0, takeaway: 0, kiosk: 0,
                    dineInRev: 0, deliveryRev: 0, takeawayRev: 0, kioskRev: 0,
                    paidRev: 0, unpaidRev: 0,
                    webOrders: 0, staffOrders: 0,
                    completedCount: 0, cancelledCount: 0, rejectedCount: 0,
                    discount: 0
                };
            }
            const hr = agg.breakdowns.hourly[hour];

            // 1. Status Tracking (Hourly)
            if (status === 'completed') hr.completedCount++;
            else if (status === 'cancelled') hr.cancelledCount++;
            else if (['rejected', 'returned'].includes(status)) hr.rejectedCount++;

            const isAccounted = !['cancelled', 'rejected', 'returned'].includes(status);

            if (isAccounted) {
                const total = data.total || 0;
                const disc = data.discount || 0;
                const tax = data.tax || 0;
                const delFee = data.deliveryFee || 0;
                const pkgCharge = data.packagingCharges || 0;

                agg.totals.orderCount++;
                agg.totals.revenue += total;
                agg.totals.discount += disc;
                agg.totals.tax += tax;
                agg.totals.delivery += delFee;
                agg.totals.packaging += pkgCharge;

                const netAmount = total - (tax + delFee + pkgCharge);
                agg.totals.netAmount += netAmount;

                // Hourly Totals
                hr.orders++;
                hr.revenue += total;
                hr.discount += disc;

                // Settlement & Liquidity
                agg.breakdowns.payment[payment] = (agg.breakdowns.payment[payment] || 0) + 1;
                agg.breakdowns.payment_revenue[payment] = (agg.breakdowns.payment_revenue[payment] || 0) + total;

                if (payStatus === 'paid' || payStatus === 'ledger') hr.paidRev += total;
                else hr.unpaidRev += total;

                if (payment === 'cash') hr.cash += total;
                else if (payment === 'ledger') hr.ledger += total;
                else hr.online += total;

                // Logistics & Segmentation (Daily & Hourly)
                agg.breakdowns.method[method] = (agg.breakdowns.method[method] || 0) + 1;
                agg.breakdowns.method_revenue[method] = (agg.breakdowns.method_revenue[method] || 0) + total;

                if (method.includes('dine')) {
                    hr.dineIn++;
                    hr.dineInRev += total;
                } else if (method.includes('delivery')) {
                    hr.delivery++;
                    hr.deliveryRev += total;
                } else if (source.includes('kiosk') || method.includes('kiosk')) {
                    hr.kiosk++;
                    hr.kioskRev += total;
                } else {
                    hr.takeaway++;
                    hr.takeawayRev += total;
                }

                // Origination
                if (source === 'web-ordering') hr.webOrders++;
                else hr.staffOrders++;

                let orderCost = 0;
                if (data.items) {
                    data.items.forEach((item: any) => {
                        const variantId = item.selectedVariant?.id || '';
                        const itemKey = variantId ? `${item.id}-${variantId}` : item.id;
                        const variantLabel = item.selectedVariant?.label ? ` (${item.selectedVariant.label})` : '';
                        const displayName = `${item.title || 'Unknown'}${variantLabel}`;
                        const categoryId = item.category || 'Uncategorized';

                        const itemRevenue = (item.price || 0) * (item.quantity || 1);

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
                            agg.insights.items[itemKey] = { name: displayName, qty: 0, revenue: 0, cost: 0, profit: 0 };
                        }
                        agg.insights.items[itemKey].qty += (item.quantity || 1);
                        agg.insights.items[itemKey].revenue += itemRevenue;
                        agg.insights.items[itemKey].cost += itemCost;
                        agg.insights.items[itemKey].profit += itemProfit;

                        agg.insights.categories_revenue[categoryId] = (agg.insights.categories_revenue[categoryId] || 0) + itemRevenue;
                        agg.insights.categories_profit[categoryId] = (agg.insights.categories_profit[categoryId] || 0) + itemProfit;
                    });
                }

                const profitValue = netAmount - orderCost;
                agg.totals.cost += orderCost;
                agg.totals.profit += profitValue;
                hr.profit += profitValue;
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


        return true;
    } catch (err: any) {
        useNotificationStore.getState().addNotification({
            title: 'Vault Sync Failed',
            message: `Analytical backfill failed: ${err.message}`,
            type: 'error',
            persistent: true
        });
        throw err;
    }
};

/**
 * Deprecated: Kept for compatibility. Use syncVaultDates instead.
 */
export const backfillAnalyticsVault = async (progressCallback?: any) => {
    return syncVaultDates(undefined, progressCallback);
};
