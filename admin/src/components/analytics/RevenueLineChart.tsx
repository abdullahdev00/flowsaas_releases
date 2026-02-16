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
    dineIn: number;
    delivery: number;
    takeaway: number;
    [key: string]: any;
}

interface RevenueLineChartProps {
    data: DataPoint[];
    mode?: 'performance' | 'liquidity' | 'logistics';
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
                                    {['orders', 'dining', 'delivery', 'pickup'].includes(entry.name?.toLowerCase())
                                        ? entry.value.toLocaleString()
                                        : entry.value.toLocaleString('en-US', { style: 'currency', currency: 'PKR', minimumFractionDigits: 0 })}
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
                    </defs>

                    <CartesianGrid
                        vertical={false}
                        strokeDasharray="3 3"
                        stroke="rgba(255,255,255,0.05)"
                    />

                    <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 800 }}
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
                            <Area name="Dining" type="monotone" dataKey="dineIn" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorGreen)" animationDuration={1000} />
                            <Area name="Delivery" type="monotone" dataKey="delivery" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorBlue)" animationDuration={1500} />
                            <Line name="Pickup" type="monotone" dataKey="takeaway" stroke="#f59e0b" strokeWidth={2} strokeDasharray="3 3" animationDuration={2000} />
                        </>
                    )}
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}
