import { useState, useEffect, useMemo } from 'react';
import { collection, query, onSnapshot, orderBy, where, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useOrderStore } from '../store/useOrderStore';
import { useMenuStore } from '../store/useMenuStore';
import { useAuth } from '../context/AuthContext';
import {
    Calendar, ChevronDown, Wallet, Database, ShoppingCart,
    LineChart as LucideLineChart, Activity, TrendingUp,
    TrendingDown, PieChart, Package, ArrowRight, ChevronUp, Package2, BarChart3,
    BookOpen, CreditCard, DollarSign, Tag, Ticket
} from 'lucide-react';
import RevenueLineChart from '../components/analytics/RevenueLineChart';


export default function Analytics() {
    const [orders, setOrders] = useState<any[]>([]);
    const [snapshots, setSnapshots] = useState<any[]>([]); // New: Daily snapshots from vault
    const [loading, setLoading] = useState(true);
    const [selectedTimeRange, setSelectedTimeRange] = useState(() => {
        const h = localStorage.getItem('global_pulse_hours') || '12';
        if (h === '0') return 'Current';
        return `Last ${h} Hours`;
    });
    const [showFullPortfolio, setShowFullPortfolio] = useState(false);
    const [chartView, setChartView] = useState<'performance' | 'liquidity' | 'logistics'>('performance');

    // --- STORE INTEGRATION ---
    const { user, role, permissions, categoryAccess, deliveryMethodAccess } = useAuth();
    const { orders: storeOrders, sync: syncOrders, unsync: unsyncOrders, pulseHours, setPulseHours, currentResetTimestamp } = useOrderStore();
    const { products, deals, categories, sync: syncMenu, unsync: unsyncMenu } = useMenuStore();

    // 🚀 Sync Menu Store
    useEffect(() => {
        syncMenu('analytics-page');
        return () => unsyncMenu('analytics-page');
    }, [syncMenu, unsyncMenu]);

    const isWithinPulseRange = useMemo(() => {
        return ['Current', 'Last 12 Hours', 'Last 16 Hours', 'Last 24 Hours'].includes(selectedTimeRange);
    }, [selectedTimeRange]);

    const effectiveOrders = isWithinPulseRange ? storeOrders : orders;

    // 🚀 Bidirectional Sync: Keep UI in sync with Global Pulse
    useEffect(() => {
        if (isWithinPulseRange) {
            const h = selectedTimeRange === 'Current' ? 0 : parseInt(selectedTimeRange.replace('Last ', '').replace(' Hours', ''));
            if (pulseHours !== h) {
                setPulseHours(h);
            }
        }
    }, [selectedTimeRange, isWithinPulseRange]);

    useEffect(() => {
        const h = parseInt(String(pulseHours));
        const expectedRange = h === 0 ? 'Current' : `Last ${h} Hours`;
        if (isWithinPulseRange && selectedTimeRange !== expectedRange) {
            setSelectedTimeRange(expectedRange);
        }
    }, [pulseHours]);

    const syncConfig = useMemo(() => ({
        user,
        role,
        permissions: permissions || [],
        categoryAccess: categoryAccess || [],
        deliveryMethodAccess: deliveryMethodAccess || []
    }), [user?.uid, role, permissions, categoryAccess, deliveryMethodAccess]);

    useEffect(() => {
        if (isWithinPulseRange && user && role) {
            syncOrders('analytics-page', syncConfig);
            return () => unsyncOrders('analytics-page');
        }
    }, [isWithinPulseRange, syncConfig, syncOrders, unsyncOrders, pulseHours]);

    useEffect(() => {
        setLoading(true);
        const now = new Date();
        const startOfToday = new Date(now);
        startOfToday.setHours(0, 0, 0, 0);

        // Fetch Raw Orders ONLY if NOT using store pulse range
        let unsubscribeOrders = () => { };
        if (!isWithinPulseRange) {
            const fetchStartTime = startOfToday; // Default for 'Today' or local ranges

            const qToday = query(
                collection(db, 'orders'),
                where('createdAt', '>=', Timestamp.fromDate(fetchStartTime)),
                orderBy('createdAt', 'desc')
            );

            unsubscribeOrders = onSnapshot(qToday, (snapshot) => {
                setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
                if (selectedTimeRange === 'Today') {
                    setLoading(false);
                }
            });
        }

        // Fetch Snapshots for Historical Data
        let startDate = new Date();
        if (selectedTimeRange === 'Yesterday') {
            startDate.setDate(startDate.getDate() - 1);
            startDate.setHours(0, 0, 0, 0);
        } else if (selectedTimeRange === 'Last 7 Days') {
            startDate.setDate(startDate.getDate() - 7);
        } else if (selectedTimeRange === 'Last 30 Days') {
            startDate.setDate(startDate.getDate() - 30);
        } else if (selectedTimeRange === 'This Year') {
            startDate = new Date(now.getFullYear(), 0, 1);
        } else if (selectedTimeRange === 'All Time') {
            startDate = new Date(2020, 0, 1); // Older date
        }

        // Format dates for snapshot IDs (YYYY-MM-DD)
        const dateToId = (d: Date) => {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };

        const todayId = dateToId(now);
        const qSnapshots = query(
            collection(db, 'analytics_vault'),
            where('metadata.date', '>=', dateToId(startDate)),
            where('metadata.date', '<', todayId),
            orderBy('metadata.date', 'desc')
        );

        const unsubscribeSnapshots = onSnapshot(qSnapshots, (snapshot) => {
            setSnapshots(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            setLoading(false);
        });

        return () => {
            unsubscribeOrders();
            unsubscribeSnapshots();
        };
    }, [selectedTimeRange, isWithinPulseRange]);


    const paymentStats = useMemo(() => {
        const distribution: Record<string, number> = { cash: 0, card: 0, ledger: 0 };

        // 1. Process Raw Orders (Today)
        effectiveOrders.forEach(order => {
            const isAccounted = order.status === 'completed' || (order.paymentStatus === 'paid' && !['cancelled', 'rejected', 'returned'].includes((order.status || '').toLowerCase()));
            if (!isAccounted) return;
            const method = order.paymentMethod || 'cash';
            if (distribution[method] !== undefined) {
                distribution[method] += (order.total || 0);
            } else {
                distribution.cash += (order.total || 0);
            }
        });

        // 2. Process Snapshots (Historical)
        snapshots.forEach(snapshot => {
            const snapPayments = snapshot.insights?.payments || {};
            distribution.cash += (Number(snapPayments.cash) || 0);
            distribution.card += (Number(snapPayments.card) || 0);
            distribution.ledger += (Number(snapPayments.ledger) || 0);
        });

        const total = Object.values(distribution).reduce((sum, v) => sum + v, 0);

        return [
            { id: 'cash', label: 'Cash Payment', amount: distribution.cash, percent: total > 0 ? (distribution.cash / total) * 100 : 0, icon: <DollarSign size={14} />, color: 'bg-green-500' },
            { id: 'card', label: 'Online Payment', amount: distribution.card, percent: total > 0 ? (distribution.card / total) * 100 : 0, icon: <CreditCard size={14} />, color: 'bg-orange-500' },
            { id: 'ledger', label: 'Khata Payment', amount: distribution.ledger, percent: total > 0 ? (distribution.ledger / total) * 100 : 0, icon: <BookOpen size={14} />, color: 'bg-blue-500' },
        ];
    }, [effectiveOrders, snapshots]);

    const stats = useMemo(() => {
        // Raw data from today
        const completedOrders = effectiveOrders.filter(o => o.status === 'completed' || (o.paymentStatus === 'paid' && !['cancelled', 'rejected', 'returned'].includes((o.status || '').toLowerCase())));
        const todayRevenue = completedOrders.reduce((sum, o) => sum + (o.total || 0), 0);
        const todayOrders = effectiveOrders.length;
        const todayDiscount = completedOrders.reduce((sum, o) => sum + (o.discount || 0), 0);

        // Calculate today's profit
        const todayProfit = completedOrders.reduce((sum, o) => {
            const orderCost = o.items?.reduce((iSum: number, item: any) => {
                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                return iSum + (cp * (item.quantity || 1));
            }, 0) || 0;
            const netAmount = (o.total || 0) - ((o.tax || 0) + (o.deliveryFee || 0) + (o.packagingCharges || 0));
            return sum + (netAmount - orderCost);
        }, 0);

        // Snapshot data from before today
        const histRevenue = snapshots.reduce((sum, s) => sum + (Number(s.totals?.revenue) || 0), 0);
        const histProfit = snapshots.reduce((sum, s) => sum + (Number(s.totals?.profit) || 0), 0);
        const histOrders = snapshots.reduce((sum, s) => sum + (Number(s.totals?.orderCount) || 0), 0);
        const histCompletedCount = snapshots.reduce((sum, s) => sum + (Number(s.breakdowns?.status?.completed) || 0), 0);
        const histDiscount = snapshots.reduce((sum, s) => sum + (Number(s.totals?.discount) || 0), 0);

        const totalRevenue = todayRevenue + histRevenue;
        const totalProfit = todayProfit + histProfit;
        const totalOrdersCount = todayOrders + histOrders;
        const totalCompletedCount = completedOrders.length + histCompletedCount;
        const totalDiscountCount = todayDiscount + histDiscount;

        const avgOrderValue = totalCompletedCount > 0 ? (totalRevenue / totalCompletedCount) : 0;

        return {
            revenue: totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            profit: totalProfit.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            orders: totalOrdersCount.toLocaleString(),
            avgValue: avgOrderValue.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            discounts: totalDiscountCount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            paymentBreakdown: paymentStats
        };
    }, [effectiveOrders, snapshots, paymentStats]);

    const itemsSummary = useMemo(() => {
        const counts: Record<string, any> = {};

        // 1. Process Raw Orders (Today)
        effectiveOrders.forEach(order => {
            const isAccounted = order.status === 'completed' || (order.paymentStatus === 'paid' && !['cancelled', 'rejected', 'returned'].includes((order.status || '').toLowerCase()));
            if (!isAccounted) return;
            order.items?.forEach((item: any) => {
                const variantId = item.selectedVariant?.id || '';
                const key = variantId ? `${item.id}-${variantId}` : item.id;

                if (!counts[key]) {
                    const p = products.find(prod => prod.id === item.id);
                    const d = deals.find(deal => deal.id === item.id);
                    const master = p || d;

                    const displayName = item.title || master?.title || 'Unknown';
                    counts[key] = {
                        name: (displayName && !displayName.toLowerCase().includes('undefined')) ? displayName : (master?.title || 'Unknown'),
                        variantLabel: item.selectedVariant?.label || '',
                        category: item.category || master?.category || 'General',
                        price: item.price || master?.price || 0,
                        sold: 0,
                        revenue: 0,
                        cost: 0,
                        profit: 0,
                        img: item.imageUrl || master?.imageUrl || ''
                    };
                }

                const itemRevenue = (item.price || 0) * (item.quantity || 1);
                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                const itemCost = cp * (item.quantity || 1);

                counts[key].sold += (item.quantity || 1);
                counts[key].revenue += itemRevenue;
                counts[key].cost += itemCost;
                counts[key].profit += (itemRevenue - itemCost);
            });
        });

        // 2. Process Snapshots (Historical)
        snapshots.forEach(snapshot => {
            const items = snapshot.insights?.items || {};
            Object.entries(items).forEach(([itemId, data]: [string, any]) => {
                const cleanId = itemId.includes('-base') ? itemId.replace('-base', '') : itemId;

                if (!counts[cleanId]) {
                    const p = products.find(prod => prod.id === cleanId.split('-')[0]);
                    const d = deals.find(deal => deal.id === cleanId.split('-')[0]);
                    const master = p || d;

                    counts[cleanId] = {
                        name: (data.name && !data.name.toLowerCase().includes('undefined')) ? data.name : (master?.title || 'Unknown'),
                        variantLabel: '', // Name already contains variant label if stored in vault
                        category: master?.category || 'General',
                        price: master?.price || 0,
                        sold: 0,
                        revenue: 0,
                        cost: 0,
                        profit: 0,
                        img: master?.imageUrl || ''
                    };
                }
                counts[cleanId].sold += (data.qty || 0);
                counts[cleanId].revenue += (data.revenue || 0);
                counts[cleanId].cost += (data.cost || 0);
                counts[cleanId].profit += (data.profit || 0);
            });
        });

        return Object.values(counts).sort((a: any, b: any) => b.sold - a.sold);
    }, [effectiveOrders, snapshots, products, deals]);

    const categoryStats = useMemo(() => {
        const cats: Record<string, { revenue: number, profit: number }> = {};
        let totalRevenue = 0;
        let totalProfit = 0;

        // Today
        effectiveOrders.forEach(order => {
            const isAccounted = order.status === 'completed' || (order.paymentStatus === 'paid' && !['cancelled', 'rejected', 'returned'].includes((order.status || '').toLowerCase()));
            if (!isAccounted) return;
            order.items?.forEach((item: any) => {
                const cat = item.category || 'General';
                const rev = (item.price || 0) * (item.quantity || 1);
                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                const cost = cp * (item.quantity || 1);
                const profit = rev - cost;

                if (!cats[cat]) cats[cat] = { revenue: 0, profit: 0 };
                cats[cat].revenue += rev;
                cats[cat].profit += profit;
                totalRevenue += rev;
                totalProfit += profit;
            });
        });

        // Historical
        snapshots.forEach(snapshot => {
            // New structure uses categories_revenue and categories_profit
            // Fallback to old 'categories' if needed
            const catRevenues = snapshot.insights?.categories_revenue || snapshot.insights?.categories || {};
            const catProfits = snapshot.insights?.categories_profit || {};

            Object.entries(catRevenues).forEach(([catId, revenue]) => {
                if (!cats[catId]) cats[catId] = { revenue: 0, profit: 0 };
                cats[catId].revenue += (Number(revenue) || 0);
                totalRevenue += (Number(revenue) || 0);
            });

            Object.entries(catProfits).forEach(([catId, profit]) => {
                if (!cats[catId]) cats[catId] = { revenue: 0, profit: 0 };
                cats[catId].profit += (Number(profit) || 0);
                totalProfit += (Number(profit) || 0);
            });
        });

        return Object.entries(cats)
            .map(([id, data]) => {
                const category = categories.find((c: any) => c.id === id);
                return {
                    label: category?.label || id,
                    revenue: data.revenue,
                    profit: data.profit,
                    percent: totalRevenue > 0 ? (data.revenue / totalRevenue) * 100 : 0
                };
            })
            .sort((a, b) => b.revenue - a.revenue);
    }, [orders, snapshots, categories]);

    const revenueChartData = useMemo(() => {
        if (loading) return [];

        const now = new Date();
        const dataPoints: any[] = [];
        const isPulseRange = isWithinPulseRange;

        if (isPulseRange) {
            let hoursCount = 24;
            if (selectedTimeRange === 'Current') {
                const resetTime = currentResetTimestamp?.toMillis() || (now.getTime() - 12 * 60 * 60 * 1000);
                const diffHours = Math.ceil((now.getTime() - resetTime) / (1000 * 60 * 60));
                hoursCount = Math.min(48, Math.max(12, diffHours + 1));
            } else hoursCount = parseInt(selectedTimeRange.replace('Last ', '').replace(' Hours', '')) || 24;
            for (let i = hoursCount - 1; i >= 0; i--) {
                const date = new Date(now.getTime() - i * 60 * 60 * 1000);
                const hourStr = date.getHours() + ':00';
                const hourlyOrders = effectiveOrders.filter(o => {
                    const d = o.createdAt?.toDate();
                    return d && d.getHours() === date.getHours() && d.getDate() === date.getDate();
                });

                let rev = 0;
                let prof = 0;
                let cash = 0;
                let online = 0;
                let ledger = 0;
                let dineIn = 0;
                let delivery = 0;
                let takeaway = 0;
                let disc = 0;

                hourlyOrders.forEach(o => {
                    const isAccounted = o.status === 'completed' || (o.paymentStatus === 'paid' && !['cancelled', 'rejected', 'returned'].includes((o.status || '').toLowerCase()));
                    if (isAccounted) {
                        rev += (o.total || 0);
                        disc += (o.discount || 0);

                        // Profit
                        const orderCost = o.items?.reduce((iSum: number, item: any) => {
                            const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                            return iSum + (cp * (item.quantity || 1));
                        }, 0) || 0;
                        const netAmount = (o.total || 0) - ((o.tax || 0) + (o.deliveryFee || 0) + (o.packagingCharges || 0));
                        prof += (netAmount - orderCost);

                        // Payments
                        const method = (o.paymentMethod || 'cash').toLowerCase();
                        if (method === 'card' || method === 'online') online += (o.total || 0);
                        else if (method === 'ledger') ledger += (o.total || 0);
                        else cash += (o.total || 0);
                    }

                    // Order Type
                    const type = (o.deliveryMethod || 'dine-in').toLowerCase();
                    if (type.includes('delivery')) delivery++;
                    else if (type.includes('takeaway') || type.includes('pickup')) takeaway++;
                    else dineIn++;
                });

                dataPoints.push({
                    label: hourStr,
                    revenue: Math.round(rev),
                    profit: Math.round(prof),
                    orders: hourlyOrders.length,
                    cash: Math.round(cash),
                    online: Math.round(online),
                    ledger: Math.round(ledger),
                    discount: Math.round(disc),
                    dineIn,
                    delivery,
                    takeaway,
                    isActive: i === 0
                });
            }
        } else {
            const daysCount = selectedTimeRange === 'Yesterday' ? 2 : (selectedTimeRange === 'Last 7 Days' ? 7 : (selectedTimeRange === 'Last 30 Days' ? 30 : 90));

            for (let i = daysCount - 1; i >= 0; i--) {
                const date = new Date(now);
                date.setDate(date.getDate() - i);
                const dateStr = date.toLocaleDateString([], { day: 'numeric', month: 'short' });
                const dateId = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

                let rev = 0;
                let prof = 0;
                let cash = 0;
                let online = 0;
                let ledger = 0;
                let dineIn = 0;
                let delivery = 0;
                let takeaway = 0;
                let count = 0;
                let disc = 0;

                if (i === 0) {
                    const completedOrders = effectiveOrders.filter(o => o.status === 'completed' || (o.paymentStatus === 'paid' && !['cancelled', 'rejected', 'returned'].includes((o.status || '').toLowerCase())));
                    rev = completedOrders.reduce((sum, o) => sum + (o.total || 0), 0);
                    disc = completedOrders.reduce((sum, o) => sum + (o.discount || 0), 0);
                    count = effectiveOrders.length;

                    completedOrders.forEach(o => {
                        const orderCost = o.items?.reduce((iSum: number, item: any) => {
                            const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                            return iSum + (cp * (item.quantity || 1));
                        }, 0) || 0;
                        const netAmount = (o.total || 0) - ((o.tax || 0) + (o.deliveryFee || 0) + (o.packagingCharges || 0));
                        prof += (netAmount - orderCost);

                        const method = (o.paymentMethod || 'cash').toLowerCase();
                        if (method === 'card' || method === 'online') online += (o.total || 0);
                        else if (method === 'ledger') ledger += (o.total || 0);
                        else cash += (o.total || 0);
                    });

                    effectiveOrders.forEach(o => {
                        const type = (o.deliveryMethod || 'dine-in').toLowerCase();
                        if (type.includes('delivery')) delivery++;
                        else if (type.includes('takeaway') || type.includes('pickup')) takeaway++;
                        else dineIn++;
                    });
                } else {
                    const snap = snapshots.find(s => s.id === dateId);
                    if (snap) {
                        rev = snap.totals?.revenue || 0;
                        prof = snap.totals?.profit || 0;
                        count = snap.totals?.orderCount || 0;

                        const snapPayments = snap.insights?.payments || {};
                        cash = snapPayments.cash || 0;
                        online = snapPayments.card || 0;
                        ledger = snapPayments.ledger || 0;
                        disc = snap.totals?.discount || 0;

                        const snapBreakdown = snap.breakdowns?.deliveryMethod || {};
                        dineIn = (snapBreakdown.dine_in || 0) + (snapBreakdown['dine-in'] || 0);
                        delivery = snapBreakdown.delivery || 0;
                        takeaway = snapBreakdown.takeaway || 0;
                    }
                }

                dataPoints.push({
                    label: dateStr,
                    revenue: Math.round(rev),
                    profit: Math.round(prof),
                    orders: count,
                    cash: Math.round(cash),
                    online: Math.round(online),
                    ledger: Math.round(ledger),
                    discount: Math.round(disc),
                    dineIn,
                    delivery,
                    takeaway,
                    isActive: i === 0
                });
            }
        }

        return dataPoints;
    }, [effectiveOrders, snapshots, selectedTimeRange, loading]);

    if (loading) {
        return (
            <div className="flex flex-col gap-8 w-full animate-pulse">
                <div className="h-20 bg-surface rounded-2xl border border-border-subtle"></div>
                <div className="grid grid-cols-4 gap-6">
                    {[1, 2, 3, 4].map(i => <div key={i} className="h-32 bg-surface rounded-2xl border border-border-subtle"></div>)}
                </div>
                <div className="grid grid-cols-3 gap-6">
                    <div className="col-span-2 h-96 bg-surface rounded-2xl border border-border-subtle"></div>
                    <div className="h-96 bg-surface rounded-2xl border border-border-subtle"></div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 md:gap-8 pb-10 no-print animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header section with responsive layout */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
                <div className="space-y-1">
                    <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tighter uppercase">Sales Analytics</h1>
                    <p className="text-text-muted text-xs md:text-sm italic font-medium">Monitoring your business growth and performance</p>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-4 w-full lg:w-auto">
                    <div className="relative w-full sm:w-48">
                        <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-primary text-lg z-10" size={18} />
                        <select
                            value={selectedTimeRange}
                            onChange={(e) => setSelectedTimeRange(e.target.value)}
                            className="appearance-none w-full bg-dark/40 border border-border-subtle text-text-main text-[10px] md:text-xs font-black uppercase tracking-[0.2em] rounded-2xl pl-12 pr-10 py-3 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-xl"
                        >
                            {['Current', 'Last 12 Hours', 'Last 16 Hours', 'Last 24 Hours', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'This Year', 'All Time'].map(range => (
                                <option key={range} value={range} className="bg-surface">{range}</option>
                            ))}
                        </select>
                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none text-lg opacity-50" size={18} />
                    </div>
                </div>
            </div>

            {/* Hyper-responsive Stat Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-6">
                <StatCard
                    label="Total Revenue"
                    value={stats.revenue}
                    trend="+18.2%"
                    trendUp={true}
                    icon={<Wallet size={24} />}
                    bgIcon={<Wallet size={120} />}
                />
                <StatCard
                    label="Estimated Profit"
                    value={stats.profit}
                    trend="+12.4%"
                    trendUp={true}
                    icon={<Activity size={24} className="text-green-500" />}
                    bgIcon={<BarChart3 size={120} />}
                />
                <StatCard
                    label="Giveaway (Discount)"
                    value={stats.discounts}
                    trend="Market Strategy"
                    trendUp={true}
                    icon={<Tag size={24} className="text-primary" />}
                    bgIcon={<Ticket size={120} />}
                />
                <StatCard
                    label="Total Orders"
                    value={stats.orders}
                    trend="+5.4%"
                    trendUp={true}
                    icon={<Database size={24} />}
                    bgIcon={<ShoppingCart size={120} />}
                />
                <StatCard
                    label="Avg. Value"
                    value={stats.avgValue}
                    trend="+1.2%"
                    trendUp={true}
                    icon={< LucideLineChart size={24} />}
                    bgIcon={<Activity size={120} />}
                />
            </div >

            {/* Financial Distribution Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
                {stats.paymentBreakdown.map((item: any) => (
                    <div key={item.id} className="bg-surface border border-border-subtle p-5 rounded-[1.8rem] relative overflow-hidden group hover:border-primary/30 transition-all duration-300 shadow-lg">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-3">
                                <div className={`size-10 rounded-xl ${item.color}/10 border ${item.color.replace('bg-', 'border-')}/20 flex items-center justify-center ${item.color.replace('bg-', 'text-')} group-hover:scale-110 transition-transform`}>
                                    {item.icon}
                                </div>
                                <div>
                                    <p className="text-[8px] text-text-muted font-black uppercase tracking-[0.2em] mb-0.5">{item.label}</p>
                                    <h4 className="text-sm font-black text-text-main uppercase tracking-tight">{item.amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</h4>
                                </div>
                            </div>
                            <span className="text-xs font-black text-text-muted/60">{item.percent.toFixed(1)}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-dark/40 rounded-full overflow-hidden p-[1px] border border-border-subtle/50">
                            <div
                                className={`h-full rounded-full ${item.id === 'cash' ? 'bg-green-500' : item.id === 'card' ? 'bg-orange-500' : 'bg-blue-500'}`}
                                style={{ width: `${item.percent}%` }}
                            ></div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Performance Visualizations */}
            < div className="grid grid-cols-1 lg:grid-cols-3 gap-6" >
                {/* Revenue Momentum Chart */}
                <div className="lg:col-span-2 bg-surface border border-border-subtle rounded-[2rem] md:rounded-[2.5rem] p-4 md:p-10 flex flex-col shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 size-64 bg-primary/5 blur-[100px] -mr-32 -mt-32"></div>

                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8 md:mb-12 relative z-10">
                        <div className="space-y-1">
                            <h3 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Revenue Dynamics</h3>
                            <p className="text-[9px] md:text-xs text-text-muted font-bold uppercase tracking-widest">Chronological performance distribution</p>
                        </div>
                        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                            <select
                                value={chartView}
                                onChange={(e: any) => setChartView(e.target.value)}
                                className="appearance-none bg-dark/40 border border-border-subtle text-text-main text-[9px] font-black uppercase tracking-[0.2em] rounded-xl px-4 py-2 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all w-full sm:w-auto"
                            >
                                <option value="performance">Revenue & Profit</option>
                                <option value="liquidity">Cash & Online</option>
                                <option value="logistics">Order Logistics</option>
                            </select>
                            <div className="flex items-center gap-4 md:gap-6 px-4 py-1.5 bg-dark/20 rounded-xl border border-border-subtle w-full sm:w-auto justify-center sm:justify-start">
                                {chartView === 'performance' && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]"></div>
                                            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted/60">Revenue</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]"></div>
                                            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted/60">Profit</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-primary/40 shadow-[0_0_10px_rgba(245,158,11,0.2)]"></div>
                                            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted/60">Discount</span>
                                        </div>
                                    </>
                                )}
                                {chartView === 'liquidity' && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]"></div>
                                            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted/60">Cash</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.5)]"></div>
                                            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted/60">Online</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]"></div>
                                            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted/60">Khata</span>
                                        </div>
                                    </>
                                )}
                                {chartView === 'logistics' && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-emerald-500"></div>
                                            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted/60">Dining</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-indigo-500"></div>
                                            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted/60">Delivery</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="size-2 rounded-full bg-amber-500"></div>
                                            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted/60">Pickup</span>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 min-h-[350px] w-full relative z-10">
                        <RevenueLineChart data={revenueChartData} mode={chartView} />
                    </div>
                </div>

                {/* Segment Allocation */}
                <div className="bg-surface border border-border-subtle rounded-[2rem] md:rounded-[2.5rem] p-4 md:p-10 flex flex-col shadow-2xl relative overflow-hidden">
                    <div className="absolute bottom-0 left-0 size-64 bg-primary/5 blur-[100px] -ml-32 -mb-32"></div>

                    <h3 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight mb-6 md:mb-8 relative z-10">Category Saturation</h3>
                    <div className="flex-1 flex flex-col justify-center gap-8 relative z-10">
                        {categoryStats.length > 0 ? categoryStats.slice(0, 4).map((cat, idx) => (
                            <CategoryProgress
                                key={cat.label}
                                label={cat.label}
                                percent={cat.percent}
                                color={idx === 0 ? 'primary' : 'secondary'}
                            />
                        )) : (
                            <div className="flex flex-col items-center justify-center space-y-4 py-10 opacity-30 grayscale">
                                <PieChart className="text-4xl text-text-muted" size={48} />
                                <p className="text-text-muted text-[10px] font-black uppercase tracking-widest">No Sector Intelligence</p>
                            </div>
                        )}

                        {categoryStats.length > 0 && (
                            <div className="mt-6 p-5 rounded-2xl bg-dark/40 border border-border-subtle flex items-center justify-between group hover:border-primary/20 transition-all">
                                <div>
                                    <p className="text-[9px] uppercase text-text-muted/60 font-black tracking-[0.2em] mb-1">Dominant Class</p>
                                    <p className="text-text-main font-black text-sm uppercase tracking-tight">{categoryStats[0].label}</p>
                                </div>
                                <div className="size-10 rounded-xl bg-primary shadow-lg shadow-primary/20 flex items-center justify-center text-black">
                                    <TrendingUp className="text-xl font-black" size={24} />
                                </div>
                            </div>
                        )}
                    </div>
                </div >
            </div >

            {/* High-Velocity Assets (Items) */}
            < div className="lg:col-span-3 bg-surface border border-border-subtle rounded-[2rem] md:rounded-[2.5rem] flex flex-col overflow-hidden shadow-2xl" >
                <div className="p-6 md:p-8 border-b border-border-subtle flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-dark/20">
                    <div className="flex items-center gap-3">
                        <div className="size-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                            <Package2 className="text-primary text-sm font-black" size={16} />
                        </div>
                        <h3 className="text-lg font-black text-text-main uppercase tracking-tight">
                            {showFullPortfolio ? `Full Asset Portfolio (${itemsSummary.length})` : 'Top Performance Assets'}
                        </h3>
                    </div>
                    <button
                        onClick={() => setShowFullPortfolio(!showFullPortfolio)}
                        className="flex items-center gap-2 text-[9px] font-black text-primary hover:text-white uppercase tracking-[0.2em] transition-all group cursor-pointer"
                    >
                        {showFullPortfolio ? 'Collapse Portfolio' : 'Full Portfolio Analysis'}
                        <span className={`text-xs group-hover:translate-x-1 transition-transform ${showFullPortfolio ? 'rotate-90' : ''}`}>
                            {showFullPortfolio ? <ChevronUp size={16} /> : <ArrowRight size={16} />}
                        </span>
                    </button>
                </div>

                {/* Desktop Items Table */}
                <div className="hidden md:block overflow-x-auto no-scrollbar">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="text-text-muted text-[9px] font-black uppercase tracking-[0.2em] border-b border-border-subtle bg-dark/10">
                                <th className="p-6 pl-8">Asset Profile</th>
                                <th className="p-6">Classification</th>
                                <th className="p-6">Valuation</th>
                                <th className="p-6">Velocity</th>
                                <th className="p-6 text-right pr-8">Total Yield</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y border-border-subtle">
                            {itemsSummary.slice(0, showFullPortfolio ? undefined : 8).map((item: any) => (
                                <TopItemRow
                                    key={item.id || item.name}
                                    name={item.name}
                                    variantLabel={item.variantLabel}
                                    category={item.category}
                                    price={item.price.toFixed(2)}
                                    sold={item.sold.toString()}
                                    revenue={item.revenue}
                                    profit={item.profit}
                                    img={item.img}
                                />
                            ))}
                            {itemsSummary.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center opacity-40">
                                        <div className="flex flex-col items-center gap-4">
                                            <Package className="text-4xl text-text-muted" size={48} />
                                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted">Zero Transaction Data</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Items Cards */}
                <div className="md:hidden divide-y border-border-subtle">
                    {itemsSummary.slice(0, showFullPortfolio ? undefined : 8).map((item: any) => (
                        <div key={item.id || item.name} className="p-5 flex items-center gap-4 hover:bg-surface-light transition-colors">
                            <div className="size-14 rounded-[1.2rem] bg-dark/40 border border-border-subtle shrink-0 overflow-hidden">
                                <img src={item.img} alt={item.name} className="size-full object-cover grayscale-[0.2] hover:grayscale-0 transition-all" />
                            </div>
                            <div className="flex-1 min-w-0 overflow-hidden">
                                <p className="text-text-main font-black text-xs uppercase truncate tracking-tight" title={`${item.name} ${item.variantLabel ? `[${item.variantLabel}]` : ''}`}>
                                    {item.name}
                                    {item.variantLabel && <span className="text-primary ml-1.5 opacity-80">[{item.variantLabel}]</span>}
                                </p>
                                <p className="text-text-muted text-[8px] font-black uppercase tracking-widest mt-0.5 truncate">{item.category}</p>
                                <div className="flex flex-col gap-1 mt-2">
                                    <div className="flex items-center gap-3">
                                        <span className="text-primary font-black text-[10px]">Rev: {item.revenue.toFixed(2)}</span>
                                        <span className={`font-black text-[10px] ${item.profit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                            Profit: {item.profit.toFixed(2)} ({item.revenue > 0 ? ((item.profit / item.revenue) * 100).toFixed(2) : 0}%)
                                        </span>
                                    </div>
                                    <span className="text-text-muted font-bold text-[8px] uppercase tracking-widest px-1.5 py-0.5 bg-dark border border-border-subtle rounded-md w-fit">
                                        {item.sold} Units Sold
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div >
        </div >
    );
}

function StatCard({ label, value, trend, trendUp, icon, bgIcon }: any) {
    return (
        <div className="bg-surface border border-border-subtle p-6 md:p-8 rounded-[1.8rem] md:rounded-[2rem] relative overflow-hidden group hover:border-primary/40 transition-all duration-500 shadow-xl">
            {/* Background Glow */}
            <div className="absolute top-0 right-0 size-32 bg-primary/5 blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>

            <div className="absolute -right-4 -top-4 opacity-[0.03] group-hover:opacity-[0.08] transition-all duration-700 transform group-hover:scale-110 group-hover:-rotate-12 translate-x-4 -translate-y-4">
                <span className="text-[10rem] text-primary">{bgIcon}</span>
            </div>

            <div className="flex flex-col h-full justify-between relative z-10">
                <div className="space-y-4">
                    <div className="size-12 rounded-2xl bg-surface-light border border-border-subtle flex items-center justify-center text-primary group-hover:scale-110 group-hover:bg-primary/10 transition-all duration-500">
                        <span className="font-black">{icon}</span>
                    </div>
                    <div>
                        <p className="text-text-muted text-[9px] font-black uppercase tracking-[0.25em] mb-1.5">{label}</p>
                        <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-text-main tracking-tight group-hover:text-primary transition-colors truncate" title={value}>{value}</h3>
                    </div>
                </div>

                <div className="mt-6 pt-6 border-t border-border-subtle flex items-center justify-between">
                    <div className={`${trendUp ? 'text-green-500' : 'text-red-500'} flex items-center gap-1.5`}>
                        <div className={`size-5 rounded-lg ${trendUp ? 'bg-green-500/10' : 'bg-red-500/10'} flex items-center justify-center`}>
                            <span className="text-xs font-black">{trendUp ? <TrendingUp size={14} /> : <TrendingDown size={14} />}</span>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-widest">{trend}</span>
                    </div>
                    <span className="text-[9px] font-bold text-text-muted/40 uppercase tracking-widest">Base P1</span>
                </div>
            </div>
        </div>
    );
}


function CategoryProgress({ label, percent, color }: any) {
    const isPrimary = color === 'primary';

    return (
        <div className="group/prog">
            <div className="flex justify-between items-end mb-3">
                <span className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] group-hover/prog:text-text-main transition-colors">{label}</span>
                <span className={`text-xs font-black tracking-tighter ${isPrimary ? 'text-primary' : 'text-text-main/60'}`}>{percent.toFixed(2)}%</span>
            </div>
            <div className="w-full h-2.5 bg-dark/40 border border-border-subtle rounded-full overflow-hidden p-[2px]">
                <div
                    className={`h-full rounded-full transition-all duration-1000 ease-out ${isPrimary ? 'bg-primary shadow-[0_0_15px_rgba(212,175,55,0.4)]' : 'bg-surface-lighter group-hover/prog:bg-surface-lighter/80'}`}
                    style={{ width: `${percent}%` }}
                >
                    <div className="w-full h-full bg-gradient-to-r from-transparent to-text-main/20"></div>
                </div>
            </div>
        </div>
    );
}

function TopItemRow({ name, variantLabel, category, price, sold, revenue, profit, img }: any) {
    const profitMargin = revenue > 0 ? (profit / revenue) * 100 : 0;
    return (
        <tr className="group hover:bg-surface-light transition-colors border-b border-border-subtle">
            <td className="p-6 pl-8">
                <div className="flex items-center gap-5">
                    <div className="size-12 rounded-[1.2rem] bg-dark/40 border border-border-subtle shrink-0 overflow-hidden relative group-hover:border-primary/30 transition-all">
                        <img src={img} alt={name} className="size-full object-cover grayscale-[0.5] group-hover:grayscale-0 group-hover:scale-110 transition-all duration-500" />
                        <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    </div>
                    <div className="flex flex-col min-w-0 overflow-hidden">
                        <p className="font-black text-text-main text-sm uppercase tracking-tight group-hover:text-primary transition-colors truncate" title={`${name} ${variantLabel ? `[${variantLabel}]` : ''}`}>{name}</p>
                        {variantLabel && (
                            <p className="text-[10px] font-bold text-primary/70 uppercase tracking-widest mt-0.5 truncate">{variantLabel}</p>
                        )}
                    </div>
                </div>
            </td>
            <td className="p-6">
                <span className="px-3 py-1 bg-surface-light border border-border-subtle rounded-lg text-[9px] text-text-muted font-black uppercase tracking-widest">
                    {category}
                </span>
            </td>
            <td className="p-6 text-text-main/80 font-black text-xs font-mono">{price}</td>
            <td className="p-6">
                <div className="flex items-center gap-2">
                    <span className="text-text-muted font-black text-xs">{sold}</span>
                    <div className="size-1.5 rounded-full bg-green-500/50 shadow-[0_0_6px_rgba(34,197,94,0.3)] animate-pulse"></div>
                </div>
            </td>
            <td className="p-6 text-right pr-8">
                <div className="flex flex-col items-end">
                    <span className="text-primary font-black text-sm tracking-tight shadow-primary/10">{revenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    <span className={`text-[10px] font-black uppercase tracking-widest flex items-center gap-1 ${profit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                        {profit >= 0 ? '+' : ''}{profit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        <span className="text-[8px] opacity-60">({profitMargin.toFixed(2)}%)</span>
                    </span>
                </div>
            </td>
        </tr>
    );
}

