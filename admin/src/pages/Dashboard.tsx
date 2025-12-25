import { useState, useEffect, useMemo } from 'react';
import { collection, query, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebase';

export default function Dashboard() {
    const [orders, setOrders] = useState<any[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [products, setProducts] = useState<any[]>([]);
    const [deals, setDeals] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);

        // Listen to all orders for stats
        const ordersQuery = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
        const unsubscribeOrders = onSnapshot(ordersQuery, (snapshot) => {
            setOrders(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            setLoading(false);
        });

        // Listen to users
        const usersQuery = query(collection(db, 'users'));
        const unsubscribeUsers = onSnapshot(usersQuery, (snapshot) => {
            setUsers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });

        // Listen to products for names/images
        const productsQuery = query(collection(db, 'products'));
        const unsubscribeProducts = onSnapshot(productsQuery, (snapshot) => {
            setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });

        // Listen to deals
        const dealsQuery = query(collection(db, 'deals'));
        const unsubscribeDeals = onSnapshot(dealsQuery, (snapshot) => {
            setDeals(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });

        return () => {
            unsubscribeOrders();
            unsubscribeUsers();
            unsubscribeProducts();
            unsubscribeDeals();
        };
    }, []);

    const stats = useMemo(() => {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        const todayOrders = orders.filter(o => o.createdAt?.seconds * 1000 >= startOfToday.getTime());
        const totalSales = orders.filter(o => o.status === 'completed').reduce((sum, o) => sum + (o.total || 0), 0);
        const todaySales = todayOrders.filter(o => o.status === 'completed').reduce((sum, o) => sum + (o.total || 0), 0);
        const newOrdersCount = orders.filter(o => o.status === 'pending').length;

        // Calculate trend (simplified)
        const yesterdayStart = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);
        const yesterdaySales = orders.filter(o => {
            const time = o.createdAt?.seconds * 1000;
            return time >= yesterdayStart.getTime() && time < startOfToday.getTime() && o.status === 'completed';
        }).reduce((sum, o) => sum + (o.total || 0), 0);

        const salesTrend = yesterdaySales > 0 ? Math.round(((todaySales - yesterdaySales) / yesterdaySales) * 100) : 0;

        return {
            totalSales: totalSales.toLocaleString('en-US', { minimumFractionDigits: 2 }),
            todaySalesTrend: salesTrend >= 0 ? `+${salesTrend}% from yesterday` : `${salesTrend}% from yesterday`,
            newOrders: newOrdersCount,
            pendingOrdersMsg: `${orders.filter(o => o.status === 'shipped' || o.status === 'preparing').length} in progress`,
            totalCustomers: users.length,
            newCustomersMsg: `${users.filter(u => (new Date().getTime() - (u.createdAt?.seconds * 1000 || 0)) < 86400000).length} new today`,
            rating: "4.9",
        };
    }, [orders, users]);

    const liveOrders = useMemo(() => {
        return orders.slice(0, 5); // Show latest 5 orders
    }, [orders]);

    const trendingItems = useMemo(() => {
        const itemCounts: any = {};
        const itemRegistry: any = {}; // To store the latest title/image seen in orders as fallback

        orders.forEach(order => {
            order.items?.forEach((item: any) => {
                const id = item.id;
                itemCounts[id] = (itemCounts[id] || 0) + (item.quantity || 1);

                // Keep track of metadata from orders just in case
                if (item.title && !itemRegistry[id]) {
                    itemRegistry[id] = {
                        title: item.title,
                        image: item.imageUrl
                    };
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
    }, [orders, products, deals]);

    if (loading) {
        return (
            <div className="flex flex-col gap-8 w-full animate-pulse">
                <div className="h-20 bg-surface rounded-2xl border border-white/5"></div>
                <div className="grid grid-cols-4 gap-6">
                    {[1, 2, 3, 4].map(i => <div key={i} className="h-32 bg-surface rounded-2xl border border-white/5"></div>)}
                </div>
                <div className="grid grid-cols-3 gap-6">
                    <div className="col-span-2 h-96 bg-surface rounded-2xl border border-white/5"></div>
                    <div className="h-96 bg-surface rounded-2xl border border-white/5"></div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 md:gap-8 w-full no-print pb-10">
            {/* Page Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
                <div className="space-y-1">
                    <h1 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tight">Daily Overview</h1>
                    <p className="text-gray-500 text-xs md:text-sm">Real-time performance at Bistro Moderne.</p>
                </div>
                <div className="flex items-center gap-3 w-full md:w-auto">
                    <div className="flex-1 md:flex-none flex items-center gap-2 px-4 py-3 bg-surface border border-white/5 rounded-2xl text-[10px] md:text-xs font-black text-white uppercase tracking-widest">
                        <span className="material-symbols-outlined text-primary text-xl">calendar_today</span>
                        {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </div>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                <StatCard
                    icon="payments"
                    iconLabel="attach_money"
                    label="Revenue"
                    value={stats.totalSales}
                    trend={stats.todaySalesTrend}
                    color="primary"
                />
                <StatCard
                    icon="shopping_bag"
                    iconLabel="receipt_long"
                    label="Unprocessed"
                    value={stats.newOrders.toString()}
                    trend={stats.pendingOrdersMsg}
                    color="blue-500"
                />
                <StatCard
                    icon="group"
                    iconLabel="person"
                    label="Customers"
                    value={stats.totalCustomers.toString()}
                    trend={stats.newCustomersMsg}
                    color="orange-500"
                />
                <StatCard
                    icon="star"
                    iconLabel="reviews"
                    label="Store Rating"
                    value={stats.rating}
                    trend="Based on 124 reviews"
                    color="primary"
                    isRating
                />
            </div>

            {/* Tables & Secondary Stats Section */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* Recent Orders Table */}
                <div className="xl:col-span-2 bg-surface rounded-[1.5rem] md:rounded-[2rem] border border-white/5 flex flex-col overflow-hidden shadow-2xl">
                    <div className="p-5 md:p-6 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
                        <h3 className="text-sm md:text-base font-black text-white uppercase tracking-tight flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                            Recent Orders
                        </h3>
                        <a className="text-[10px] font-black text-primary hover:text-white uppercase tracking-widest transition-colors" href="/orders">View All</a>
                    </div>
                    <div className="overflow-x-auto no-scrollbar">
                        <table className="w-full text-left border-collapse min-w-[600px]">
                            <thead>
                                <tr className="text-gray-500 text-[10px] font-black uppercase tracking-widest border-b border-white/5 bg-black/20">
                                    <th className="p-4 pl-6">ID</th>
                                    <th className="p-4">Customer / Method</th>
                                    <th className="p-4">Amount</th>
                                    <th className="p-4">Status</th>
                                    <th className="p-4 text-right pr-6">Action</th>
                                </tr>
                            </thead>
                            <tbody className="text-sm divide-y divide-white/5">
                                {liveOrders.map(order => (
                                    <OrderRow
                                        key={order.id}
                                        id={`#${order.id.slice(-6).toUpperCase()}`}
                                        customer={order.customerName || 'Guest'}
                                        subtitle={order.deliveryMethod || 'Order'}
                                        items={order.items?.map((i: any) => `${i.quantity}x ${i.title}`).join(', ') || 'No items'}
                                        amount={`Rs. ${(order.total || 0).toFixed(0)}`}
                                        status={order.status.charAt(0).toUpperCase() + order.status.slice(1)}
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
                                {liveOrders.length === 0 && (
                                    <tr>
                                        <td colSpan={5} className="p-12 text-center text-gray-500 font-bold uppercase text-xs tracking-widest">No orders found.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Right Column: Actions & Chart */}
                <div className="flex flex-col gap-6">
                    {/* Quick Actions */}
                    <div className="bg-surface rounded-[1.5rem] md:rounded-[2rem] border border-white/5 p-5 md:p-6">
                        <h3 className="text-sm md:text-base font-black text-white uppercase tracking-tight mb-4">Quick Shortcuts</h3>
                        <div className="grid grid-cols-2 gap-3 md:gap-4">
                            <a href="/menu" className="no-underline"><ActionButton icon="restaurant_menu" label="Menu" /></a>
                            <a href="/orders" className="no-underline"><ActionButton icon="receipt_long" label="Orders" /></a>
                            <a href="/customers" className="no-underline"><ActionButton icon="group" label="Users" /></a>
                            <a href="/analytics" className="no-underline"><ActionButton icon="analytics" label="Reports" /></a>
                        </div>
                    </div>

                    {/* Sales Velocity Chart */}
                    <div className="bg-surface rounded-[1.5rem] md:rounded-[2rem] border border-white/5 p-5 md:p-6 flex-1 flex flex-col">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-sm md:text-base font-black text-white uppercase tracking-tight">Sales Velocity</h3>
                            <div className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">Hourly</div>
                        </div>
                        <div className="flex-1 flex items-end justify-between gap-2 min-h-[150px] mb-4">
                            <Bar height="40%" delay="0s" />
                            <Bar height="65%" delay="0.1s" />
                            <Bar height="50%" delay="0.2s" />
                            <Bar height="85%" delay="0.3s" />
                            <Bar height="60%" delay="0.4s" />
                            <Bar height="95%" delay="0.5s" highlight />
                        </div>
                        <div className="flex justify-between text-[8px] text-gray-500 uppercase font-black tracking-widest">
                            <span>Morning</span>
                            <span>Noon</span>
                            <span>Evening</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Trending Section */}
            <div>
                <h3 className="text-lg md:text-xl font-black text-white uppercase tracking-tight mb-4">Top Performing Items</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 md:gap-6">
                    {trendingItems.length > 0 ? trendingItems.map(item => (
                        <TrendingCard
                            key={item.id}
                            title={item.title}
                            orders={`${item.count} Solid Units`}
                            image={item.image}
                        />
                    )) : (
                        <div className="col-span-3 py-10 text-center bg-surface border border-white/5 rounded-2xl text-[10px] font-bold uppercase tracking-widest text-gray-500 italic">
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
        <div className="bg-surface border border-white/5 p-5 md:p-6 rounded-[1.5rem] md:rounded-2xl relative overflow-hidden group hover:border-primary/30 transition-all">
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                <span className={`material-symbols-outlined text-5xl md:text-6xl ${colorClass}`}>{icon}</span>
            </div>
            <div className="flex flex-col gap-3 md:gap-4 relative z-10">
                <div className="flex items-center gap-2">
                    <div className={`size-7 md:size-8 rounded-lg md:rounded-full ${bgColorClass} flex items-center justify-center ${colorClass}`}>
                        <span className="material-symbols-outlined text-base md:text-lg font-bold">{iconLabel}</span>
                    </div>
                    <span className="text-gray-500 text-[10px] md:text-xs font-black uppercase tracking-widest">{label}</span>
                </div>
                <div>
                    <h3 className="text-xl md:text-2xl lg:text-3xl font-black text-white tracking-tight">{value}</h3>
                    <p className={`text-[9px] md:text-[10px] ${isRating ? 'text-primary' : 'text-green-400'} flex items-center gap-1 mt-1 font-black uppercase tracking-wider`}>
                        <span className={`material-symbols-outlined text-xs md:text-sm ${isRating ? 'filled' : ''}`}>
                            {isRating ? 'star' : 'trending_up'}
                        </span>
                        {trend}
                    </p>
                </div>
            </div>
        </div>
    );
}

function OrderRow({ id, customer, subtitle, items, amount, status, statusColor, image, isNew }: any) {
    const statusBg = isNew ? 'bg-primary/10' : statusColor === 'yellow-500' ? 'bg-yellow-500/10' : statusColor === 'green-500' ? 'bg-green-500/10' : 'bg-gray-700/20';
    const statusText = isNew ? 'text-primary' : statusColor === 'yellow-500' ? 'text-yellow-500' : statusColor === 'green-500' ? 'text-green-500' : 'text-gray-500';
    const statusBorder = isNew ? 'border-primary/20' : statusColor === 'yellow-500' ? 'border-yellow-500/20' : statusColor === 'green-500' ? 'border-green-500/20' : 'border-white/5';

    return (
        <tr className="group hover:bg-white/[0.02] transition-colors border-b border-white/5 last:border-0">
            <td className="p-4 pl-6 text-gray-500 font-mono text-xs">{id}</td>
            <td className="p-4">
                <div className="flex items-center gap-3">
                    <div className="size-9 rounded-lg bg-gray-800 bg-cover bg-center shrink-0 border border-white/5" style={{ backgroundImage: `url('${image}')` }}></div>
                    <div className="max-w-[150px] md:max-w-xs">
                        <p className="font-bold text-white text-xs md:text-sm whitespace-nowrap truncate">{customer} <span className="text-gray-500 font-bold ml-2 text-[10px] uppercase opacity-60">{subtitle}</span></p>
                        <p className="text-gray-500 text-[10px] md:text-xs truncate font-medium">{items}</p>
                    </div>
                </div>
            </td>
            <td className="p-4 text-white font-black text-xs md:text-sm tracking-tight">{amount}</td>
            <td className="p-4">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[8px] md:text-[10px] font-black uppercase tracking-widest ${statusBg} ${statusText} border ${statusBorder}`}>
                    {status}
                </span>
            </td>
            <td className="p-4 text-right pr-6">
                {isNew ? (
                    <div className="flex justify-end gap-2">
                        <button className="p-1.5 bg-green-500/10 text-green-500 rounded-lg hover:bg-green-500 hover:text-black transition-all cursor-pointer">
                            <span className="material-symbols-outlined text-sm font-black">check</span>
                        </button>
                        <button className="p-1.5 bg-red-500/10 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all cursor-pointer">
                            <span className="material-symbols-outlined text-sm font-black">close</span>
                        </button>
                    </div>
                ) : (
                    <button className="p-2 hover:bg-white/10 rounded-xl text-gray-500 hover:text-white transition-colors cursor-pointer">
                        <span className="material-symbols-outlined text-lg">more_vert</span>
                    </button>
                )}
            </td>
        </tr>
    );
}

function ActionButton({ icon, label }: any) {
    return (
        <button className="flex flex-col items-center justify-center gap-2 p-3 md:p-4 rounded-[1.2rem] bg-white/[0.03] border border-white/5 hover:bg-primary hover:text-black hover:border-primary transition-all group cursor-pointer w-full">
            <span className="material-symbols-outlined text-xl md:text-2xl text-primary group-hover:text-black transition-colors">{icon}</span>
            <span className="text-[8px] md:text-[10px] font-black uppercase tracking-widest group-hover:text-black transition-colors">{label}</span>
        </button>
    );
}

function Bar({ height, delay, highlight }: any) {
    return (
        <div className="w-full bg-white/5 rounded-t-lg relative group h-full">
            <div
                className={`absolute bottom-0 w-full rounded-t-lg transition-all duration-700 chart-bar ${highlight
                    ? 'bg-gradient-to-t from-primary to-primary shadow-[0_0_20px_rgba(212,175,55,0.3)]'
                    : 'bg-white/10 group-hover:bg-primary/50'
                    }`}
                style={{ height, animationDelay: delay }}
            ></div>
        </div>
    );
}

function TrendingCard({ title, orders, image }: any) {
    return (
        <div className="bg-surface border border-white/5 p-3 md:p-4 rounded-[1.2rem] flex items-center gap-3 md:gap-4 hover:border-primary/30 transition-all cursor-pointer group">
            <div className="size-12 md:size-14 rounded-xl bg-gray-800 bg-cover bg-center shrink-0 group-hover:scale-110 transition-transform duration-500 border border-white/5 shadow-xl" style={{ backgroundImage: `url('${image}')` }}></div>
            <div className="flex-1 min-w-0">
                <h4 className="text-white font-black text-[10px] md:text-xs uppercase tracking-tight truncate">{title}</h4>
                <p className="text-primary text-[9px] md:text-[10px] font-black mt-0.5 uppercase tracking-widest">{orders}</p>
            </div>
            <span className="material-symbols-outlined text-gray-700 group-hover:text-primary transition-colors text-lg">trending_up</span>
        </div>
    );
}
