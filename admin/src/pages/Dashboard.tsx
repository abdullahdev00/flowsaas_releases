import { useState, useEffect, useMemo } from 'react';
import { onSnapshot, doc } from 'firebase/firestore';
import { db } from '../firebase';
import {
    Calendar, Wallet, DollarSign, Receipt, ShoppingBag, Users, LineChart, Star, TrendingUp,
    Utensils, ClipboardList, Activity, Zap, RefreshCw, Clock
} from 'lucide-react';
import { useConfig } from '../context/ConfigContext';
import { useOrderStore } from '../store/useOrderStore';
import { useMenuStore } from '../store/useMenuStore';
import { useAuth } from '../context/AuthContext';
import { useLocalServerStore } from '../store/useLocalServerStore';

export default function Dashboard() {
    // 🌍 Shared Stores integration
    const { orders: storeOrders, loading: storeOrdersLoading, sync: syncOrders, unsync: unsyncOrders, pulseHours, setPulseHours } = useOrderStore();
    const { products, deals, loading: menuLoading, sync: syncMenu, unsync: syncUnsyncMenu } = useMenuStore();
    const { user, role, permissions, categoryAccess, deliveryMethodAccess, activeBranchId } = useAuth();
    const { isMongoLocalEnabled, mongoIp, isMongoOnline, localServerIp } = useLocalServerStore();

    // 📊 Local Stats
    const [yesterdayStats, setYesterdayStats] = useState<any>(null);
    const { branding, settings } = useConfig();

    useEffect(() => {
        // 1. Sync Orders (shared listener)
        syncOrders('dashboard', {
            user,
            role,
            permissions,
            categoryAccess,
            deliveryMethodAccess,
            activeBranchId,
            businessDate: settings?.businessDate
        });

        // 2. Sync Menu Metadata (shared listener)
        syncMenu('dashboard', activeBranchId);

        // 3. Yesterday's Stats (Specific for Dashboard)
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfYesterday = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);
        const dateToId = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        const vaultKey = dateToId(startOfYesterday);
        const effectiveVaultId = activeBranchId && activeBranchId !== 'all' ? `${vaultKey}_${activeBranchId}` : vaultKey;

        let unsubscribeVault = () => {};

        const { isMongoLocalEnabled, isSqliteLocalEnabled, mongoIp, localServerIp } = useLocalServerStore.getState();

        if (isSqliteLocalEnabled) {
            const fetchSqliteVault = async () => {
                try {
                    const { sqliteService } = await import('../services/sqliteService');
                    await sqliteService.initialize();
                    const rows = await sqliteService.query('SELECT data FROM analyticsvaults WHERE id = ?', [effectiveVaultId]);
                    if (rows.length > 0) {
                        const data = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
                        setYesterdayStats(data);
                    } else {
                        setYesterdayStats(null);
                    }
                } catch (e) {
                    console.error("Local SQLite yesterday stats fetch failed:", e);
                    setYesterdayStats(null);
                }
            };
            fetchSqliteVault();
            const interval = setInterval(fetchSqliteVault, 15000);
            unsubscribeVault = () => clearInterval(interval);
        } else if (isMongoLocalEnabled) {
            const fetchLocalVault = async () => {
                try {
                    const isTauri = typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI_METADATA__' in window);
                    if (isTauri) {
                        const { mongoService } = await import('../services/mongoService');
                        const results = await mongoService.find('analyticsvaults', { id: effectiveVaultId }, 1);
                        if (results.length > 0) {
                            setYesterdayStats(results[0]);
                        } else {
                            setYesterdayStats(null);
                        }
                    } else {
                        const ip = mongoIp || localServerIp || '127.0.0.1';
                        const res = await fetch(`http://${ip}:3001/api/analytics_vault/${effectiveVaultId}`);
                        if (res.ok) {
                            const result = await res.json();
                            setYesterdayStats(result.data || null);
                        } else {
                            setYesterdayStats(null);
                        }
                    }
                } catch (e) {
                    console.error("Local yesterday stats fetch failed:", e);
                    setYesterdayStats(null);
                }
            };
            fetchLocalVault();
            const interval = setInterval(fetchLocalVault, 15000);
            unsubscribeVault = () => clearInterval(interval);
        } else {
            unsubscribeVault = onSnapshot(doc(db, 'analytics_vault', effectiveVaultId), (docSnap) => {
                if (docSnap.exists()) setYesterdayStats(docSnap.data());
                else setYesterdayStats(null);
            });
        }

        return () => {
            unsyncOrders('dashboard');
            syncUnsyncMenu('dashboard');
            unsubscribeVault();
        };
    }, [user, role, permissions, categoryAccess, deliveryMethodAccess, pulseHours, activeBranchId, settings?.businessDate]);

    // Computed: Recent Orders (No extra query)
    const recentOrders = useMemo(() => storeOrders.slice(0, 5), [storeOrders]);

    const stats = useMemo(() => {
        const now = new Date();

        // Calculate Unprocessed from store orders
        const unprocessedPulse = storeOrders.filter((o: any) => {
            return o.status === 'pending' || o.status === 'verifying';
        }).length;

        const activeRevenueStatuses = ['completed', 'preparing', 'shipped', 'ready', 'out_for_delivery', 'cooking'];
        const rollingSales = storeOrders
            .filter((o: any) => {
                const isPaidStatus = (o.paymentStatus || '').toLowerCase() === 'paid';
                const isLedger = (o.paymentMethod || '').toLowerCase() === 'ledger';
                return activeRevenueStatuses.includes(o.status) && (isPaidStatus || isLedger);
            })
            .reduce((sum: number, o: any) => sum + (o.total || 0), 0);

        // Use Vault for yesterday's stats
        const yesterdaySales = Number(yesterdayStats?.totals?.revenue) || 0;
        const salesTrend = yesterdaySales > 0 ? Math.round(((rollingSales - yesterdaySales) / yesterdaySales) * 100) : 0;

        // Active Operations
        const activeStatuses = ['cooking', 'verifying', 'ready', 'preparing', 'shipped', 'out_for_delivery'];
        const activeCount = storeOrders.filter((o: any) => activeStatuses.includes(o.status)).length;

        // Dynamic Velocity Chart
        const pulseVal = pulseHours === -1 ? 24 : (pulseHours === 0 ? 12 : pulseHours);
        const segmentHours = pulseVal / 6;
        const segments = [5 * segmentHours, 4 * segmentHours, 3 * segmentHours, 2 * segmentHours, 1 * segmentHours, 0].map(hAgo => {
            const end = new Date(now.getTime() - (hAgo * 60 * 60 * 1000));
            const start = new Date(end.getTime() - (segmentHours * 60 * 60 * 1000));

            const count = storeOrders.filter((o: any) => {
                const time = (o.createdAt?.seconds) ? o.createdAt.seconds * 1000 : Date.now();
                return time >= start.getTime() && time < end.getTime();
            }).length;
            return count;
        });

        const maxSeg = Math.max(...segments, 1);
        const chartData = segments.map(val => ({
            height: `${Math.max((val / maxSeg) * 100, 10)}%`,
            highlight: val === maxSeg && val > 0
        }));

        // Total Gross Origination (Attempted)
        const webGross = storeOrders.filter((o: any) => o.source === 'web-ordering').length;
        const staffGross = storeOrders.length - webGross;

        return {
            revenue: `${rollingSales.toLocaleString('en-US', { minimumFractionDigits: 0 })}`,
            trend: salesTrend >= 0 ? `+${salesTrend}% vs Yesterday` : `${salesTrend}% vs Yesterday`,
            unprocessed: unprocessedPulse,
            volume: storeOrders.length,
            webGross,
            staffGross,
            activeNow: activeCount,
            hourlyData: chartData
        };
    }, [storeOrders, yesterdayStats, pulseHours]);

    const trendingItems = useMemo(() => {
        const itemCounts: any = {};
        const itemRegistry: any = {};

        storeOrders.forEach(order => {
            order.items?.forEach((item: any) => {
                const id = item.id;
                itemCounts[id] = (itemCounts[id] || 0) + (item.quantity || 1);
                if (item.title && !itemRegistry[id]) {
                    itemRegistry[id] = { title: item.title, image: item.imageUrl };
                }
            });
        });

        return Object.entries(itemCounts)
            .map(([id, count]: [string, any]) => {
                const product = products.find(p => p.id === id);
                const deal = deals.find(d => d.id === id);
                const itemData = product || deal || itemRegistry[id];

                return {
                    id,
                    count,
                    title: itemData?.title || 'Unknown Item',
                    image: itemData?.imageUrl || itemData?.image || ''
                };
            })
            .sort((a, b) => b.count - a.count)
            .slice(0, 3);
    }, [storeOrders, products, deals]);

    if (storeOrdersLoading || menuLoading) {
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
        <div className="flex flex-col gap-6 md:gap-8 w-full no-print pb-10">
            {/* Page Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
                <div className="space-y-1">
                    <h1 className="text-2xl md:text-3xl font-black text-text-main uppercase tracking-tight">Daily Overview</h1>
                    <p className="text-text-muted text-xs md:text-sm">Real-time performance at {branding.restaurantName}.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    {/* Pulse Selector */}
                    <div className="flex items-center gap-1 bg-surface border border-border-subtle rounded-2xl p-1 shadow-sm">
                        <div className="px-2 text-[9px] font-black text-text-muted uppercase tracking-tighter border-r border-border-subtle mr-1 flex items-center gap-1">
                            <Clock size={12} className="text-primary" />
                            Pulse
                        </div>
                        {[-1, 0, 24].map((h) => {
                            return (
                                <button
                                    key={h}
                                    onClick={() => setPulseHours(h)}
                                    className={`px-4 py-2 rounded-xl text-[10px] font-black transition-all ${pulseHours === h ? 'bg-primary text-surface shadow-md' : 'text-text-muted hover:text-text-main'} cursor-pointer`}
                                >
                                    {h === -1 ? 'BUS' : (h === 0 ? 'CUR' : `${h}H`)}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex-1 md:flex-none flex items-center gap-2 px-4 py-3 bg-surface border border-border-subtle rounded-2xl text-[10px] md:text-xs font-black text-text-main uppercase tracking-widest">
                        <Calendar className="text-primary text-xl" size={20} />
                        {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </div>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                <StatCard
                    icon={<Wallet size={48} />}
                    iconLabel={<DollarSign size={16} />}
                    label={pulseHours === -1 ? 'Day Revenue' : (pulseHours === 0 ? 'Current Revenue' : `${pulseHours}h Revenue`)}
                    value={`${stats.revenue}`}
                    trend={stats.trend}
                    color="primary"
                />
                <StatCard
                    icon={<ShoppingBag size={48} />}
                    iconLabel={<Receipt size={16} />}
                    label="Unprocessed"
                    value={stats.unprocessed.toString()}
                    trend={pulseHours === -1 ? 'Total for Day' : (pulseHours === 0 ? 'Since Last Reset' : `Last ${pulseHours} Hours Only`)}
                    color="blue-500"
                />
                <StatCard
                    icon={<ClipboardList size={48} />}
                    iconLabel={<Zap size={16} />}
                    label={pulseHours === -1 ? 'Day Volume' : (pulseHours === 0 ? 'Current Volume' : `${pulseHours}h Volume`)}
                    value={stats.volume.toString()}
                    trend={pulseHours === -1 ? 'Full Business Day' : (pulseHours === 0 ? 'Since Last Reset' : `Orders in Last ${pulseHours}h`)}
                    color="orange-500"
                />
                <StatCard
                    icon={<Activity size={48} />}
                    iconLabel={<RefreshCw size={16} />}
                    label="Origination (Gross)"
                    value={`${stats.staffGross} / ${stats.webGross}`}
                    trend="Staff / Web Sources"
                    color="primary"
                />
            </div>

            {/* Tables & Secondary Stats Section */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* Recent Orders Table */}
                <div className="xl:col-span-2 bg-surface rounded-[1.5rem] md:rounded-[2rem] border border-border-subtle flex flex-col overflow-hidden shadow-2xl">
                    <div className="p-5 md:p-6 border-b border-border-subtle flex justify-between items-center bg-surface-light/10">
                        <h3 className="text-sm md:text-base font-black text-text-main uppercase tracking-tight flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                            Recent Orders
                        </h3>
                        <a className="text-[10px] font-black text-primary hover:text-text-main uppercase tracking-widest transition-colors" href="/orders">View All</a>
                    </div>
                    <div className="overflow-x-auto no-scrollbar">
                        <table className="w-full text-left border-collapse min-w-[600px]">
                            <thead>
                                <tr className="text-text-muted text-[10px] font-black uppercase tracking-widest border-b border-border-subtle bg-surface-light/30">
                                    <th className="p-4 pl-6">ID</th>
                                    <th className="p-4">Customer / Method</th>
                                    <th className="p-4">Amount</th>
                                    <th className="p-4 text-right pr-6">Status</th>
                                </tr>
                            </thead>
                            <tbody className="text-sm divide-y divide-border-subtle">
                                {recentOrders.map(order => (
                                    <OrderRow
                                        key={order.id}
                                        id={order.orderNumber ? `#${order.orderNumber.toString().padStart(3, '0')}` : `#${order.id.slice(-6).toUpperCase()}`}
                                        customer={order.contactInfo?.fullName || order.customerName || 'Guest Customer'}
                                        subtitle={order.deliveryMethod === 'dine_in' ? 'Dine In' : order.deliveryMethod?.toUpperCase() || 'Web Order'}
                                        items={order.items?.map((i: any) => `${i.quantity}x ${i.title}`).join(', ') || 'No items'}
                                        amount={`${(order.total || 0).toFixed(0)}`}
                                        status={order.status.replace('_', ' ')}
                                        statusColor={
                                            order.status === 'pending' ? 'primary' :
                                                order.status === 'completed' ? 'green-500' :
                                                    order.status === 'preparing' || order.status === 'shipped' ? 'yellow-500' :
                                                        'gray-400'
                                        }
                                        isNew={order.status === 'pending'}
                                        image={order.items?.[0]?.imageUrl || ''}
                                    />
                                ))}
                                {recentOrders.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="p-12 text-center text-gray-500 font-bold uppercase text-xs tracking-widest">No orders found.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Right Column: Actions & Chart */}
                <div className="flex flex-col gap-6">
                    {/* Quick Actions */}
                    <div className="bg-surface rounded-[1.5rem] md:rounded-[2rem] border border-border-subtle p-5 md:p-6">
                        <h3 className="text-sm md:text-base font-black text-text-main uppercase tracking-tight mb-4">Quick Shortcuts</h3>
                        <div className="grid grid-cols-2 gap-3 md:gap-4">
                            <a href="/menu" className="no-underline"><ActionButton icon={<Utensils size={24} />} label="Menu" /></a>
                            <a href="/orders" className="no-underline"><ActionButton icon={<Receipt size={24} />} label="Orders" /></a>
                            <a href="/customers" className="no-underline"><ActionButton icon={<Users size={24} />} label="Users" /></a>
                            <a href="/analytics" className="no-underline"><ActionButton icon={<LineChart size={24} />} label="Reports" /></a>
                        </div>
                    </div>

                    {/* Sales Velocity Chart */}
                    <div className="bg-surface rounded-[1.5rem] md:rounded-[2rem] border border-border-subtle p-5 md:p-6 flex-1 flex flex-col">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-sm md:text-base font-black text-text-main uppercase tracking-tight">Sales Velocity</h3>
                            <div className="text-[10px] text-text-muted font-bold uppercase tracking-widest">Hourly</div>
                        </div>
                        <div className="flex-1 flex items-end justify-between gap-2 min-h-[150px] mb-4">
                            {stats.hourlyData.map((data, idx) => (
                                <Bar key={idx} height={data.height} delay={`${idx * 0.05}s`} highlight={data.highlight} />
                            ))}
                        </div>
                        <div className="flex justify-between text-[8px] text-text-muted uppercase font-black tracking-widest">
                            <span>Earlier</span>
                            <span>Mid Day</span>
                            <span>Recent</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Trending Section */}
            <div>
                <h3 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight mb-4">Top Performing Items</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 md:gap-6">
                    {trendingItems.length > 0 ? trendingItems.map(item => (
                        <TrendingCard
                            key={item.id}
                            title={item.title}
                            orders={`${item.count} Solid Units`}
                            image={item.image}
                        />
                    )) : (
                        <div className="col-span-3 py-10 text-center bg-surface border border-border-subtle rounded-2xl text-[10px] font-bold uppercase tracking-widest text-text-muted italic">
                            Analyzing trending data...
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function StatCard({ icon, iconLabel, label, value, trend, color, isRating }: any) {
    const colorClass = color === 'primary' ? 'text-primary' : color === 'blue-500' ? 'text-blue-500' : 'text-orange-500';
    const bgColorClass = color === 'primary' ? 'bg-primary/10' : color === 'blue-500' ? 'bg-blue-500/10' : 'bg-orange-500/10';

    return (
        <div className="bg-surface border border-border-subtle p-5 md:p-6 rounded-[1.5rem] md:rounded-2xl relative overflow-hidden group hover:border-border-subtle transition-all">
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                <span className={`text-5xl md:text-6xl ${colorClass}`}>{icon}</span>
            </div>
            <div className="flex flex-col gap-3 md:gap-4 relative z-10">
                <div className="flex items-center gap-2">
                    <div className={`size-7 md:size-8 rounded-lg md:rounded-full ${bgColorClass} flex items-center justify-center ${colorClass}`}>
                        <span className="text-base md:text-lg font-bold">{iconLabel}</span>
                    </div>
                    <span className="text-text-muted text-[10px] md:text-xs font-black uppercase tracking-widest">{label}</span>
                </div>
                <div>
                    <h3 className="text-xl md:text-2xl lg:text-3xl font-black text-text-main tracking-tight">{value}</h3>
                    <p className={`text-[9px] md:text-[10px] ${isRating ? 'text-primary' : (trend?.toString().includes('-') ? 'text-red-500' : 'text-green-600')} flex items-center gap-1 mt-1 font-black uppercase tracking-wider`}>
                        <span className={`text-xs md:text-sm ${isRating ? 'filled' : ''}`}>
                            {isRating ? <Star size={12} /> : (trend?.toString().includes('-') ? <TrendingUp size={12} className="rotate-180" /> : <TrendingUp size={12} />)}
                        </span>
                        {trend}
                    </p>
                </div>
            </div>
        </div>
    );
}

function OrderRow({ id, customer, subtitle, items, amount, status, statusColor, image, isNew }: any) {
    const statusBg = isNew ? 'bg-primary/10' : statusColor === 'yellow-500' ? 'bg-yellow-500/10' : statusColor === 'green-500' ? 'bg-green-500/10' : 'bg-surface-light/20';
    const statusText = isNew ? 'text-primary' : statusColor === 'yellow-500' ? 'text-yellow-500' : statusColor === 'green-500' ? 'text-green-500' : 'text-text-muted';
    const statusBorder = 'border-border-subtle';

    return (
        <tr className="group hover:bg-surface-light/10 transition-colors border-b border-border-subtle last:border-0">
            <td className="p-4 pl-6 text-text-muted font-mono text-xs">{id}</td>
            <td className="p-4">
                <div className="flex items-center gap-3">
                    <div className="size-9 rounded-lg bg-surface-light bg-cover bg-center shrink-0 border border-border-subtle" style={{ backgroundImage: `url('${image}')` }}></div>
                    <div className="max-w-[150px] md:max-w-xs">
                        <p className="font-bold text-text-main text-xs md:text-sm whitespace-nowrap truncate">{customer} <span className="text-text-muted font-bold ml-2 text-[10px] uppercase opacity-60">{subtitle}</span></p>
                        <p className="text-text-muted text-[10px] md:text-xs truncate font-medium">{items}</p>
                    </div>
                </div>
            </td>
            <td className="p-4 text-text-main font-black text-xs md:text-sm tracking-tight">{amount}</td>
            <td className="p-4 text-right pr-6">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[8px] md:text-[10px] font-black uppercase tracking-widest ${statusBg} ${statusText} border ${statusBorder}`}>
                    {status}
                </span>
            </td>
        </tr>
    );
}

function ActionButton({ icon, label }: any) {
    return (
        <button className="flex flex-col items-center justify-center gap-2 p-3 md:p-4 rounded-[1.2rem] bg-surface-light border border-border-subtle hover:bg-primary hover:text-white hover:border-primary transition-all group cursor-pointer w-full">
            <span className="text-xl md:text-2xl text-primary group-hover:text-white transition-colors">{icon}</span>
            <span className="text-[8px] md:text-[10px] font-black uppercase tracking-widest group-hover:text-white transition-colors">{label}</span>
        </button>
    );
}

function Bar({ height, delay, highlight }: any) {
    return (
        <div className="w-full bg-surface-light rounded-t-lg relative group h-full">
            <div
                className={`absolute bottom-0 w-full rounded-t-lg transition-all duration-700 chart-bar ${highlight
                    ? 'bg-gradient-to-t from-primary to-primary shadow-[0_0_20px_rgba(212,175,55,0.3)]'
                    : 'bg-surface-lighter group-hover:bg-primary/50'
                    }`}
                style={{ height, animationDelay: delay }}
            ></div>
        </div>
    );
}

function TrendingCard({ title, orders, image }: any) {
    return (
        <div className="bg-surface border border-border-subtle p-3 md:p-4 rounded-[1.2rem] flex items-center gap-3 md:gap-4 hover:border-border-subtle transition-all cursor-pointer group">
            <div className="size-12 md:size-14 rounded-xl bg-surface-light bg-cover bg-center shrink-0 group-hover:scale-110 transition-transform duration-500 border border-border-subtle shadow-xl" style={{ backgroundImage: `url('${image}')` }}></div>
            <div className="flex-1 min-w-0">
                <h4 className="text-text-main font-black text-[10px] md:text-xs uppercase tracking-tight truncate">{title}</h4>
                <p className="text-primary text-[9px] md:text-[10px] font-black mt-0.5 uppercase tracking-widest">{orders}</p>
            </div>
            <TrendingUp className="text-text-muted group-hover:text-primary transition-colors text-lg" size={24} />
        </div>
    );
}
