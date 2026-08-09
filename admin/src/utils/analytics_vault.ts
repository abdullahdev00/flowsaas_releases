import { db } from '../firebase';
import { collection, query, where, getDocs, Timestamp, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { useNotificationStore } from '../store/useNotificationStore';

/**
 * Utility to update the daily analytics snapshot.
 * Incremental updates are disabled to save on Firestore writes.
 */
export const updateAnalyticsVault = async (_order: any, _oldOrderOrStatus: any | string | null, _newStatus: string, _forcedDate?: string) => {
    // DISBLED: Incremental updates are costly. 
    // Analytics are now recalculated in batch during counter reset.
    return;
};

/**
 * Batch recalculates analytics for a specific time range by scanning all orders.
 * This is the new "Source of Truth" for analytics.
 */
export const recalculateAnalyticsForRange = async (startTime: Date, endTime: Date, vaultKey: string, saveToVault: boolean = true, branchId?: string) => {
    try {
        const effectiveVaultKey = branchId && branchId !== 'all' ? `${vaultKey}_${branchId}` : vaultKey;
        // The business date is usually the first part of the vault key (before _Session_ if present)
        const businessDate = vaultKey.split('_')[0];



        const { isLocalFirst, localServerUrl, isServerOnline, isMongoLocalEnabled, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore.getState();
        let orders: any[] = [];

        if (isSqliteLocalEnabled) {
            try {
                const { sqliteService } = await import('../services/sqliteService');
                await sqliteService.initialize();
                const rows = await sqliteService.query('SELECT data FROM orders');
                const localOrders = rows.map((r: any) => JSON.parse(r.data));

                orders = localOrders.filter((o: any) => {
                    if (branchId && branchId !== 'all') {
                        if (o.branchId !== branchId) return false;
                    }
                    if (businessDate) {
                        if (o.businessDate === businessDate) return true;
                    }
                    // Optional Fallback: collect legacy orders (without a businessDate) that fall in the timestamp range.
                    if (!o.businessDate && o.createdAt) {
                        const t = new Date(o.createdAt).getTime();
                        return t >= startTime.getTime() && t <= endTime.getTime();
                    }
                    return false;
                });

                // Normalize SQLite orders to Firestore POJO format so aggregation functions don't crash
                const normalizeDate = (val: any) => {
                    if (!val) return val;
                    if (typeof val === 'object' && typeof val.toDate === 'function') return val;
                    const d = new Date(val);
                    if (isNaN(d.getTime())) return val;
                    return {
                        seconds: Math.floor(d.getTime() / 1000),
                        nanoseconds: 0,
                        toDate: () => d
                    };
                };

                orders = orders.map(o => ({
                    ...o,
                    createdAt: normalizeDate(o.createdAt),
                    updatedAt: normalizeDate(o.updatedAt),
                    sessionStartDate: normalizeDate(o.sessionStartDate),
                    _source: 'sqlite_local'
                }));
            } catch (err) {
                console.error('Failed to fetch orders from local SQLite:', err);
                throw err;
            }
        } else if (isMongoLocalEnabled) {
            try {
                const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                if (isTauri) {
                    const { mongoService } = await import('../services/mongoService');
                    let filter: any = {};
                    if (branchId && branchId !== 'all') filter.branchId = branchId;
                    if (businessDate) filter.businessDate = businessDate;
                    const mOrders = await mongoService.find('orders', filter, 2000);
                    orders = mOrders.map((o: any) => ({ ...o, _source: 'local' }));
                } else {
                    let url = `${localServerUrl}/api/orders?limit=2000`;
                    if (branchId && branchId !== 'all') {
                        url += `&branchId=${branchId}`;
                    }
                    if (businessDate) {
                        url += `&businessDate=${businessDate}`;
                    }
                    const res = await fetch(url);
                    if (res.ok) {
                        const result = await res.json();
                        const localOrders = result.data || [];
                        orders = localOrders.map((o: any) => ({ ...o, _source: 'local' }));
                    } else {
                        console.warn(`[Analytics Vault] Local Mongo server returned status ${res.status}.`);
                        orders = [];
                    }
                }
            } catch (err) {
                console.warn('Failed to fetch orders from local Mongo for analytics:', err);
                orders = [];
            }
        } else {
            // Try to fetch by businessDate first
            let constraints: any[] = [
                where('businessDate', '==', businessDate)
            ];

            if (branchId && branchId !== 'all') {
                constraints.push(where('branchId', '==', branchId));
            }

            let q = query(collection(db, 'orders'), ...constraints);
            let snapshot = await getDocs(q);

            // Optional Fallback: ONLY collect legacy orders (without a businessDate) that fall in the timestamp range.
            // This ensures retro-compatibility without mixing dates.
            if (snapshot.empty) {
                const fallbackConstraints = [
                    where('createdAt', '>=', Timestamp.fromDate(startTime)),
                    where('createdAt', '<=', Timestamp.fromDate(endTime))
                ];
                if (branchId && branchId !== 'all') {
                    fallbackConstraints.push(where('branchId', '==', branchId));
                }
                const fallbackQ = query(collection(db, 'orders'), ...fallbackConstraints);
                const fallbackSnap = await getDocs(fallbackQ);

                // ONLY include orders that DO NOT have a businessDate set to avoid double counting or mixing
                const legacyOrders = fallbackSnap.docs.filter(d => {
                    const data = d.data();
                    return !(data as any).businessDate;
                });

                if (legacyOrders.length > 0) {
                    snapshot = { docs: legacyOrders } as any;
                }
            }
            const cloudOrders = snapshot.docs.map(d => ({ id: d.id, ...(d.data() as any) } as any));

            orders = [...cloudOrders.map(o => ({ ...o, _source: 'cloud' }))];

            if (isLocalFirst && isServerOnline) {
                try {
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout

                    const localUrl = `${localServerUrl}/api/orders?branchId=${branchId || 'all'}&businessDate=${businessDate || ''}&limit=1000`;
                    const localRes = await fetch(localUrl, { signal: controller.signal });
                    clearTimeout(timeoutId);

                    if (localRes.ok) {
                        const localResult = await localRes.json();
                        const localOrders = localResult.data || [];

                        // Normalize local dates to look like cloud dates (POJO format) for store consistency
                        const normalize = (val: any) => {
                            if (!val || typeof val !== 'string') return val;
                            const d = new Date(val);
                            if (isNaN(d.getTime())) return val;
                            return {
                                seconds: Math.floor(d.getTime() / 1000),
                                nanoseconds: 0,
                                toDate: () => d
                            };
                        };

                        const map = new Map();
                        // 1. Add Cloud (Base)
                        cloudOrders.forEach(o => map.set(o.id, { ...o, _source: 'cloud' }));
                        
                        // 2. Overlay Local (Primary if exists)
                        localOrders.forEach((lo: any) => {
                             const normalizedLocal = {
                                ...lo,
                                createdAt: normalize(lo.createdAt),
                                updatedAt: normalize(lo.updatedAt),
                                sessionStartDate: normalize(lo.sessionStartDate),
                                _source: 'local'
                            };
                            
                            // If it already exists in cloud, we mark it as 'both' for the breakdown
                            if (map.has(lo.id)) {
                                map.set(lo.id, { ...normalizedLocal, _source: 'both' });
                            } else {
                                map.set(lo.id, normalizedLocal);
                            }
                        });

                        orders = Array.from(map.values());
                    }
                } catch (err) {
                    useNotificationStore.getState().addNotification({
                        type: 'warning',
                        title: 'Analytics Sync Delay',
                        message: 'Failed to fetch some local orders. Reporting may be incomplete.'
                    });
                }
            }
        }

        // 2. Initialize Aggregate State
        const data: any = {
            branchId: branchId || 'all',
            metadata: {
                date: vaultKey, // Keep base date for range queries
                syncRange: {
                    start: Timestamp.fromDate(startTime),
                    end: Timestamp.fromDate(endTime)
                },
                lastUpdated: serverTimestamp(),
                isVerified: true,
                orderCount: orders.length
            },
            totals: {
                revenue: 0,
                netAmount: 0,
                tax: 0,
                delivery: 0,
                packaging: 0,
                cost: 0,
                profit: 0,
                orderCount: 0
            },
            breakdowns: {
                status: {},
                payment: {},
                payment_revenue: {},
                method: {},
                method_revenue: {},
                source: { cloud: 0, local: 0, both: 0 }, // Breakdown of data sources
                partner_counts: {},
                partner_revenue: {},
                partner_profits: {},
                hourly: {} 
            },
            insights: {
                items: {},
                categories_revenue: {},
                categories_profit: {}
            }
        };

        const checkAccounted = (status: string | null) => {
            if (!status) return false;
            const s = status.toLowerCase();
            // Count any order that hasn't been cancelled or rejected
            return !['cancelled', 'rejected', 'returned'].includes(s);
        };

        // 3. Aggregate Logic
        orders.forEach(o => {
            const status = (o.status || 'pending').toLowerCase();
            const payStatus = (o.paymentStatus || 'unpaid').toLowerCase();
            const payMethod = (o.paymentMethod || 'cash').toLowerCase();
            const delMethod = (o.deliveryMethod || 'pickup').toLowerCase();
            const source = (o.source || '').toLowerCase();
            const partner = o.deliveryPartnerName || 'Direct';
            const createdAt = o.createdAt instanceof Timestamp ? o.createdAt.toDate() : new Date((o.createdAt?.seconds || 0) * 1000);
            const hour = createdAt.getHours();

            // Financial Eligibility: Paid OR Ledger (Credit) OR Split (Partial)
            const isSplit = payMethod === 'split';
            const isFinanciallyAccounted = ['paid', 'partial_ledger', 'ledger'].includes(payStatus) || payMethod === 'ledger' || isSplit;

            // Daily Status Tracking (Attempted)
            data.breakdowns.status[status] = (data.breakdowns.status[status] || 0) + 1;

            // Initialize Hourly if not exists
            if (!data.breakdowns.hourly[hour]) {
                data.breakdowns.hourly[hour] = {
                    orders: 0, revenue: 0, profit: 0,
                    cash: 0, online: 0, ledger: 0,
                    dineIn: 0, delivery: 0, takeaway: 0, kiosk: 0,
                    dineInRev: 0, deliveryRev: 0, takeawayRev: 0, kioskRev: 0,
                    paidRev: 0, unpaidRev: 0,
                    webOrders: 0, staffOrders: 0,
                    completedCount: 0, cancelledCount: 0, rejectedCount: 0,
                    discount: 0,
                    pRev_Direct: 0, pRev_Foodpanda: 0, pRev_Others: 0
                };
            }
            const hr = data.breakdowns.hourly[hour];

            // 1. Status Tracking (Hourly & Daily)
            if (status === 'completed') hr.completedCount++;
            else if (status === 'cancelled') hr.cancelledCount++;
            else if (['rejected', 'returned'].includes(status)) hr.rejectedCount++;

            // Increment Total Attempted Orders (Gross Count) Daily & Hourly
            data.totals.orderCount += 1;
            hr.orders += 1;

            // Origination (Hourly & Daily) - Count for ALL attempted orders
            if (source === 'web-ordering') hr.webOrders++;
            else hr.staffOrders++;

            // Data Source Tracking
            const oSource = o._source || 'cloud';
            data.breakdowns.source[oSource] = (data.breakdowns.source[oSource] || 0) + 1;

            // Partner Tracking (Attempted)
            data.breakdowns.partner_counts[partner] = (data.breakdowns.partner_counts[partner] || 0) + 1;

            // Logistics Tracking (Hourly & Daily) - Count for ALL attempted orders
            data.breakdowns.method[delMethod] = (data.breakdowns.method[delMethod] || 0) + 1;
            if (delMethod.includes('dine')) {
                hr.dineIn++;
            } else if (delMethod.includes('delivery')) {
                hr.delivery++;
            } else if (source.includes('kiosk') || delMethod.includes('kiosk')) {
                hr.kiosk++;
            } else {
                hr.takeaway++;
            }

            const total = o.total || 0;
            const disc = o.discount || 0;
            const tax = o.tax || 0;
            const delFee = o.deliveryFee || 0;
            const pkg = o.packagingCharges || 0;
            const netAmount = total - (tax + delFee + pkg);

            // FINANCIALS: count if status is accounted AND (Paid OR Ledger)
            if (checkAccounted(status) && isFinanciallyAccounted) {
                data.totals.revenue += total;
                data.totals.tax += tax;
                data.totals.delivery += delFee;
                data.totals.packaging += pkg;
                data.totals.netAmount += netAmount;

                // Hourly Financial Totals
                hr.revenue += total;
                hr.discount += disc;

                // Settlement Metrics (Hourly & Daily)
                data.breakdowns.payment[payMethod] = (data.breakdowns.payment[payMethod] || 0) + 1;

                if (payMethod === 'split' && o.paymentSplits) {
                    data.breakdowns.payment_revenue['cash'] = (data.breakdowns.payment_revenue['cash'] || 0) + (o.paymentSplits.cash || 0);
                    data.breakdowns.payment_revenue['card'] = (data.breakdowns.payment_revenue['card'] || 0) + (o.paymentSplits.card || 0);
                    data.breakdowns.payment_revenue['ledger'] = (data.breakdowns.payment_revenue['ledger'] || 0) + (o.paymentSplits.ledger || 0);
                } else {
                    data.breakdowns.payment_revenue[payMethod] = (data.breakdowns.payment_revenue[payMethod] || 0) + total;
                }

                // Liquidity (Hourly)
                if (payMethod === 'split' && o.paymentSplits) {
                    hr.cash += (o.paymentSplits.cash || 0);
                    hr.online += (o.paymentSplits.card || 0);
                    hr.ledger += (o.paymentSplits.ledger || 0);
                } else {
                    if (payMethod === 'cash') hr.cash += total;
                    else if (payMethod === 'ledger') hr.ledger += total;
                    else hr.online += total;
                }

                // Logistics & Segmentation (Daily) - Financial only
                data.breakdowns.method_revenue[delMethod] = (data.breakdowns.method_revenue[delMethod] || 0) + total;

                if (delMethod.includes('dine')) {
                    hr.dineInRev += total;
                } else if (delMethod.includes('delivery')) {
                    hr.deliveryRev += total;
                } else if (source.includes('kiosk') || delMethod.includes('kiosk')) {
                    hr.kioskRev += total;
                } else {
                    hr.takeawayRev += total;
                }

                // Partner Revenue (Daily & Hourly) - Financial only
                data.breakdowns.partner_revenue[partner] = (data.breakdowns.partner_revenue[partner] || 0) + total;
                if (partner === 'Direct') hr.pRev_Direct += total;
                else if (partner.toLowerCase().includes('foodpanda')) hr.pRev_Foodpanda += total;
                else hr.pRev_Others += total;

                // Calculate Costs and Profits ONLY for Financial Accounted Orders
                let totalOrderCost = 0;
                o.items?.forEach((item: any) => {
                    const variantId = item.selectedVariant?.id || '';
                    const itemKey = variantId ? `${item.id}-${variantId}` : item.id;
                    const catId = item.category;
                    const qty = item.quantity || 1;
                    const rev = (item.price || 0) * qty;
                    const cp = item.costPrice || item.selectedVariant?.costPrice || 0;
                    const cost = cp * qty;
                    const profit = rev - cost;
                    totalOrderCost += cost;

                    if (itemKey) {
                        if (!data.insights.items[itemKey]) {
                            data.insights.items[itemKey] = { name: item.title || 'Unknown', qty: 0, revenue: 0, cost: 0, profit: 0 };
                        }
                        data.insights.items[itemKey].qty += qty;
                        data.insights.items[itemKey].revenue += rev;
                        data.insights.items[itemKey].cost += cost;
                        data.insights.items[itemKey].profit += profit;
                    }

                    if (catId) {
                        data.insights.categories_revenue[catId] = (data.insights.categories_revenue[catId] || 0) + rev;
                        data.insights.categories_profit[catId] = (data.insights.categories_profit[catId] || 0) + profit;
                    }
                });

                const orderProfit = (netAmount - totalOrderCost);
                data.totals.cost += totalOrderCost;
                data.totals.profit += orderProfit;

                // Partner Profit (Daily) - Financial only
                data.breakdowns.partner_profits[partner] = (data.breakdowns.partner_profits[partner] || 0) + orderProfit;

                // Add to hourly profit
                hr.profit += orderProfit;
            }

            // Track Paid/Unpaid Revenue breakdown separately (Hourly)
            if (!['cancelled', 'rejected', 'returned'].includes(status)) {
                if (payStatus === 'paid') {
                    hr.paidRev += total;
                } else if (payStatus === 'partial_ledger' && o.paymentMethod === 'split' && o.paymentSplits) {
                    // Split the accounted revenue between paid and unpaid
                    const paidPart = (o.paymentSplits.cash || 0) + (o.paymentSplits.card || 0);
                    const unpaidPart = (o.paymentSplits.ledger || 0);
                    hr.paidRev += paidPart;
                    hr.unpaidRev += unpaidPart;
                } else if (payMethod === 'ledger') {
                    hr.unpaidRev += total;
                } else {
                    hr.unpaidRev += total;
                }
            }
        });

        // 4. Save to Vault (Overwrite)
        if (saveToVault) {
            if (isSqliteLocalEnabled) {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const now = new Date().toISOString();
                    let syncStatus = isSqliteCloudSyncEnabled ? 'pending' : 'synced';

                    if (isSqliteCloudSyncEnabled && navigator.onLine) {
                        try {
                            const vaultRef = doc(db, 'analytics_vault', effectiveVaultKey);
                            await setDoc(vaultRef, data);
                            syncStatus = 'synced';
                        } catch (firebaseErr) {
                            console.error('Failed to save analytics vault to Firebase, saving locally as pending:', firebaseErr);
                            // syncStatus remains 'pending'
                        }
                    }

                    await sqliteService.run(
                        'INSERT INTO analyticsvaults (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                        [effectiveVaultKey, JSON.stringify(data), now, syncStatus]
                    );
                } catch (err) {
                    console.error('Failed to save report to local SQLite:', err);
                    throw err;
                }
            } else if (isMongoLocalEnabled) {
                try {
                    const { localServerUrl } = useLocalServerStore.getState();
                    const res = await fetch(`${localServerUrl}/api/analytics_vault/${effectiveVaultKey}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ ...data, id: effectiveVaultKey, branchId: data.branchId || 'all' })
                    });
                    if (!res.ok) {
                        console.warn(`[Analytics Vault] Local Mongo save status ${res.status}.`);
                    }
                } catch (err) {
                    console.error('Failed to save report to local MongoDB:', err);
                }
            } else {
                const vaultRef = doc(db, 'analytics_vault', effectiveVaultKey);
                await setDoc(vaultRef, data);
            }
        }
        return data;
    } catch (err: any) {
        useNotificationStore.getState().addNotification({
            type: 'warning',
            title: 'Analytics Warning',
            message: 'Analytics recalculation warning: ' + (err.message || 'Unknown error'),
            persistent: false
        });
        return null;
    }
};
