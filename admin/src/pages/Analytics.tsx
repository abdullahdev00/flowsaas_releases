import { useState, useEffect, useMemo } from 'react';
import { collection, query, onSnapshot, orderBy, where, Timestamp, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { useOrderStore } from '../store/useOrderStore';
import { useMenuStore } from '../store/useMenuStore';
import { useAuth } from '../context/AuthContext';
import {
    Calendar, ChevronDown, Wallet, Database, ShoppingCart,
    LineChart as LucideLineChart, Activity, TrendingUp,
    TrendingDown, Package, ArrowRight, ChevronUp, Package2, BarChart3,
    BookOpen, CreditCard, DollarSign, Tag, Ticket, HelpCircle, Boxes,
    PieChart, Printer
} from 'lucide-react';
import RevenueLineChart from '../components/analytics/RevenueLineChart';
import { useConfig } from '../context/ConfigContext';
import { useLocalServerStore } from '../store/useLocalServerStore';
import { useThermalPrint } from '../hooks/useThermalPrint';
import SalesSummaryReceipt from '../components/analytics/SalesSummaryReceipt';
import PrintSummaryModal, { type PrintConfig } from '../components/analytics/PrintSummaryModal';



export default function Analytics() {
    const { printSalesSummary, isPrintingSummary, lastSummary } = useThermalPrint();
    const [orders, setOrders] = useState<any[]>([]);
    const [snapshots, setSnapshots] = useState<any[]>([]);
    const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
    const [printConfig, setPrintConfig] = useState<PrintConfig>(() => {
        try {
            const saved = localStorage.getItem('sales_summary_print_config');
            return saved ? JSON.parse(saved) : {
                showBranding: true,
                showFinancialStats: true,
                showPaymentsBreakdown: true,
                showOrderTypeBreakdown: true,
                showCategoryRevenue: true,
                showTopItems: true,
            };
        } catch {
            return {
                showBranding: true,
                showFinancialStats: true,
                showPaymentsBreakdown: true,
                showOrderTypeBreakdown: true,
                showCategoryRevenue: true,
                showTopItems: true,
            };
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem('sales_summary_print_config', JSON.stringify(printConfig));
        } catch (e) {
            console.error('Failed to save print config to localStorage', e);
        }
    }, [printConfig]);

    const handlePrint = (config: PrintConfig) => {
        setPrintConfig(config);
        setIsPrintModalOpen(false);
        const allItems = [...itemsSummary.regular, ...itemsSummary.bundles].sort((a, b) => b.sold - a.sold);
        const summaryPayload = {
            businessDate: branchBusinessDate || settings?.businessDate || new Date().toISOString().split('T')[0],
            timeRange: selectedTimeRange,
            revenue: stats.revenue,
            profit: stats.profit,
            discounts: stats.discounts,
            orders: stats.orders,
            avgValue: stats.avgValue,
            paid: chartTotals.paid.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            unpaid: chartTotals.unpaid.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            paymentBreakdown: stats.paymentBreakdown,
            deliveryBreakdown: stats.deliveryBreakdown,
            categoryStats: categoryStats,
            items: allItems,
            config
        };
        printSalesSummary(summaryPayload);
    };

    const [developers, setDevelopers] = useState<Set<string>>(new Set()); // UIDs to exclude from analysis
    const [loading, setLoading] = useState(true);
    const [selectedTimeRange, setSelectedTimeRange] = useState(() => {
        const h = localStorage.getItem('global_pulse_hours') || '0';
        if (h === '-1') return 'Business Date';
        if (h === '0') return 'Current Session';
        return `Last ${h} Hours`;
    });
    const [showFullPortfolio, setShowFullPortfolio] = useState(false);
    const [chartView, setChartView] = useState<'performance' | 'liquidity' | 'logistics' | 'segmentation' | 'settlement' | 'origination' | 'status' | 'source' | 'partner'>('performance');
    const [customRange, setCustomRange] = useState({
        start: new Date().toISOString().split('T')[0],
        end: new Date().toISOString().split('T')[0]
    });
    const [appliedCustomRange, setAppliedCustomRange] = useState({
        start: new Date().toISOString().split('T')[0],
        end: new Date().toISOString().split('T')[0]
    });
    const [showLegend, setShowLegend] = useState(false);
    const [branchBusinessDate, setBranchBusinessDate] = useState<string | null>(null);


    // --- STORE INTEGRATION ---
    const { user, role, permissions, categoryAccess, deliveryMethodAccess, activeBranchId } = useAuth();
    const { settings } = useConfig();
    const { orders: storeOrders, sync: syncOrders, unsync: unsyncOrders, pulseHours, setPulseHours, currentResetTimestamp } = useOrderStore();
    const { products, deals, categories, sync: syncMenu, unsync: unsyncMenu } = useMenuStore();

    // 🚀 Sync Menu Store
    useEffect(() => {
        syncMenu('analytics-page', activeBranchId);
        return () => unsyncMenu('analytics-page');
    }, [syncMenu, unsyncMenu, activeBranchId]);

    const { isMongoLocalEnabled, mongoIp, localServerIp, isMongoOnline, isSqliteLocalEnabled } = useLocalServerStore();

    // Smart IP resolution for Mongo mode
    const getTargetIp = () => {
        if (!mongoIp && !localServerIp) return '127.0.0.1';
        const host = window.location.hostname;
        const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
        const target = mongoIp || localServerIp;
        return isLocal ? '127.0.0.1' : target;
    };

    const isWithinPulseRange = useMemo(() => {
        return ['Business Date', 'Current Session', 'Last 24 Hours'].includes(selectedTimeRange);
    }, [selectedTimeRange]);

    const effectiveOrders = useMemo(() => {
        const base = isWithinPulseRange ? storeOrders : orders;

        // System-wide filter: Exclude orders placed/prepared by developers
        return base.filter(o =>
            !developers.has(o.createdBy || '') &&
            !developers.has(o.preparedBy || '') &&
            !developers.has(o.staffId || '')
        );
    }, [isWithinPulseRange, storeOrders, orders, developers]);

    // Sync local selectedTimeRange with global pulseHours when pulseHours changes
    useEffect(() => {
        const h = parseInt(String(pulseHours));
        let expectedRange = '';
        if (h === -1) expectedRange = 'Business Date';
        else if (h === 0) expectedRange = 'Current Session';
        else expectedRange = `Last ${h} Hours`;

        const isCurrentPulseRange = ['Business Date', 'Current Session', 'Last 24 Hours'].includes(selectedTimeRange);
        if (isCurrentPulseRange && selectedTimeRange !== expectedRange) {
            setSelectedTimeRange(expectedRange);
        }
    }, [pulseHours, selectedTimeRange]);

    const syncConfig = useMemo(() => ({
        user,
        role,
        permissions: permissions || [],
        categoryAccess: categoryAccess || [],
        deliveryMethodAccess: deliveryMethodAccess || [],
        activeBranchId
    }), [user, role, JSON.stringify(permissions || []), JSON.stringify(categoryAccess || []), JSON.stringify(deliveryMethodAccess || []), activeBranchId]);

    // 🚀 Fetch branch-specific business date
    useEffect(() => {
        if (!activeBranchId || activeBranchId === 'all') {
            setBranchBusinessDate(settings?.businessDate || null);
            return;
        }

        return onSnapshot(doc(db, 'branches', activeBranchId), (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                setBranchBusinessDate(data.businessDate || settings?.businessDate || null);
            }
        });
    }, [activeBranchId, settings?.businessDate]);

    // 🚀 Fetch Developer UIDs for filtering
    useEffect(() => {
        const q = query(collection(db, 'admins'));
        return onSnapshot(q, (snap) => {
            const devIds = snap.docs
                .filter(doc => {
                    const data = doc.data();
                    return data.isDeveloper === true ||
                        String(data.isDeveloper).toLowerCase() === 'true' ||
                        data.isdeveloper === true ||
                        String(data.isdeveloper).toLowerCase() === 'true';
                })
                .map(doc => doc.id);
            setDevelopers(new Set(devIds));
        });
    }, []);

    useEffect(() => {
        if (isWithinPulseRange && user && role && activeBranchId) {
            syncOrders('analytics-page', {
                ...syncConfig,
                activeBranchId: activeBranchId, // Sync the selected branch specifically
                businessDate: branchBusinessDate
            });
            return () => unsyncOrders('analytics-page');
        }
    }, [isWithinPulseRange, syncConfig, syncOrders, unsyncOrders, pulseHours, branchBusinessDate, activeBranchId]);

    useEffect(() => {
        setLoading(true);
        const now = new Date();
        const startOfToday = new Date(now);
        startOfToday.setHours(0, 0, 0, 0);

        // Define range dates
        let startDate = new Date();
        let endDate = new Date(now);
        endDate.setHours(23, 59, 59, 999);

        if (selectedTimeRange === 'Yesterday') {
            startDate.setDate(startDate.getDate() - 1);
            startDate.setHours(0, 0, 0, 0);
            endDate.setDate(endDate.getDate() - 1);
            endDate.setHours(23, 59, 59, 999);
        } else if (selectedTimeRange === 'Last 7 Days') {
            startDate.setDate(startDate.getDate() - 7);
            startDate.setHours(0, 0, 0, 0);
        } else if (selectedTimeRange === 'Last 30 Days') {
            startDate.setDate(startDate.getDate() - 30);
            startDate.setHours(0, 0, 0, 0);
        } else if (selectedTimeRange === 'This Year') {
            startDate = new Date(now.getFullYear(), 0, 1);
        } else if (selectedTimeRange === 'All Time') {
            startDate = new Date(2020, 0, 1); // Older date
        } else if (selectedTimeRange === 'Custom Range') {
            startDate = new Date(appliedCustomRange.start);
            startDate.setHours(0, 0, 0, 0);
            endDate = new Date(appliedCustomRange.end);
            endDate.setHours(23, 59, 59, 999);
        } else if (selectedTimeRange === 'Single Date') {
            startDate = new Date(appliedCustomRange.start);
            startDate.setHours(0, 0, 0, 0);
            endDate = new Date(appliedCustomRange.start);
            endDate.setHours(23, 59, 59, 999);
        }

        const dateToId = (d: Date) => {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };

        const todayId = dateToId(now);
        const startId = dateToId(startDate);
        const endId = dateToId(endDate);

        // Fetch Raw Orders ONLY if NOT using store pulse range
        let unsubscribeOrders = () => { };
        if (!isWithinPulseRange) {
            if (isSqliteLocalEnabled) {
                const fetchSqliteOrders = async () => {
                    try {
                        const { sqliteService } = await import('../services/sqliteService');
                        await sqliteService.initialize();
                        
                        const rows = await sqliteService.query('SELECT data FROM orders');
                        const rawOrders = rows.map((r: any) => {
                            const o = JSON.parse(r.data);
                            return {
                                ...o,
                                id: o.id || r.id,
                                createdAt: o.createdAt ? Timestamp.fromMillis(new Date(o.createdAt).getTime()) : null,
                                _source: 'sqlite_local'
                            };
                        });

                        const startMs = startDate.getTime();
                        const endMs = endDate.getTime();
                        
                        const filtered = rawOrders.filter((o: any) => {
                            if (activeBranchId && activeBranchId !== 'all') {
                                if (o.branchId !== activeBranchId) return false;
                            }
                            const t = o.createdAt ? o.createdAt.toMillis() : 0;
                            return t >= startMs && t <= endMs;
                        });

                        setOrders(filtered);
                        setLoading(false);
                    } catch (err) {
                        console.error("SQLite orders query failed in Analytics:", err);
                    }
                };
                fetchSqliteOrders();
                const ordersInterval = setInterval(fetchSqliteOrders, 5000);
                unsubscribeOrders = () => clearInterval(ordersInterval);
            } else if (isMongoLocalEnabled) {
                const fetchLocalOrders = async () => {
                    try {
                        const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                        if (isTauri) {
                            const { mongoService } = await import('../services/mongoService');
                            let filter: any = {};
                            if (activeBranchId && activeBranchId !== 'all') filter.branchId = activeBranchId;
                            const mOrders = await mongoService.find('orders', filter, 1000);
                            const normalized = mOrders.map((o: any) => ({
                                ...o,
                                id: o.id || o._id,
                                createdAt: o.createdAt ? Timestamp.fromMillis(new Date(o.createdAt).getTime()) : null,
                                _source: 'mongo_local'
                            }));
                            setOrders(normalized);
                        } else {
                            const ip = getTargetIp();
                            const since = startDate.toISOString();
                            const url = `http://${ip}:3001/api/orders?branchId=${activeBranchId || 'all'}&since=${since}&limit=1000`;
                            const res = await fetch(url);
                            if (res.ok) {
                                const result = await res.json();
                                const normalized = (result.data || []).map((o: any) => ({
                                    ...o,
                                    id: o.id || o._id,
                                    createdAt: o.createdAt ? Timestamp.fromMillis(new Date(o.createdAt).getTime()) : null,
                                    _source: 'mongo_local'
                                }));
                                setOrders(normalized);
                            }
                        }
                    } catch (e) {
                        console.error("Local order fetch failed in Analytics:", e);
                    } finally {
                        setLoading(false);
                    }
                };
                fetchLocalOrders();
                const ordersInterval = setInterval(fetchLocalOrders, 5000);
                unsubscribeOrders = () => clearInterval(ordersInterval);
            } else {
                const qConstraints = [
                    where('createdAt', '>=', Timestamp.fromDate(startDate)),
                    orderBy('createdAt', 'desc')
                ];
                if (activeBranchId && activeBranchId !== 'all') {
                    qConstraints.push(where('branchId', '==', activeBranchId));
                }

                const qRange = query(
                    collection(db, 'orders'),
                    ...qConstraints
                );

                unsubscribeOrders = onSnapshot(qRange, (snapshot) => {
                    setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
                    setLoading(false);
                });
            }
        }

        // Fetch Snapshots for Historical Data
        let unsubscribeSnapshots = () => { };

        if (isSqliteLocalEnabled) {
            const fetchSqliteSnapshots = async () => {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    
                    const rows = await sqliteService.query('SELECT data FROM analyticsvaults');
                    const rawSnaps = rows.map((r: any) => JSON.parse(r.data));
                    
                    const filtered = rawSnaps.filter((s: any) => {
                        const date = s.metadata?.date || '';
                        const isMatch = date >= startId && date <= endId;
                        if (!isMatch) return false;
                        
                        if (selectedTimeRange !== 'Single Date' && date === todayId) return false;
                        
                        if (activeBranchId && activeBranchId !== 'all') {
                            if (s.branchId !== activeBranchId) return false;
                        }
                        
                        return true;
                    });
                    
                    filtered.sort((a: any, b: any) => {
                        const dateA = a.metadata?.date || '';
                        const dateB = b.metadata?.date || '';
                        return dateB.localeCompare(dateA);
                    });
                    
                    setSnapshots(filtered);
                    setLoading(false);
                } catch (err) {
                    console.error("SQLite snapshots fetch failed in Analytics:", err);
                }
            };
            fetchSqliteSnapshots();
            const snapInterval = setInterval(fetchSqliteSnapshots, 5000);
            unsubscribeSnapshots = () => clearInterval(snapInterval);
        } else if (isMongoLocalEnabled) {
            const fetchLocalSnapshots = async () => {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        let filter: any = {};
                        if (activeBranchId && activeBranchId !== 'all') filter.branchId = activeBranchId;
                        const results = await mongoService.find('analyticsvaults', filter, 100);
                        setSnapshots(results || []);
                    } else {
                        const ip = getTargetIp();
                        const branchParam = activeBranchId && activeBranchId !== 'all' ? `&branchId=${activeBranchId}` : '';
                        const excludeParam = selectedTimeRange !== 'Single Date' ? `&excludeDate=${todayId}` : '';
                        const url = `http://${ip}:3001/api/analytics_vault?startDate=${startId}&endDate=${endId}${branchParam}${excludeParam}`;
                        
                        const res = await fetch(url);
                        if (res.ok) {
                            const result = await res.json();
                            setSnapshots(result.data || []);
                        }
                    }
                } catch (e) {
                    console.error("Local snapshots fetch failed in Analytics:", e);
                } finally {
                    setLoading(false);
                }
            };
            fetchLocalSnapshots();
            const snapInterval = setInterval(fetchLocalSnapshots, 10000);
            unsubscribeSnapshots = () => clearInterval(snapInterval);
        } else {
            const snapConstraints = [
                where('metadata.date', '>=', startId),
                where('metadata.date', '<=', endId + '\uf8ff'),
                orderBy('metadata.date', 'desc')
            ];

            if (selectedTimeRange !== 'Single Date') {
                snapConstraints.push(where('metadata.date', '!=', todayId));
            }

            if (activeBranchId && activeBranchId !== 'all') {
                snapConstraints.push(where('branchId', '==', activeBranchId));
            }

            const qSnapshots = query(
                collection(db, 'analytics_vault'),
                ...snapConstraints
            );

            unsubscribeSnapshots = onSnapshot(qSnapshots, (snapshot) => {
                setSnapshots(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
                setLoading(false);
            });
        }

        return () => {
            unsubscribeOrders();
            unsubscribeSnapshots();
        };
    }, [selectedTimeRange, isWithinPulseRange, appliedCustomRange, activeBranchId, isMongoLocalEnabled, isMongoOnline, isSqliteLocalEnabled]);


    const deliveryPartnerStats = useMemo(() => {
        const partners: Record<string, { count: number, revenue: number, profit: number }> = {};
        let totalRevenue = 0;

        // 1. Raw Orders (Today)
        effectiveOrders.forEach(o => {
            const status = (o.status || '').toLowerCase();
            const payStatus = (o.paymentStatus || '').toLowerCase();
            const isAccounted = status === 'completed' || (['paid', 'partial_ledger', 'ledger'].includes(payStatus) && !['cancelled', 'rejected', 'returned'].includes(status));
            if (!isAccounted) return;

            const name = o.deliveryPartnerName || 'Direct';
            if (!partners[name]) partners[name] = { count: 0, revenue: 0, profit: 0 };

            const total = o.total || 0;
            const orderCost = o.items?.reduce((iSum: number, item: any) => {
                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                return iSum + (cp * (item.quantity || 1));
            }, 0) || 0;
            const netAmount = total - ((o.tax || 0) + (o.deliveryFee || 0) + (o.packagingCharges || 0));
            const profit = netAmount - orderCost;

            partners[name].count++;
            partners[name].revenue += total;
            partners[name].profit += profit;
            totalRevenue += total;
        });

        // 2. Snapshots (Historical)
        snapshots.forEach(s => {
            const pCounts = s.breakdowns?.partner_counts || {};
            const pRevs = s.breakdowns?.partner_revenue || {};
            const pProfits = s.breakdowns?.partner_profits || {};

            Object.entries(pCounts).forEach(([name, count]) => {
                if (!partners[name]) partners[name] = { count: 0, revenue: 0, profit: 0 };
                partners[name].count += (Number(count) || 0);
                partners[name].revenue += (Number(pRevs[name]) || 0);
                partners[name].profit += (Number(pProfits[name]) || 0);
                totalRevenue += (Number(pRevs[name]) || 0);
            });
        });

        return Object.entries(partners)
            .map(([name, data]) => ({
                label: name,
                count: data.count,
                revenue: data.revenue,
                profit: data.profit,
                percent: totalRevenue > 0 ? (data.revenue / totalRevenue) * 100 : 0
            }))
            .sort((a, b) => b.revenue - a.revenue);
    }, [effectiveOrders, snapshots]);

    const paymentStats = useMemo(() => {
        const distribution: Record<string, number> = { cash: 0, card: 0, ledger: 0 };

        // 1. Process Raw Orders (Today)
        effectiveOrders.forEach(order => {
            const status = (order.status || '').toLowerCase();
            const payStatus = (order.paymentStatus || '').toLowerCase();
            const isAccounted = status === 'completed' || (['paid', 'partial_ledger', 'ledger'].includes(payStatus) && !['cancelled', 'rejected', 'returned'].includes(status));
            if (!isAccounted) return;

            const method = (order.paymentMethod || 'cash').toLowerCase();
            if (method === 'split' && order.paymentSplits) {
                distribution.cash += (order.paymentSplits.cash || 0);
                distribution.card += (order.paymentSplits.card || 0);
                distribution.ledger += (order.paymentSplits.ledger || 0);
            } else {
                if (method === 'card' || method === 'online') distribution.card += (order.total || 0);
                else if (method === 'ledger') distribution.ledger += (order.total || 0);
                else distribution.cash += (order.total || 0);
            }
        });

        // 2. Process Snapshots (Historical)
        snapshots.forEach(snapshot => {
            const snapPayments = snapshot.breakdowns?.payment_revenue || snapshot.insights?.payments || {};
            distribution.cash += (Number(snapPayments.cash) || 0);
            distribution.card += (Number(snapPayments.card || snapPayments.online) || 0);
            distribution.ledger += (Number(snapPayments.ledger) || 0);
        });

        const total = Object.values(distribution).reduce((sum, v) => sum + v, 0);

        return [
            { id: 'cash', label: 'Cash Payment', amount: distribution.cash, percent: total > 0 ? (distribution.cash / total) * 100 : 0, icon: <DollarSign size={14} />, color: 'bg-green-500' },
            { id: 'card', label: 'Online Payment', amount: distribution.card, percent: total > 0 ? (distribution.card / total) * 100 : 0, icon: <CreditCard size={14} />, color: 'bg-orange-500' },
            { id: 'ledger', label: 'Khata Payment', amount: distribution.ledger, percent: total > 0 ? (distribution.ledger / total) * 100 : 0, icon: <BookOpen size={14} />, color: 'bg-blue-500' },
        ];
    }, [effectiveOrders, snapshots]);

    const deliveryMethodStats = useMemo(() => {
        const distribution: Record<string, { count: number, revenue: number }> = {
            dine_in: { count: 0, revenue: 0 },
            delivery: { count: 0, revenue: 0 },
            pickup: { count: 0, revenue: 0 },
            kiosk: { count: 0, revenue: 0 }
        };

        const normalizeMethod = (m: string) => {
            const method = m.toLowerCase();
            return method.includes('dine') ? 'dine_in' :
                method.includes('delivery') ? 'delivery' :
                    (method.includes('pickup') || method.includes('takeaway')) ? 'pickup' : 'kiosk';
        };

        // 1. Raw Orders
        effectiveOrders.forEach(o => {
            const isAccounted = o.status === 'completed' || (o.paymentStatus === 'paid' && !['cancelled', 'rejected', 'returned'].includes((o.status || '').toLowerCase()));
            if (!isAccounted) return;
            const key = normalizeMethod(o.deliveryMethod || 'pickup');

            if (distribution[key]) {
                distribution[key].count++;
                distribution[key].revenue += (o.total || 0);
            }
        });

        // 2. Snapshots
        snapshots.forEach(s => {
            const counts = s.breakdowns?.method || {};
            const revs = s.breakdowns?.method_revenue || {};

            Object.entries(counts).forEach(([m, count]) => {
                const key = normalizeMethod(m);
                if (distribution[key]) {
                    distribution[key].count += (Number(count) || 0);
                    distribution[key].revenue += (Number(revs[m]) || 0);
                }
            });
        });

        const totalRevenue = Object.values(distribution).reduce((sum, v) => sum + v.revenue, 0);

        return Object.entries(distribution).map(([key, data]) => {
            const labels: any = { dine_in: 'Dine In', delivery: 'Delivery', pickup: 'Pickup / Takeaway', kiosk: 'Kiosk / Web' };
            const colors: any = { dine_in: 'bg-emerald-500', delivery: 'bg-indigo-500', pickup: 'bg-amber-500', kiosk: 'bg-pink-500' };
            const icons: any = { dine_in: <BookOpen size={14} />, delivery: <Package2 size={14} />, pickup: <ShoppingCart size={14} />, kiosk: <Activity size={14} /> };

            return {
                id: key,
                label: labels[key],
                revenue: data.revenue,
                count: data.count,
                percent: totalRevenue > 0 ? (data.revenue / totalRevenue) * 100 : 0,
                color: colors[key],
                icon: icons[key]
            };
        }).sort((a, b) => b.revenue - a.revenue);
    }, [effectiveOrders, snapshots, categories]);

    const stats = useMemo(() => {
        // Raw data from today
        const completedOrders = effectiveOrders.filter(o => !['cancelled', 'rejected', 'returned'].includes((o.status || '').toLowerCase()));
        const completedForFinancials = completedOrders.filter(o =>
            ['paid', 'partial_ledger', 'ledger'].includes((o.paymentStatus || '').toLowerCase()) ||
            (o.paymentMethod || '').toLowerCase() === 'ledger' ||
            (o.paymentMethod || '').toLowerCase() === 'split'
        );

        const todayRevenue = completedForFinancials.reduce((sum, o) => sum + (o.total || 0), 0);
        const todayOrders = effectiveOrders.length; // Attempted (Gross)
        const todayDiscount = completedForFinancials.reduce((sum, o) => sum + (o.discount || 0), 0);

        // Calculate today's profit
        const todayProfit = completedForFinancials.reduce((sum, o) => {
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
        const totalCompletedCount = completedOrders.filter(o => o.status === 'completed').length + histCompletedCount;
        const totalDiscountCount = todayDiscount + histDiscount;

        const avgOrderValue = totalCompletedCount > 0 ? (totalRevenue / totalCompletedCount) : 0;

        return {
            revenue: totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            profit: totalProfit.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            orders: totalOrdersCount.toLocaleString(),
            avgValue: avgOrderValue.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            discounts: totalDiscountCount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
            paymentBreakdown: paymentStats,
            deliveryBreakdown: deliveryMethodStats,
            partnerBreakdown: deliveryPartnerStats
        };
    }, [effectiveOrders, snapshots, paymentStats, deliveryMethodStats, deliveryPartnerStats]);

    const itemsSummary = useMemo(() => {
        const counts: Record<string, any> = {};

        // 1. Process Raw Orders (Today)
        effectiveOrders.forEach(order => {
            const status = (order.status || '').toLowerCase();
            const payStatus = (order.paymentStatus || '').toLowerCase();
            const isAccounted = status === 'completed' || (['paid', 'partial_ledger', 'ledger'].includes(payStatus) && !['cancelled', 'rejected', 'returned'].includes(status));
            if (!isAccounted) return;
            const processItem = (item: any, parentQty: number = 1, isRecursive: boolean = false, parentKey?: string) => {
                const qty = (item.quantity || 1) * parentQty;

                const itemRevenue = isRecursive ? (item.price || 0) * qty : (item.price || 0) * (item.quantity || 1);
                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                const itemCost = isRecursive ? cp * qty : cp * (item.quantity || 1);

                const variantId = item.selectedVariant?.id || item.variantId || '';
                const key = variantId ? `${item.id || item.productId}-${variantId}` : (item.id || item.productId);

                if (!counts[key]) {
                    const p = products.find(prod => prod.id === (item.id || item.productId));
                    const d = deals.find(deal => deal.id === (item.id || item.productId));
                    const master = p || d;

                    const displayName = item.title || item.name || master?.title || 'Unknown';
                    const isBundle = !isRecursive && (!!(item.subItems || item.selectedSelections) || !!d || !!(p as any)?.isCustomizable);

                    counts[key] = {
                        name: (displayName && !displayName.toLowerCase().includes('undefined')) ? displayName : (master?.title || 'Unknown'),
                        variantLabel: item.selectedVariant?.label || item.variantLabel || '',
                        category: item.category || master?.category || 'General',
                        price: item.price || master?.price || 0,
                        sold: 0,
                        revenue: 0,
                        cost: 0,
                        profit: 0,
                        img: item.imageUrl || item.img || master?.imageUrl || '',
                        isBundle,
                        mix: {} // New: Track sub-item frequency for bundles
                    };
                }

                counts[key].sold += qty;
                counts[key].revenue += itemRevenue;
                counts[key].cost += itemCost;
                counts[key].profit += (itemRevenue - itemCost);

                // Track Mix for Parent
                if (parentKey && counts[parentKey]) {
                    if (!counts[parentKey].mix) counts[parentKey].mix = {};
                    counts[parentKey].mix[key] = (counts[parentKey].mix[key] || 0) + qty;
                }

                // Recursive Processing for Bundles / Customizations
                if (item.subItems && Array.isArray(item.subItems)) {
                    item.subItems.forEach((sub: any) => processItem(sub, qty, true, key));
                }
                if (item.selectedSelections && Array.isArray(item.selectedSelections)) {
                    item.selectedSelections.forEach((sel: any) => processItem(sel, qty, true, key));
                }
            };

            order.items?.forEach((item: any) => processItem(item));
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
                        img: master?.imageUrl || '',
                        isBundle: !!d || !!(p as any)?.isCustomizable
                    };
                }
                counts[cleanId].sold += (data.qty || 0);
                counts[cleanId].revenue += (data.revenue || 0);
                counts[cleanId].cost += (data.cost || 0);
                counts[cleanId].profit += (data.profit || 0);
            });
        });

        const all = Object.values(counts);
        return {
            regular: all.filter(i => !i.isBundle).sort((a, b) => b.sold - a.sold),
            bundles: all.filter(i => i.isBundle).sort((a, b) => b.sold - a.sold),
            rawCounts: counts // Expose for name lookup in UI
        };
    }, [effectiveOrders, snapshots, products, deals]);


    const categoryStats = useMemo(() => {
        const cats: Record<string, { revenue: number, profit: number }> = {};
        let totalRevenue = 0;
        let totalProfit = 0;

        // Today
        effectiveOrders.forEach(order => {
            const status = (order.status || '').toLowerCase();
            const payStatus = (order.paymentStatus || '').toLowerCase();
            const isAccounted = status === 'completed' || (['paid', 'partial_ledger', 'ledger'].includes(payStatus) && !['cancelled', 'rejected', 'returned'].includes(status));
            if (!isAccounted) return;
            const processForCategory = (item: any, parentQty: number = 1, isRecursive: boolean = false) => {
                const cat = item.category || 'General';
                const qty = item.quantity || 1;

                // Financials at top level, or at sub-item if price exists
                const rev = isRecursive ? (item.price || 0) * qty * parentQty : (item.price || 0) * qty;
                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                const cost = isRecursive ? cp * qty * parentQty : cp * qty;
                const profit = rev - cost;

                if (!cats[cat]) cats[cat] = { revenue: 0, profit: 0 };
                cats[cat].revenue += rev;
                cats[cat].profit += profit;
                totalRevenue += rev;
                totalProfit += profit;

                if (item.subItems && Array.isArray(item.subItems)) {
                    item.subItems.forEach((sub: any) => processForCategory(sub, qty * parentQty, true));
                }
                if (item.selectedSelections && Array.isArray(item.selectedSelections)) {
                    item.selectedSelections.forEach((sel: any) => processForCategory(sel, qty * parentQty, true));
                }
            };

            order.items?.forEach((item: any) => processForCategory(item));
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
    }, [effectiveOrders, snapshots, categories]);

    const revenueChartData = useMemo(() => {
        if (loading) return [];

        const now = new Date();
        const dataPoints: any[] = [];
        const isPulseRange = isWithinPulseRange || selectedTimeRange === 'Today';
        const isSingleDate = selectedTimeRange === 'Single Date';

        if (isPulseRange || isSingleDate) {
            let hoursCount = 24;
            let targetDate = now;

            if (isSingleDate) {
                targetDate = new Date(appliedCustomRange.start);
                hoursCount = 24;
            } else if (selectedTimeRange === 'Today') {
                targetDate = now;
                hoursCount = 24;
            } else if (selectedTimeRange === 'Business Date') {
                targetDate = new Date(branchBusinessDate || now);
                hoursCount = 24;
            } else if (selectedTimeRange === 'Current Session') {
                const resetTime = currentResetTimestamp?.toMillis() || (now.getTime() - 12 * 60 * 60 * 1000);
                const diffHours = Math.ceil((now.getTime() - resetTime) / (1000 * 60 * 60));
                hoursCount = Math.min(48, Math.max(12, diffHours + 1));
            } else hoursCount = parseInt(selectedTimeRange.replace('Last ', '').replace(' Hours', '')) || 24;

            const dateToId = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const targetId = dateToId(targetDate);

            // Collect and merge all matching snapshots for this date (handles session versions)
            const matchingSnaps = snapshots.filter(s => s.id.startsWith(targetId));
            let snap: any = null;
            if (matchingSnaps.length === 1) snap = matchingSnaps[0];
            else if (matchingSnaps.length > 1) {
                // Merge multiple sessions into one virtual snapshot for display
                snap = {
                    id: targetId,
                    breakdowns: { hourly: {} },
                    totals: { ...matchingSnaps[0].totals }
                };
                // Sum totals (except unique counts which might be tricky, but revenue/profit sum up)
                matchingSnaps.slice(1).forEach(s => {
                    snap.totals.revenue += (s.totals.revenue || 0);
                    snap.totals.profit += (s.totals.profit || 0);
                    snap.totals.orderCount += (s.totals.orderCount || 0);
                });
                // Merge hourly metrics
                matchingSnaps.forEach(ms => {
                    const hourly = ms.breakdowns?.hourly || {};
                    Object.keys(hourly).forEach(h => {
                        const hInt = parseInt(h);
                        if (!snap.breakdowns.hourly[hInt]) snap.breakdowns.hourly[hInt] = { ...hourly[h] };
                        else {
                            const target = snap.breakdowns.hourly[hInt];
                            const source = hourly[h];
                            Object.keys(source).forEach(key => {
                                if (typeof source[key] === 'number') target[key] = (target[key] || 0) + source[key];
                            });
                        }
                    });
                });
            }

            for (let i = hoursCount - 1; i >= 0; i--) {
                let date;
                if (isSingleDate || selectedTimeRange === 'Today') {
                    date = new Date(targetDate);
                    date.setHours(23 - i, 0, 0, 0);
                } else {
                    date = new Date(now.getTime() - i * 60 * 60 * 1000);
                }
                const hourStr = date.getHours() + ':00';

                let rev = 0, prof = 0, count = 0, cash = 0, online = 0, ledger = 0;
                let dineIn = 0, delivery = 0, takeaway = 0, kiosk = 0;
                let dineInRev = 0, deliveryRev = 0, takeawayRev = 0, kioskRev = 0;
                let paidRev = 0, unpaidRev = 0, webOrdersCount = 0, staffOrdersCount = 0;
                let completedCount = 0, cancelledCount = 0, rejectedCount = 0, disc = 0;
                let srcCloud = 0, srcLocal = 0, srcBoth = 0;
                let pRev_Direct = 0, pRev_Foodpanda = 0, pRev_Others = 0;

                if (isPulseRange) {
                    const hourlyOrders = effectiveOrders.filter(o => {
                        const rawDate = o.createdAt;
                        if (!rawDate) return false;
                        const d = rawDate.toDate ? rawDate.toDate() : (rawDate instanceof Date ? rawDate : new Date(rawDate));

                        // Check if order matches this specific hour bucket
                        const sameHour = d && d.getHours() === date.getHours();
                        const sameDay = d && d.toDateString() === date.toDateString();

                        // In Pulse mode, we show any order from the current session that matches the hour
                        // In Single Date mode, we only show orders from that specific calendar day
                        return sameHour && (isSingleDate ? sameDay : true);
                    });

                    count = hourlyOrders.length;
                    hourlyOrders.forEach(o => {
                        const status = (o.status || 'pending').toLowerCase();
                        const payStatus = (o.paymentStatus || 'unpaid').toLowerCase();
                        const isAccounted = !['cancelled', 'rejected', 'returned'].includes(status);
                        const orderAmt = o.total || 0;

                        const isLedger = (o.paymentMethod || '').toLowerCase() === 'ledger';
                        const isSplit = (o.paymentMethod || '').toLowerCase() === 'split';
                        const isFinanciallyAccounted = ['paid', 'partial_ledger', 'ledger'].includes(payStatus) || isLedger || isSplit;

                        if (isAccounted && isFinanciallyAccounted) {
                            rev += orderAmt;
                            disc += (o.discount || 0);

                            const orderCost = o.items?.reduce((iSum: number, item: any) => {
                                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                                return iSum + (cp * (item.quantity || 1));
                            }, 0) || 0;
                            const netAmount = (o.total || 0) - ((o.tax || 0) + (o.deliveryFee || 0) + (o.packagingCharges || 0));
                            prof += (netAmount - orderCost);

                            // Liquidity (Payment Breakdown) 
                            const method = (o.paymentMethod || 'cash').toLowerCase();
                            if (method === 'split' && o.paymentSplits) {
                                cash += (o.paymentSplits.cash || 0);
                                online += (o.paymentSplits.card || 0);
                                ledger += (o.paymentSplits.ledger || 0);
                            } else {
                                if (method === 'card' || method === 'online') online += orderAmt;
                                else if (method === 'ledger') ledger += orderAmt;
                                else cash += orderAmt;
                            }
                        }

                        if (isAccounted) {
                            if (payStatus === 'paid') paidRev += orderAmt;
                            else unpaidRev += orderAmt;

                            const partner = o.deliveryPartnerName || 'Direct';
                            if (partner === 'Direct') pRev_Direct += orderAmt;
                            else if (partner.toLowerCase().includes('foodpanda')) pRev_Foodpanda += orderAmt;
                            else pRev_Others += orderAmt;
                        }

                        // Count ALL orders for Staff/Web origination metrics (Attempted)
                        const source = (o.source || '').toLowerCase();
                        if (source === 'web-ordering' || status === 'kiosk' || (o.deliveryMethod || '').toLowerCase().includes('kiosk')) {
                            webOrdersCount++;
                        } else {
                            staffOrdersCount++;
                        }

                        const type = (o.deliveryMethod || 'dine-in').toLowerCase();

                        if (status === 'completed') completedCount++;
                        else if (['cancelled', 'rejected', 'returned'].includes(status)) {
                            if (status === 'cancelled') cancelledCount++; else rejectedCount++;
                        }

                        if (type.includes('delivery')) { delivery++; if (isAccounted && isFinanciallyAccounted) deliveryRev += orderAmt; }
                        else if (type.includes('takeaway') || type.includes('pickup')) { takeaway++; if (isAccounted && isFinanciallyAccounted) takeawayRev += orderAmt; }
                        else if (type.includes('kiosk') || type.includes('web')) { kiosk++; if (isAccounted && isFinanciallyAccounted) kioskRev += orderAmt; }
                        else { dineIn++; if (isAccounted && isFinanciallyAccounted) dineInRev += orderAmt; }

                        // Source Breakdown
                        const os = o._source || 'cloud';
                        if (os === 'local') srcLocal++;
                        else if (os === 'both') srcBoth++;
                        else srcCloud++;
                    });
                } else if (isSingleDate) {
                    if (snap) {
                        const hData = snap.breakdowns?.hourly?.[date.getHours()] || {};
                        rev = hData.revenue || 0;
                        prof = hData.profit || 0;
                        count = hData.orders || 0;
                        cash = hData.cash || 0;
                        online = hData.online || 0;
                        ledger = hData.ledger || 0;
                        disc = hData.discount || 0;
                        dineIn = hData.dineIn || 0;
                        delivery = hData.delivery || 0;
                        takeaway = hData.takeaway || 0;
                        kiosk = hData.kiosk || 0;
                        dineInRev = hData.dineInRev || 0;
                        deliveryRev = hData.deliveryRev || 0;
                        takeawayRev = hData.takeawayRev || 0;
                        kioskRev = hData.kioskRev || 0;
                        paidRev = hData.paidRev || 0;
                        unpaidRev = hData.unpaidRev || 0;
                        webOrdersCount = hData.webOrders || 0;
                        staffOrdersCount = hData.staffOrders || 0;
                        completedCount = hData.completedCount || 0;
                        cancelledCount = hData.cancelledCount || 0;
                        rejectedCount = hData.rejectedCount || 0;
                        pRev_Direct = hData.pRev_Direct || 0;
                        pRev_Foodpanda = hData.pRev_Foodpanda || 0;
                        pRev_Others = hData.pRev_Others || 0;

                        // Source from Snapshot Hourly Breakdown
                        const hSrc = hData.source || {};
                        srcCloud = Number(hSrc.cloud) || 0;
                        srcLocal = Number(hSrc.local) || 0;
                        srcBoth = Number(hSrc.both) || 0;
                    } else {
                        // Fallback: calculate hourly stats dynamically from effectiveOrders
                        const hourlyOrders = effectiveOrders.filter(o => {
                            const rawDate = o.createdAt;
                            if (!rawDate) return false;
                            const d = rawDate.toDate ? rawDate.toDate() : (rawDate instanceof Date ? rawDate : new Date(rawDate));
                            return d && d.getHours() === date.getHours();
                        });

                        count = hourlyOrders.length;
                        hourlyOrders.forEach(o => {
                            const status = (o.status || 'pending').toLowerCase();
                            const payStatus = (o.paymentStatus || 'unpaid').toLowerCase();
                            const isAccounted = !['cancelled', 'rejected', 'returned'].includes(status);
                            const orderAmt = o.total || 0;

                            const isLedger = (o.paymentMethod || '').toLowerCase() === 'ledger';
                            const isSplit = (o.paymentMethod || '').toLowerCase() === 'split';
                            const isFinanciallyAccounted = ['paid', 'partial_ledger', 'ledger'].includes(payStatus) || isLedger || isSplit;

                            if (isAccounted && isFinanciallyAccounted) {
                                rev += orderAmt;
                                disc += (o.discount || 0);

                                const orderCost = o.items?.reduce((iSum: number, item: any) => {
                                    const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                                    return iSum + (cp * (item.quantity || 1));
                                }, 0) || 0;
                                const netAmount = (o.total || 0) - ((o.tax || 0) + (o.deliveryFee || 0) + (o.packagingCharges || 0));
                                prof += (netAmount - orderCost);

                                // Liquidity (Payment Breakdown) 
                                const method = (o.paymentMethod || 'cash').toLowerCase();
                                if (method === 'split' && o.paymentSplits) {
                                    cash += (o.paymentSplits.cash || 0);
                                    online += (o.paymentSplits.card || 0);
                                    ledger += (o.paymentSplits.ledger || 0);
                                } else {
                                    if (method === 'card' || method === 'online') online += orderAmt;
                                    else if (method === 'ledger') ledger += orderAmt;
                                    else cash += orderAmt;
                                }
                            }

                            if (isAccounted) {
                                if (payStatus === 'paid') paidRev += orderAmt;
                                else unpaidRev += orderAmt;

                                const partner = o.deliveryPartnerName || 'Direct';
                                if (partner === 'Direct') pRev_Direct += orderAmt;
                                else if (partner.toLowerCase().includes('foodpanda')) pRev_Foodpanda += orderAmt;
                                else pRev_Others += orderAmt;
                            }

                            const source = (o.source || '').toLowerCase();
                            if (source === 'web-ordering' || status === 'kiosk' || (o.deliveryMethod || '').toLowerCase().includes('kiosk')) {
                                webOrdersCount++;
                            } else {
                                staffOrdersCount++;
                            }

                            const type = (o.deliveryMethod || 'dine-in').toLowerCase();

                            if (status === 'completed') completedCount++;
                            else if (['cancelled', 'rejected', 'returned'].includes(status)) {
                                if (status === 'cancelled') cancelledCount++; else rejectedCount++;
                            }

                            if (type.includes('delivery')) { delivery++; if (isAccounted && isFinanciallyAccounted) deliveryRev += orderAmt; }
                            else if (type.includes('takeaway') || type.includes('pickup')) { takeaway++; if (isAccounted && isFinanciallyAccounted) takeawayRev += orderAmt; }
                            else if (type.includes('kiosk') || type.includes('web')) { kiosk++; if (isAccounted && isFinanciallyAccounted) kioskRev += orderAmt; }
                            else { dineIn++; if (isAccounted && isFinanciallyAccounted) dineInRev += orderAmt; }

                            const os = o._source || 'cloud';
                            if (os === 'local') srcLocal++;
                            else if (os === 'both') srcBoth++;
                            else srcCloud++;
                        });
                    }
                }

                dataPoints.push({
                    label: hourStr,
                    revenue: Math.round(rev),
                    profit: Math.round(prof),
                    orders: count,
                    cash: Math.round(cash),
                    online: Math.round(online),
                    ledger: Math.round(ledger),
                    discount: Math.round(disc),
                    dineIn, delivery, takeaway, kiosk,
                    dineInRev: Math.round(dineInRev),
                    deliveryRev: Math.round(deliveryRev),
                    takeawayRev: Math.round(takeawayRev),
                    kioskRev: Math.round(kioskRev),
                    paidRev: Math.round(paidRev),
                    unpaidRev: Math.round(unpaidRev),
                    webOrders: webOrdersCount,
                    staffOrders: staffOrdersCount,
                    completedCount,
                    cancelledCount,
                    rejectedCount,
                    srcCloud,
                    srcLocal,
                    srcBoth,
                    pRev_Direct: Math.round(pRev_Direct),
                    pRev_Foodpanda: Math.round(pRev_Foodpanda),
                    pRev_Others: Math.round(pRev_Others),
                    isActive: i === 0
                });
            }
        } else {
            let daysCount = selectedTimeRange === 'Yesterday' ? 2 :
                selectedTimeRange === 'Today' ? 1 :
                    (selectedTimeRange === 'Last 7 Days' ? 7 :
                        (selectedTimeRange === 'Last 30 Days' ? 30 : 90));

            if (selectedTimeRange === 'Custom Range') {
                const s = new Date(appliedCustomRange.start);
                const e = new Date(appliedCustomRange.end);
                daysCount = Math.max(1, Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
            }

            for (let i = daysCount - 1; i >= 0; i--) {
                const date = new Date(now);
                if (selectedTimeRange === 'Custom Range') {
                    date.setTime(new Date(appliedCustomRange.end).getTime() - i * 86400000);
                } else {
                    date.setDate(date.getDate() - i);
                }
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
                let kiosk = 0;
                let dineInRev = 0;
                let deliveryRev = 0;
                let takeawayRev = 0;
                let kioskRev = 0;
                let paidRev = 0;
                let unpaidRev = 0;
                let webOrdersCount = 0;
                let staffOrdersCount = 0;
                let completedCount = 0;
                let cancelledCount = 0;
                let rejectedCount = 0;
                let count = 0;
                let disc = 0;
                let srcCloud = 0;
                let srcLocal = 0;
                let srcBoth = 0;
                let pRev_Direct = 0;
                let pRev_Foodpanda = 0;
                let pRev_Others = 0;

                if (i === 0) {
                    effectiveOrders.forEach(o => {
                        const type = (o.deliveryMethod || 'dine-in').toLowerCase();
                        const orderAmt = o.total || 0;
                        const isAccounted = o.status === 'completed' || (['paid', 'partial_ledger', 'ledger'].includes((o.paymentStatus || '').toLowerCase()) && !['cancelled', 'rejected', 'returned'].includes((o.status || '').toLowerCase()));
                        const isWeb = type.includes('kiosk') || type.includes('web');

                        if (isWeb) webOrdersCount++;
                        else staffOrdersCount++;

                        const status = (o.status || '').toLowerCase();
                        if (status === 'completed') completedCount++;
                        else if (['cancelled', 'rejected', 'returned'].includes(status)) {
                            if (status === 'cancelled') cancelledCount++;
                            else rejectedCount++;
                        }

                        if (!['cancelled', 'rejected', 'returned'].includes((o.status || '').toLowerCase())) {
                            if (['paid', 'partial_ledger', 'ledger'].includes((o.paymentStatus || '').toLowerCase())) paidRev += orderAmt;
                            else unpaidRev += orderAmt;
                        }

                        const partner = o.deliveryPartnerName || 'Direct';
                        if (isAccounted) {
                            if (partner === 'Direct') pRev_Direct += orderAmt;
                            else if (partner.toLowerCase().includes('foodpanda')) pRev_Foodpanda += orderAmt;
                            else pRev_Others += orderAmt;
                        }

                        if (isAccounted) {
                            rev += orderAmt;
                            disc += (o.discount || 0);
                            count++; // Increment count for accounted orders or total? Original logic was effectiveOrders.length

                            // Profit calculation
                            const orderCost = o.items?.reduce((iSum: number, item: any) => {
                                const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                                return iSum + (cp * (item.quantity || 1));
                            }, 0) || 0;
                            const netAmount = (o.total || 0) - ((o.tax || 0) + (o.deliveryFee || 0) + (o.packagingCharges || 0));
                            prof += (netAmount - orderCost);

                            // Payments
                            const method = (o.paymentMethod || 'cash').toLowerCase();
                            if (method === 'split' && o.paymentSplits) {
                                cash += (o.paymentSplits.cash || 0);
                                online += (o.paymentSplits.card || 0);
                                ledger += (o.paymentSplits.ledger || 0);
                            } else {
                                if (method === 'card' || method === 'online') online += orderAmt;
                                else if (method === 'ledger') ledger += orderAmt;
                                else cash += orderAmt;
                            }
                        }

                        if (type.includes('delivery')) {
                            delivery++;
                            if (isAccounted) deliveryRev += orderAmt;
                        } else if (type.includes('takeaway') || type.includes('pickup')) {
                            takeaway++;
                            if (isAccounted) takeawayRev += orderAmt;
                        } else if (type.includes('kiosk') || type.includes('web')) {
                            kiosk++;
                            if (isAccounted) kioskRev += orderAmt;
                        } else {
                            dineIn++;
                            if (isAccounted) dineInRev += orderAmt;
                        }

                        // Source Breakdown
                        const os = o._source || 'cloud';
                        if (os === 'local') srcLocal++;
                        else if (os === 'both') srcBoth++;
                        else srcCloud++;
                    });
                    // Total count for the day might be more accurate as effectiveOrders.length if we want all orders
                    count = effectiveOrders.length;
                } else {
                    const snap = snapshots.find(s => s.id === dateId);
                    if (snap) {
                        rev = snap.totals?.revenue || 0;
                        prof = snap.totals?.profit || 0;
                        count = snap.totals?.orderCount || 0;

                        const snapPayments = snap.breakdowns?.payment_revenue || snap.insights?.payments || {};
                        cash = snapPayments.cash || 0;
                        online = snapPayments.card || snapPayments.online || 0;
                        ledger = snapPayments.ledger || 0;
                        disc = snap.totals?.discount || 0;

                        paidRev = (snapPayments.cash || 0) + (snapPayments.card || snapPayments.online || 0);
                        unpaidRev = snapPayments.ledger || 0;

                        const snapBreakdown = snap.breakdowns?.method || snap.breakdowns?.deliveryMethod || {};
                        const snapRevBreakdown = snap.breakdowns?.method_revenue || {};

                        Object.entries(snapBreakdown).forEach(([m, c]) => {
                            const method = m.toLowerCase();
                            const mRev = Number(snapRevBreakdown[m] || 0);
                            const isWeb = method.includes('kiosk') || method.includes('web');

                            if (isWeb) webOrdersCount += Number(c) || 0;
                            else staffOrdersCount += Number(c) || 0;

                            if (method.includes('delivery')) {
                                delivery += Number(c) || 0;
                                deliveryRev += mRev;
                            } else if (method.includes('takeaway') || method.includes('pickup')) {
                                takeaway += Number(c) || 0;
                                takeawayRev += mRev;
                            } else if (method.includes('kiosk') || method.includes('web')) {
                                kiosk += Number(c) || 0;
                                kioskRev += mRev;
                            } else {
                                dineIn += Number(c) || 0;
                                dineInRev += mRev;
                            }
                        });

                        // Status from snapshot
                        const snapStatus = snap.breakdowns?.status || {};
                        completedCount = Number(snapStatus.completed) || 0;
                        cancelledCount = Number(snapStatus.cancelled) || 0;
                        rejectedCount = (Number(snapStatus.rejected) || 0) + (Number(snapStatus.returned) || 0);

                        // Source from snapshot
                        const snapSource = snap.breakdowns?.source || {};
                        srcCloud = Number(snapSource.cloud) || 0;
                        srcLocal = Number(snapSource.local) || 0;
                        srcBoth = Number(snapSource.both) || 0;

                        const snapPartnerRev = snap.breakdowns?.partner_revenue || {};
                        pRev_Direct = snapPartnerRev.Direct || 0;
                        pRev_Foodpanda = snapPartnerRev.Foodpanda || snapPartnerRev.foodpanda || 0;
                        pRev_Others = Object.entries(snapPartnerRev).reduce((sum, [p, v]) => {
                            if (p === 'Direct' || p.toLowerCase().includes('foodpanda')) return sum;
                            return sum + (Number(v) || 0);
                        }, 0);
                    } else {
                        // Fallback: Calculate from live orders for this specific date
                        const dayOrders = (isWithinPulseRange ? storeOrders : orders).filter(o => {
                            const rawDate = o.createdAt;
                            if (!rawDate) return false;
                            const d = rawDate.toDate ? rawDate.toDate() : (rawDate instanceof Date ? rawDate : new Date(rawDate));
                            const orderDateId = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                            return o.businessDate === dateId || orderDateId === dateId;
                        });

                        dayOrders.forEach(o => {
                            const type = (o.deliveryMethod || 'dine-in').toLowerCase();
                            const orderAmt = o.total || 0;
                            const isAccounted = o.status === 'completed' || (['paid', 'partial_ledger', 'ledger'].includes((o.paymentStatus || '').toLowerCase()) && !['cancelled', 'rejected', 'returned'].includes((o.status || '').toLowerCase()));
                            const isWeb = type.includes('kiosk') || type.includes('web');

                            if (isWeb) webOrdersCount++;
                            else staffOrdersCount++;

                            const status = (o.status || '').toLowerCase();
                            if (status === 'completed') completedCount++;
                            else if (['cancelled', 'rejected', 'returned'].includes(status)) {
                                if (status === 'cancelled') cancelledCount++;
                                else rejectedCount++;
                            }

                            if (!['cancelled', 'rejected', 'returned'].includes((o.status || '').toLowerCase())) {
                                if (['paid', 'partial_ledger', 'ledger'].includes((o.paymentStatus || '').toLowerCase())) paidRev += orderAmt;
                                else unpaidRev += orderAmt;
                            }

                            const partner = o.deliveryPartnerName || 'Direct';
                            if (isAccounted) {
                                if (partner === 'Direct') pRev_Direct += orderAmt;
                                else if (partner.toLowerCase().includes('foodpanda')) pRev_Foodpanda += orderAmt;
                                else pRev_Others += orderAmt;
                            }

                            if (isAccounted) {
                                rev += orderAmt;
                                disc += (o.discount || 0);
                                count++;

                                // Profit calculation
                                const orderCost = o.items?.reduce((iSum: number, item: any) => {
                                    const cp = item.selectedVariant?.costPrice || item.costPrice || 0;
                                    return iSum + (cp * (item.quantity || 1));
                                }, 0) || 0;
                                const netAmount = (o.total || 0) - ((o.tax || 0) + (o.deliveryFee || 0) + (o.packagingCharges || 0));
                                prof += (netAmount - orderCost);

                                // Payments
                                const method = (o.paymentMethod || 'cash').toLowerCase();
                                if (method === 'split' && o.paymentSplits) {
                                    cash += (o.paymentSplits.cash || 0);
                                    online += (o.paymentSplits.card || 0);
                                    ledger += (o.paymentSplits.ledger || 0);
                                } else {
                                    if (method === 'card' || method === 'online') online += orderAmt;
                                    else if (method === 'ledger') ledger += orderAmt;
                                    else cash += orderAmt;
                                }
                            }

                            if (type.includes('delivery')) {
                                delivery++;
                                if (isAccounted) deliveryRev += orderAmt;
                            } else if (type.includes('takeaway') || type.includes('pickup')) {
                                takeaway++;
                                if (isAccounted) takeawayRev += orderAmt;
                            } else if (type.includes('kiosk') || type.includes('web')) {
                                kiosk++;
                                if (isAccounted) kioskRev += orderAmt;
                            } else {
                                dineIn++;
                                if (isAccounted) dineInRev += orderAmt;
                            }

                            // Source Breakdown
                            const os = o._source || 'cloud';
                            if (os === 'local') srcLocal++;
                            else if (os === 'both') srcBoth++;
                            else srcCloud++;
                        });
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
                    kiosk,
                    dineInRev: Math.round(dineInRev),
                    deliveryRev: Math.round(deliveryRev),
                    takeawayRev: Math.round(takeawayRev),
                    kioskRev: Math.round(kioskRev),
                    paidRev: Math.round(paidRev),
                    unpaidRev: Math.round(unpaidRev),
                    webOrders: webOrdersCount,
                    staffOrders: staffOrdersCount,
                    completedCount,
                    cancelledCount,
                    rejectedCount,
                    srcCloud,
                    srcLocal,
                    srcBoth,
                    pRev_Direct: Math.round(pRev_Direct),
                    pRev_Foodpanda: Math.round(pRev_Foodpanda),
                    pRev_Others: Math.round(pRev_Others),
                    isActive: i === 0
                });
            }
        }

        return dataPoints;
    }, [effectiveOrders, snapshots, selectedTimeRange, loading, appliedCustomRange, branchBusinessDate, currentResetTimestamp, storeOrders, orders]);

    const chartTotals = useMemo(() => {
        const totals = {
            revenue: 0, profit: 0, orders: 0, cash: 0, online: 0, ledger: 0,
            completed: 0, cancelled: 0, rejected: 0, paid: 0, unpaid: 0,
            web: 0, staff: 0, discount: 0,
            dineIn: 0, delivery: 0, takeaway: 0, kiosk: 0,
            dineInRev: 0, deliveryRev: 0, takeawayRev: 0, kioskRev: 0,
            srcCloud: 0, srcLocal: 0, srcBoth: 0
        };

        revenueChartData.forEach(dp => {
            totals.revenue += dp.revenue || 0;
            totals.profit += dp.profit || 0;
            totals.orders += dp.orders || 0;
            totals.cash += dp.cash || 0;
            totals.online += dp.online || 0;
            totals.ledger += dp.ledger || 0;
            totals.completed += dp.completedCount || 0;
            totals.cancelled += dp.cancelledCount || 0;
            totals.rejected += dp.rejectedCount || 0;
            totals.paid += dp.paidRev || 0;
            totals.unpaid += dp.unpaidRev || 0;
            totals.web += dp.webOrders || 0;
            totals.staff += dp.staffOrders || 0;
            totals.discount += dp.discount || 0;
            totals.dineIn += dp.dineIn || 0;
            totals.delivery += dp.delivery || 0;
            totals.takeaway += dp.takeaway || 0;
            totals.kiosk += dp.kiosk || 0;
            totals.dineInRev += dp.dineInRev || 0;
            totals.deliveryRev += dp.deliveryRev || 0;
            totals.takeawayRev += dp.takeawayRev || 0;
            totals.kioskRev += dp.kioskRev || 0;
            totals.srcCloud += dp.srcCloud || 0;
            totals.srcLocal += dp.srcLocal || 0;
            totals.srcBoth += dp.srcBoth || 0;
        });

        return totals;
    }, [revenueChartData]);

    const activeMetrics = useMemo(() => {
        const t = chartTotals;
        switch (chartView) {
            case 'performance': return [
                { label: 'Range Revenue', value: t.revenue.toLocaleString(), color: 'text-text-main' },
                { label: 'Gross Profit', value: t.profit.toLocaleString(), color: 'text-green-500' },
                { label: 'Avg Margin', value: `${t.revenue > 0 ? ((t.profit / t.revenue) * 100).toFixed(1) : 0}%`, color: 'text-primary' }
            ];
            case 'status': return [
                { label: 'Completed', value: t.completed.toLocaleString(), color: 'text-emerald-500' },
                { label: 'Dropped/Cancelled', value: (t.cancelled + t.rejected).toLocaleString(), color: 'text-red-500' },
                { label: 'Success Rate', value: `${t.orders > 0 ? ((t.completed / t.orders) * 100).toFixed(1) : 0}%`, color: 'text-primary' }
            ];
            case 'liquidity': return [
                { label: 'Physical Cash', value: t.cash.toLocaleString(), color: 'text-emerald-500' },
                { label: 'Digital/Online', value: t.online.toLocaleString(), color: 'text-orange-500' },
                { label: 'Unsettled Ledger', value: t.ledger.toLocaleString(), color: 'text-blue-500' }
            ];
            case 'logistics': return [
                { label: 'Dine-In', value: t.dineIn.toLocaleString(), color: 'text-emerald-500' },
                { label: 'Delivery', value: t.delivery.toLocaleString(), color: 'text-indigo-500' },
                { label: 'Kiosk', value: t.kiosk.toLocaleString(), color: 'text-pink-500' },
                { label: 'Pickup', value: t.takeaway.toLocaleString(), color: 'text-amber-500' }
            ];
            case 'segmentation': return [
                { label: 'Dine-In Revenue', value: t.dineInRev.toLocaleString(), color: 'text-emerald-500' },
                { label: 'Delivery Revenue', value: t.deliveryRev.toLocaleString(), color: 'text-indigo-500' },
                { label: 'Kiosk Revenue', value: t.kioskRev.toLocaleString(), color: 'text-pink-500' },
                { label: 'Pickup Revenue', value: t.takeawayRev.toLocaleString(), color: 'text-amber-500' }
            ];
            case 'settlement': return [
                { label: 'Settled (Paid)', value: t.paid.toLocaleString(), color: 'text-emerald-500' },
                { label: 'Pending (Unpaid)', value: t.unpaid.toLocaleString(), color: 'text-red-500' },
                { label: 'Collection Rate', value: `${(t.paid + t.unpaid) > 0 ? ((t.paid / (t.paid + t.unpaid)) * 100).toFixed(1) : 0}%`, color: 'text-primary' }
            ];
            case 'origination': return [
                { label: 'Web/Kiosk Port', value: t.web.toLocaleString(), color: 'text-cyan-500' },
                { label: 'Direct Staff', value: t.staff.toLocaleString(), color: 'text-purple-500' },
                { label: 'Web %', value: `${t.orders > 0 ? ((t.web / t.orders) * 100).toFixed(1) : 0}%`, color: 'text-primary' }
            ];
            case 'source': return [
                { label: 'Cloud Synced', value: (t.srcCloud + t.srcBoth).toLocaleString(), color: 'text-emerald-500' },
                { label: 'Local (Offline)', value: t.srcLocal.toLocaleString(), color: 'text-orange-500' },
                { label: 'Sync Integrity', value: `${t.orders > 0 ? (((t.srcCloud + t.srcBoth) / t.orders) * 100).toFixed(1) : 0}%`, color: 'text-primary' }
            ];
            case 'partner': return [
                { label: 'Partner Revenue', value: (deliveryPartnerStats.reduce((sum, p) => p.label !== 'Direct' ? sum + p.revenue : sum, 0)).toLocaleString(), color: 'text-orange-500' },
                { label: 'Direct Revenue', value: (deliveryPartnerStats.find(p => p.label === 'Direct')?.revenue || 0).toLocaleString(), color: 'text-emerald-500' },
                { label: 'Partner %', value: `${t.revenue > 0 ? ((deliveryPartnerStats.reduce((sum, p) => p.label !== 'Direct' ? sum + p.revenue : sum, 0) / t.revenue) * 100).toFixed(1) : 0}%`, color: 'text-primary' }
            ];
            default: return [
                { label: 'Total Volume', value: t.revenue.toLocaleString(), color: 'text-text-main' },
                { label: 'Order Count', value: t.orders.toLocaleString(), color: 'text-primary' }
            ];
        }
    }, [chartTotals, chartView, deliveryPartnerStats]);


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
                    {selectedTimeRange === 'Custom Range' && (
                        <div className="flex items-center gap-2 bg-dark/40 border border-border-subtle p-1.5 rounded-2xl shadow-xl animate-in fade-in zoom-in duration-300">
                            <div className="flex items-center gap-1 px-2 border-r border-border-subtle/30">
                                <span className="text-[8px] font-black text-text-muted/60 uppercase">From</span>
                                <input
                                    type="date"
                                    value={customRange.start}
                                    onChange={(e) => setCustomRange(prev => ({ ...prev, start: e.target.value }))}
                                    className="bg-transparent border-none text-text-main text-[10px] font-black uppercase outline-none py-1 cursor-pointer"
                                />
                            </div>
                            <div className="flex items-center gap-1 px-2">
                                <span className="text-[8px] font-black text-text-muted/60 uppercase">To</span>
                                <input
                                    type="date"
                                    value={customRange.end}
                                    onChange={(e) => setCustomRange(prev => ({ ...prev, end: e.target.value }))}
                                    className="bg-transparent border-none text-text-main text-[10px] font-black uppercase outline-none py-1 cursor-pointer"
                                />
                            </div>
                            <button
                                onClick={() => setAppliedCustomRange({ ...customRange })}
                                className="bg-primary hover:bg-primary-light text-black px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 flex items-center gap-2"
                            >
                                <LucideLineChart size={12} />
                                Search
                            </button>
                        </div>
                    )}
                    {selectedTimeRange === 'Single Date' && (
                        <div className="flex items-center gap-2 bg-dark/40 border border-border-subtle p-1.5 rounded-2xl shadow-xl animate-in fade-in zoom-in duration-300">
                            <div className="flex items-center gap-1 px-4">
                                <span className="text-[8px] font-black text-text-muted/60 uppercase mr-2">Target Date</span>
                                <input
                                    type="date"
                                    value={customRange.start}
                                    onChange={(e) => setCustomRange(prev => ({ ...prev, start: e.target.value, end: e.target.value }))}
                                    className="bg-transparent border-none text-text-main text-[10px] font-black uppercase outline-none py-1 cursor-pointer"
                                />
                            </div>
                            <button
                                onClick={() => setAppliedCustomRange({ ...customRange, end: customRange.start })}
                                className="bg-primary hover:bg-primary-light text-black px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 flex items-center gap-2"
                            >
                                <LucideLineChart size={12} />
                                Search
                            </button>
                        </div>
                    )}
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setIsPrintModalOpen(true)}
                            className="bg-primary hover:bg-primary-light text-black px-5 py-3 rounded-2xl text-[10px] md:text-xs font-black uppercase tracking-[0.1em] transition-all active:scale-95 flex items-center gap-2 shadow-xl cursor-pointer"
                            title="Print Daily Sales Summary (Z-Report)"
                        >
                            <Printer size={16} />
                            Print
                        </button>

                        <div className="relative w-full sm:w-56">
                            <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-primary text-lg z-10" size={18} />
                            <select
                                value={selectedTimeRange}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setSelectedTimeRange(val);
                                    if (val === 'Business Date') setPulseHours(-1);
                                    else if (val === 'Current Session') setPulseHours(0);
                                    else if (val === 'Last 24 Hours') setPulseHours(24);
                                }}
                                className="appearance-none w-full bg-dark/40 border border-border-subtle text-text-main text-[10px] md:text-xs font-black uppercase tracking-[0.2em] rounded-2xl pl-12 pr-10 py-3 focus:ring-1 focus:ring-primary/50 outline-none cursor-pointer transition-all shadow-xl"
                            >
                                {['Business Date', 'Current Session', 'Last 24 Hours', 'Last 7 Days', 'Last 30 Days', 'Single Date', 'Custom Range'].map(range => (
                                    <option key={range} value={range} className="bg-surface">{range}</option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none text-lg opacity-50" size={18} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Hyper-responsive Stat Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-4">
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
                    label="Attempted Orders"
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
            </div>

            {/* Performance Visualizations */}
            <div className="flex flex-col gap-5">
                {/* Revenue Momentum Chart - Full Width */}
                <div className="bg-surface border border-border-subtle rounded-[1.8rem] md:rounded-[2.2rem] p-4 md:p-8 flex flex-col shadow-2xl relative overflow-hidden">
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
                                <option value="segmentation">Distribution (Revenue)</option>
                                <option value="settlement">Settlement (Paid vs Unpaid)</option>
                                <option value="origination">Origination (Web vs Staff)</option>
                                <option value="status">Status (Progress Analysis)</option>
                                <option value="source">Source Integrity (Local vs Cloud)</option>
                                <option value="partner">Partner Contribution (Revenue)</option>
                            </select>
                            <div className="relative">
                                <button
                                    onClick={() => setShowLegend(!showLegend)}
                                    className={`size-8 md:size-10 rounded-xl flex items-center justify-center transition-all shadow-lg active:scale-90 border cursor-pointer ${showLegend ? 'bg-primary text-black border-primary' : 'bg-dark/20 text-text-muted border-border-subtle hover:text-primary hover:border-primary/30'}`}
                                >
                                    <HelpCircle size={18} />
                                </button>

                                {showLegend && (
                                    <div className="absolute right-0 top-12 min-w-[180px] bg-surface/90 backdrop-blur-2xl border border-border-subtle p-5 rounded-[1.8rem] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] z-[100] animate-in fade-in slide-in-from-top-4 duration-300">
                                        <div className="flex flex-col gap-4">
                                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-text-muted border-b border-border-subtle/50 pb-3">Legend Key</p>
                                            {chartView === 'performance' && (
                                                <div className="space-y-4">
                                                    <LegendItem color="bg-amber-500" label="Revenue" />
                                                    <LegendItem color="bg-green-500" label="Profit" />
                                                    <LegendItem color="bg-primary/40" label="Discount" />
                                                </div>
                                            )}
                                            {chartView === 'liquidity' && (
                                                <div className="space-y-4">
                                                    <LegendItem color="bg-green-500" label="Cash" />
                                                    <LegendItem color="bg-orange-500" label="Online" />
                                                    <LegendItem color="bg-blue-500" label="Khata" />
                                                </div>
                                            )}
                                            {chartView === 'logistics' && (
                                                <div className="space-y-4">
                                                    <LegendItem color="bg-emerald-500" label="Dining" />
                                                    <LegendItem color="bg-indigo-500" label="Delivery" />
                                                    <LegendItem color="bg-pink-500" label="Kiosk" />
                                                    <LegendItem color="bg-amber-500" label="Pickup" />
                                                </div>
                                            )}
                                            {chartView === 'segmentation' && (
                                                <div className="space-y-4">
                                                    <LegendItem color="bg-emerald-500" label="Dining Rev" />
                                                    <LegendItem color="bg-indigo-500" label="Delivery Rev" />
                                                    <LegendItem color="bg-pink-500" label="Kiosk Rev" />
                                                    <LegendItem color="bg-orange-500" label="Pickup Rev" />
                                                </div>
                                            )}
                                            {chartView === 'settlement' && (
                                                <div className="space-y-4">
                                                    <LegendItem color="bg-emerald-500" label="Paid Revenue" />
                                                    <LegendItem color="bg-red-500" label="Unpaid/Pending" />
                                                </div>
                                            )}
                                            {chartView === 'origination' && (
                                                <div className="space-y-4">
                                                    <LegendItem color="bg-cyan-500" label="Web Portal" />
                                                    <LegendItem color="bg-purple-500" label="Staff Entry" />
                                                </div>
                                            )}
                                            {chartView === 'status' && (
                                                <div className="space-y-4">
                                                    <LegendItem color="bg-emerald-500" label="Completed" />
                                                    <LegendItem color="bg-red-500" label="Cancelled" />
                                                    <LegendItem color="bg-orange-500" label="Rejected/Returned" />
                                                </div>
                                            )}
                                            {chartView === 'source' && (
                                                <div className="space-y-4">
                                                    <LegendItem color="bg-emerald-500" label="Synced (Confirmed)" />
                                                    <LegendItem color="bg-blue-500" label="Cloud Original" />
                                                    <LegendItem color="bg-orange-500" label="Offline Captured" />
                                                </div>
                                            )}
                                            {chartView === 'partner' && (
                                                <div className="space-y-4">
                                                    <LegendItem color="bg-emerald-500" label="Direct Sales" />
                                                    <LegendItem color="bg-orange-500" label="Partner Sales" />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Range Summary Ticker */}
                    <div className="flex flex-wrap items-center gap-x-12 gap-y-4 mb-10 px-2 relative z-10 animate-in fade-in slide-in-from-left-4 duration-700 border-l-2 border-primary/20 ml-1">
                        {activeMetrics.map((metric, idx) => (
                            <div key={idx} className="flex flex-col group cursor-default">
                                <span className="text-[9px] md:text-[10px] font-black uppercase tracking-[0.2em] text-text-muted/60 group-hover:text-primary/60 transition-colors">
                                    {metric.label}
                                </span>
                                <span className={`text-sm md:text-xl font-black tracking-tight ${metric.color}`}>
                                    {metric.value}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="h-[300px] md:h-[400px] w-full relative z-10">
                        {selectedTimeRange === 'Single Date' && !loading && snapshots.length === 0 && (
                            <div className="absolute inset-0 z-[100] flex items-center justify-center bg-surface/60 backdrop-blur-md rounded-[2.5rem]">
                                <div className="flex flex-col items-center gap-4 p-10 bg-dark/80 border border-primary/20 rounded-3xl shadow-2xl animate-in fade-in zoom-in duration-500">
                                    <Calendar className="text-primary animate-pulse" size={48} />
                                    <div className="text-center">
                                        <h4 className="text-text-main font-black text-lg uppercase tracking-tight">Report Unavailable</h4>
                                        <p className="text-text-muted text-[10px] font-bold uppercase tracking-widest mt-1 px-4">No vault data found for {appliedCustomRange.start}</p>
                                        <p className="text-text-muted/60 text-[8px] mt-4 uppercase font-bold tracking-widest">Recalculate in Settings if needed</p>
                                    </div>
                                </div>
                            </div>
                        )}
                        <RevenueLineChart data={revenueChartData} mode={chartView} />
                    </div>
                </div>

                {/* Second Row: Market Segment & Bundle Metrics */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    {/* Category Saturation (Span 1) */}
                    <div className="bg-surface border border-border-subtle rounded-[1.8rem] md:rounded-[2.2rem] p-4 md:p-8 flex flex-col shadow-2xl relative overflow-hidden">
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
                    </div>

                    <div className="lg:col-span-2 bg-surface border border-border-subtle rounded-[1.8rem] md:rounded-[2.2rem] p-4 md:p-8 flex flex-col shadow-2xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 size-64 bg-secondary/5 blur-[100px] -mr-32 -mt-32"></div>
                        <h3 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight mb-6 md:mb-8 relative z-10">Bundle Dynamics</h3>
                        <div className="flex-1 flex flex-col gap-6 relative z-10 overflow-y-auto max-h-[400px] pr-2 custom-scrollbar">
                            {itemsSummary.bundles.length > 0 ? itemsSummary.bundles.map((bundle: any) => (
                                <div key={bundle.name} className="flex items-center gap-5 group/bundle">
                                    <div className="size-12 rounded-[1.2rem] bg-dark/40 border border-border-subtle shrink-0 overflow-hidden relative group-hover/bundle:border-secondary/30 transition-all">
                                        <img src={bundle.img} className="size-full object-cover grayscale-[0.5] group-hover/bundle:grayscale-0 transition-all" alt="" />
                                    </div>
                                    <div className="flex-1">
                                        <CategoryProgress
                                            label={bundle.name}
                                            percent={(bundle.sold / itemsSummary.bundles[0].sold) * 100}
                                            color="secondary"
                                        />
                                        <p className="text-[8px] font-black text-secondary/60 uppercase tracking-widest mt-1">
                                            {bundle.sold} Units Sold
                                        </p>
                                    </div>
                                </div>
                            )) : (
                                <div className="h-full py-20 flex flex-col items-center justify-center opacity-40">
                                    <Boxes className="text-text-muted mb-4 opacity-20" size={64} />
                                    <p className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted">No Bundle Data</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Partner Insights Section */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="bg-surface border border-border-subtle rounded-[1.8rem] md:rounded-[2.2rem] p-4 md:p-8 flex flex-col shadow-2xl relative overflow-hidden">
                        <div className="absolute top-0 left-0 size-64 bg-orange-500/5 blur-[100px] -ml-32 -mt-32"></div>
                        <div className="flex items-center justify-between mb-8 relative z-10">
                            <div>
                                <h3 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Partner Insights</h3>
                                <p className="text-[9px] md:text-xs text-text-muted font-bold uppercase tracking-widest mt-1">Delivery partner performance breakdown</p>
                            </div>
                            <div className="size-12 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-500">
                                <Package2 size={24} />
                            </div>
                        </div>

                        <div className="flex-1 flex flex-col gap-8 relative z-10">
                            {deliveryPartnerStats.length > 0 ? deliveryPartnerStats.map((partner) => (
                                <div key={partner.label} className="group/partner">
                                    <div className="flex justify-between items-end mb-3">
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black text-text-main uppercase tracking-[0.2em]">{partner.label}</span>
                                            <span className="text-[8px] font-bold text-text-muted/60 uppercase tracking-widest">{partner.count} Orders</span>
                                        </div>
                                        <div className="flex flex-col items-end">
                                            <span className="text-xs font-black text-text-main tracking-tighter">{partner.revenue.toLocaleString()}</span>
                                            <span className={`text-[8px] font-black tracking-widest ${partner.percent > 0 ? 'text-primary' : 'text-text-muted'}`}>{partner.percent.toFixed(1)}% Yield</span>
                                        </div>
                                    </div>
                                    <div className="w-full h-2.5 bg-dark/40 border border-border-subtle rounded-full overflow-hidden p-[2px]">
                                        <div
                                            className={`h-full rounded-full transition-all duration-1000 ease-out ${partner.label === 'Direct' ? 'bg-emerald-500' : 'bg-orange-500'} shadow-[0_0_15px_rgba(249,115,22,0.2)]`}
                                            style={{ width: `${partner.percent}%` }}
                                        >
                                            <div className="w-full h-full bg-gradient-to-r from-transparent to-white/10"></div>
                                        </div>
                                    </div>
                                </div>
                            )) : (
                                <div className="flex flex-col items-center justify-center py-10 opacity-30">
                                    <Package2 size={48} className="text-text-muted mb-4" />
                                    <p className="text-[10px] font-black uppercase tracking-widest">No Partner Data Detected</p>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="bg-surface border border-border-subtle rounded-[1.8rem] md:rounded-[2.2rem] p-4 md:p-8 flex flex-col shadow-2xl relative overflow-hidden">
                        <div className="absolute bottom-0 right-0 size-64 bg-green-500/5 blur-[100px] -mr-32 -mb-32"></div>
                        <div className="flex items-center justify-between mb-8 relative z-10">
                            <div>
                                <h3 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Yield Efficiency</h3>
                                <p className="text-[9px] md:text-xs text-text-muted font-bold uppercase tracking-widest mt-1">Net profit contribution by source</p>
                            </div>
                            <div className="size-12 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-500">
                                <TrendingUp size={24} />
                            </div>
                        </div>

                        <div className="flex-1 flex flex-col justify-center gap-6 relative z-10">
                            {deliveryPartnerStats.length > 0 ? deliveryPartnerStats.slice(0, 4).map((partner) => (
                                <div key={partner.label} className="p-4 rounded-2xl bg-dark/20 border border-border-subtle/50 flex items-center justify-between hover:border-primary/20 transition-all">
                                    <div className="flex items-center gap-4">
                                        <div className={`size-10 rounded-xl flex items-center justify-center ${partner.label === 'Direct' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-orange-500/10 text-orange-500'}`}>
                                            <ShoppingCart size={18} />
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-text-main uppercase tracking-widest">{partner.label}</p>
                                            <p className="text-[8px] font-bold text-text-muted/60 uppercase tracking-widest">Net Profit: {partner.profit.toLocaleString()}</p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className={`text-sm font-black tracking-tight ${partner.profit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                            {partner.revenue > 0 ? ((partner.profit / partner.revenue) * 100).toFixed(1) : 0}%
                                        </p>
                                        <p className="text-[7px] font-black text-text-muted/40 uppercase tracking-widest">Margin</p>
                                    </div>
                                </div>
                            )) : (
                                <div className="text-center py-10 opacity-30 grayscale">
                                    <TrendingUp size={48} className="text-text-muted mx-auto mb-4" />
                                    <p className="text-[10px] font-black uppercase tracking-widest">Efficiency metrics unavailable</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* High-Velocity Assets (Items) */}
                <div className="lg:col-span-3 bg-surface border border-border-subtle rounded-[2rem] md:rounded-[2.5rem] flex flex-col overflow-hidden shadow-2xl">
                    <div className="p-6 md:p-8 border-b border-border-subtle flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-dark/20">
                        <div className="flex items-center gap-3">
                            <div className="size-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                                <Package2 className="text-primary text-sm font-black" size={16} />
                            </div>
                            <h3 className="text-lg font-black text-text-main uppercase tracking-tight">
                                {showFullPortfolio ? `Full Asset Portfolio (${itemsSummary.regular.length})` : 'Top Performance Assets'}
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
                                {itemsSummary.regular.slice(0, showFullPortfolio ? undefined : 8).map((item: any) => (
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
                                {itemsSummary.regular.length === 0 && (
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
                        {itemsSummary.regular.slice(0, showFullPortfolio ? undefined : 8).map((item: any) => (
                            <div key={item.id || item.name} className="p-5 flex items-center gap-4 hover:bg-surface-light transition-colors">
                                <div className="size-14 rounded-[1.2rem] bg-dark/40 border border-border-subtle shrink-0 overflow-hidden">
                                    <img src={item.img} alt={item.name} className="size-full object-cover grayscale-[0.2] hover:grayscale-0 transition-all" />
                                </div>
                                <div className="flex-1 min-w-0 overflow-hidden">
                                    <p className="text-text-main font-black text-sm uppercase truncate tracking-tight flex items-center gap-2" title={`${item.name} ${item.variantLabel ? `[${item.variantLabel}]` : ''}`}>
                                        {item.name}
                                        {item.variantLabel && <span className="text-primary text-[10px] opacity-80 bg-primary/10 px-1.5 py-0.5 rounded border border-primary/10">[{item.variantLabel}]</span>}
                                    </p>
                                    <p className="text-text-muted text-[8px] font-black uppercase tracking-widest mt-0.5 truncate bg-dark/20 px-2 py-0.5 rounded w-fit border border-border-subtle">{item.category}</p>
                                    <div className="flex flex-col gap-2 mt-3">
                                        <div className="flex items-center justify-between">
                                            <div className="flex flex-col">
                                                <span className="text-text-muted text-[7px] uppercase font-black tracking-widest leading-none">Yield (Revenue)</span>
                                                <span className="text-primary font-black text-xs tracking-tight">{item.revenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                            </div>
                                            <div className="flex flex-col items-end">
                                                <span className="text-text-muted text-[7px] uppercase font-black tracking-widest leading-none">Efficiency (Profit)</span>
                                                <span className={`font-black text-xs tracking-tight ${item.profit >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                                    {item.profit >= 0 ? '+' : ''}{item.profit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between pt-2 border-t border-border-subtle/40">
                                            <span className="text-text-muted font-bold text-[8px] uppercase tracking-widest px-2 py-1 bg-dark border border-border-subtle rounded-lg">
                                                {item.sold} Units Moved
                                            </span>
                                            <span className={`text-[8px] font-black uppercase tracking-widest ${item.profit >= 0 ? 'text-green-500/80' : 'text-red-500/80'}`}>
                                                {item.revenue > 0 ? ((item.profit / item.revenue) * 100).toFixed(1) : 0}% Margin
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            {isPrintingSummary && lastSummary && <SalesSummaryReceipt summary={lastSummary} settings={settings} />}
            <PrintSummaryModal
                isOpen={isPrintModalOpen}
                onClose={() => setIsPrintModalOpen(false)}
                onPrint={handlePrint}
                initialConfig={printConfig}
            />
        </div>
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
    const isSecondary = color === 'secondary';

    return (
        <div className="group/prog">
            <div className="flex justify-between items-end mb-3">
                <span className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] group-hover/prog:text-text-main transition-colors">{label}</span>
                <span className={`text-xs font-black tracking-tighter ${isPrimary ? 'text-primary' : isSecondary ? 'text-secondary' : 'text-text-main/60'}`}>{percent.toFixed(2)}%</span>
            </div>
            <div className="w-full h-2.5 bg-dark/40 border border-border-subtle rounded-full overflow-hidden p-[2px]">
                <div
                    className={`h-full rounded-full transition-all duration-1000 ease-out ${isPrimary ? 'bg-primary shadow-[0_0_15px_rgba(212,175,55,0.4)]' : isSecondary ? 'bg-secondary shadow-[0_0_15px_rgba(14,165,233,0.4)]' : 'bg-surface-lighter group-hover/prog:bg-surface-lighter/80'}`}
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
                        <p className="font-black text-text-main text-sm uppercase tracking-tight group-hover:text-primary transition-colors truncate" title={`${name} ${variantLabel ? `[${variantLabel}]` : ''}`}>
                            {name}
                        </p>
                        {variantLabel && (
                            <p className="text-[10px] font-bold text-primary/70 uppercase tracking-widest mt-0.5 truncate bg-primary/5 px-2 py-0.5 rounded-md w-fit border border-primary/10">
                                {variantLabel}
                            </p>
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

function LegendItem({ color, label }: { color: string; label: string }) {
    return (
        <div className="flex items-center gap-3 group">
            <div className={`size-3 rounded-full ${color} shadow-lg transition-transform group-hover:scale-125`} />
            <span className="text-[10px] font-black uppercase tracking-widest text-text-main group-hover:text-primary transition-colors cursor-default">
                {label}
            </span>
        </div>
    );
}
