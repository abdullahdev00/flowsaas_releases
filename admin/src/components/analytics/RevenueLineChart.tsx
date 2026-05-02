import {
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Area,
    AreaChart,
} from 'recharts';

interface DataPoint {
    label: string;
    revenue: number;
    orders: number;
    profit: number;
    cash: number;
    online: number;
    ledger: number;
    takeaway: number;
    kiosk: number;
    dineInRev: number;
    deliveryRev: number;
    takeawayRev: number;
    kioskRev: number;
    paidRev: number;
    unpaidRev: number;
    webOrders: number;
    staffOrders: number;
    completedCount: number;
    cancelledCount: number;
    rejectedCount: number;
    [key: string]: any;
}

interface RevenueLineChartProps {
    data: DataPoint[];
    mode?: 'performance' | 'liquidity' | 'logistics' | 'segmentation' | 'settlement' | 'origination' | 'status' | 'source' | 'partner';
}

export default function RevenueLineChart({ data, mode = 'performance' }: RevenueLineChartProps) {
    const CustomTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-surface/90 backdrop-blur-xl border border-border-subtle p-5 rounded-[1.8rem] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] flex flex-col gap-3 min-w-[220px] relative overflow-hidden">
                    {/* Glossy Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-tr from-white/[0.02] to-transparent pointer-events-none"></div>

                    <p className="text-[10px] font-black uppercase tracking-[0.25em] text-text-muted border-b border-border-subtle/50 pb-3 mb-1 relative z-10">{label}</p>
                    <div className="space-y-2 relative z-10">
                        {payload.map((entry: any, index: number) => (
                            <div key={index} className="flex items-center justify-between gap-6 group/item">
                                <div className="flex items-center gap-2.5">
                                    <div className="size-2.5 rounded-full shadow-[0_0_12px_currentcolor] transition-transform group-hover/item:scale-125" style={{ backgroundColor: entry.color, color: entry.color }}></div>
                                    <span className="text-[10px] font-black text-text-main/70 uppercase tracking-widest leading-none">{entry.name}</span>
                                </div>
                                <span className="text-xs font-black text-text-main tabular-nums leading-none">
                                    {entry.value.toLocaleString()}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            );
        }
        return null;
    };

    return (
        <div className="w-full h-full min-h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                    data={data}
                    margin={{ top: 20, right: 30, left: 10, bottom: 0 }}
                >
                    <defs>
                        <linearGradient id="colorPrimary" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorGreen" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorOrange" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorBlue" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorPink" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#ec4899" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#ec4899" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorIndigo" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorPurple" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#a855f7" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorRed" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorCyan" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorEmerald" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                    </defs>

                    <CartesianGrid
                        vertical={false}
                        strokeDasharray="3 3"
                        stroke="currentColor"
                        opacity={0.1}
                    />

                    <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: 'currentColor', fontSize: 10, fontWeight: 800, opacity: 0.6 }}
                        dy={10}
                        padding={{ left: 20, right: 20 }}
                    />

                    <YAxis
                        hide
                        domain={['auto', 'auto']}
                    />

                    <Tooltip
                        content={<CustomTooltip />}
                        cursor={{ stroke: 'rgba(255,255,255,0.1)', strokeWidth: 2 }}
                    />

                    {mode === 'performance' && (
                        <>
                            <Area name="Profit" type="monotone" dataKey="profit" stroke="#22c55e" strokeWidth={3} fillOpacity={1} fill="url(#colorGreen)" animationDuration={1000} />
                            <Area name="Revenue" type="monotone" dataKey="revenue" stroke="#f59e0b" strokeWidth={4} fillOpacity={1} fill="url(#colorPrimary)" activeDot={{ r: 6 }} animationDuration={1500} />
                            <Line name="Giveaway" type="monotone" dataKey="discount" stroke="#f59e0b" strokeWidth={2} strokeDasharray="3 3" dot={false} animationDuration={1800} />
                            <Line name="Orders" type="monotone" dataKey="orders" stroke="#3b82f6" strokeWidth={2} strokeDasharray="5 5" dot={false} animationDuration={2000} />
                        </>
                    )}

                    {mode === 'liquidity' && (
                        <>
                            <Area name="Khata" type="monotone" dataKey="ledger" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorBlue)" animationDuration={1000} />
                            <Area name="Online" type="monotone" dataKey="online" stroke="#f97316" strokeWidth={2} fillOpacity={1} fill="url(#colorOrange)" animationDuration={1500} />
                            <Area name="Cash" type="monotone" dataKey="cash" stroke="#22c55e" strokeWidth={3} fillOpacity={1} fill="url(#colorGreen)" animationDuration={2000} />
                        </>
                    )}

                    {mode === 'logistics' && (
                        <>
                            <Area name="Dining" type="monotone" dataKey="dineIn" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorEmerald)" animationDuration={1000} />
                            <Area name="Delivery" type="monotone" dataKey="delivery" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorIndigo)" animationDuration={1500} />
                            <Area name="Kiosk/Web" type="monotone" dataKey="kiosk" stroke="#ec4899" strokeWidth={2} fillOpacity={1} fill="url(#colorPink)" animationDuration={1800} />
                            <Line name="Pickup" type="monotone" dataKey="takeaway" stroke="#f59e0b" strokeWidth={2} strokeDasharray="3 3" animationDuration={2000} />
                        </>
                    )}

                    {mode === 'segmentation' && (
                        <>
                            <Area name="Dine-in Rev" type="monotone" dataKey="dineInRev" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorEmerald)" animationDuration={1000} />
                            <Area name="Delivery Rev" type="monotone" dataKey="deliveryRev" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorIndigo)" animationDuration={1500} />
                            <Area name="Kiosk Rev" type="monotone" dataKey="kioskRev" stroke="#ec4899" strokeWidth={2} fillOpacity={1} fill="url(#colorPink)" animationDuration={1800} />
                            <Area name="Pickup Rev" type="monotone" dataKey="takeawayRev" stroke="#f59e0b" strokeWidth={2} fillOpacity={1} fill="url(#colorOrange)" animationDuration={2000} />
                        </>
                    )}

                    {mode === 'settlement' && (
                        <>
                            <Area name="Paid Rev" type="monotone" dataKey="paidRev" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorEmerald)" animationDuration={1000} />
                            <Area name="Unpaid/Pending" type="monotone" dataKey="unpaidRev" stroke="#ef4444" strokeWidth={2} fillOpacity={1} fill="url(#colorRed)" animationDuration={1500} />
                        </>
                    )}

                    {mode === 'origination' && (
                        <>
                            <Area name="Web Portal" type="monotone" dataKey="webOrders" stroke="#06b6d4" strokeWidth={3} fillOpacity={1} fill="url(#colorCyan)" animationDuration={1000} />
                            <Area name="Staff Entry" type="monotone" dataKey="staffOrders" stroke="#a855f7" strokeWidth={2} fillOpacity={1} fill="url(#colorPurple)" animationDuration={1500} />
                        </>
                    )}

                    {mode === 'status' && (
                        <>
                            <Area name="Completed" type="monotone" dataKey="completedCount" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorEmerald)" animationDuration={1000} />
                            <Area name="Cancelled" type="monotone" dataKey="cancelledCount" stroke="#ef4444" strokeWidth={2} fillOpacity={1} fill="url(#colorRed)" animationDuration={1500} />
                            <Area name="Rejected/Returned" type="monotone" dataKey="rejectedCount" stroke="#f59e0b" strokeWidth={2} fillOpacity={1} fill="url(#colorOrange)" animationDuration={2000} />
                        </>
                    )}

                    {mode === 'source' && (
                        <>
                            <Area name="Synced (Confirmed)" type="monotone" dataKey="srcBoth" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorEmerald)" animationDuration={1000} />
                            <Area name="Cloud Original" type="monotone" dataKey="srcCloud" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorBlue)" animationDuration={1500} />
                            <Area name="Offline Captured" type="monotone" dataKey="srcLocal" stroke="#f59e0b" strokeWidth={2} fillOpacity={1} fill="url(#colorOrange)" animationDuration={2000} />
                        </>
                    )}

                    {mode === 'partner' && (
                        <>
                            <Area name="Direct Sales" type="monotone" dataKey="pRev_Direct" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorEmerald)" animationDuration={1000} />
                            <Area name="Foodpanda" type="monotone" dataKey="pRev_Foodpanda" stroke="#ec4899" strokeWidth={3} fillOpacity={1} fill="url(#colorPink)" animationDuration={1500} />
                            <Area name="Others" type="monotone" dataKey="pRev_Others" stroke="#f59e0b" strokeWidth={2} fillOpacity={1} fill="url(#colorOrange)" animationDuration={2000} />
                        </>
                    )}

                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}
