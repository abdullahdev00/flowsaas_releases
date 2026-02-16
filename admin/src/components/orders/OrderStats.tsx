import { memo } from 'react';
import { Wallet, AlertCircle, CookingPot, CheckCircle2, RotateCcw } from 'lucide-react';

interface OrderStatsProps {
    waitingPayment: number;
    newOrders: number;
    inKitchen: number;
    ready: number;
    returned: number;
}

const OrderStats = memo(({ waitingPayment, newOrders, inKitchen, ready, returned }: OrderStatsProps) => {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-6 w-full max-w-full px-1 md:px-0">
            <OrderStatCard
                icon={<Wallet className="w-5 h-5 md:w-6 md:h-6" />}
                count={waitingPayment.toString()}
                label="Waiting Payment"
                badge="At Counter"
                color="indigo"
            />
            <OrderStatCard
                icon={<AlertCircle className="w-5 h-5 md:w-6 md:h-6" />}
                count={newOrders.toString()}
                label="New Orders"
                badge="Action Needed"
                color="red"
            />
            <OrderStatCard
                icon={<CookingPot className="w-5 h-5 md:w-6 md:h-6" />}
                count={inKitchen.toString()}
                label="In Kitchen"
                badge="Cooking"
                color="orange"
            />
            <OrderStatCard
                icon={<CheckCircle2 className="w-5 h-5 md:w-6 md:h-6" />}
                count={ready.toString()}
                label="Ready"
                badge="Pickup"
                color="green"
            />
            <OrderStatCard
                icon={<RotateCcw className="w-5 h-5 md:w-6 md:h-6" />}
                count={returned.toString()}
                label="Returned"
                badge="Returns"
                color="primary"
            />
        </div>
    );
});

export default OrderStats;

interface OrderStatCardProps {
    icon: React.ReactNode;
    count: string;
    label: string;
    badge: string;
    color: 'primary' | 'red' | 'orange' | 'green' | 'indigo';
}

const OrderStatCard = memo(({ icon, count, label, badge, color }: OrderStatCardProps) => {
    const allStyles = {
        primary: {
            text: 'text-primary',
            bg: 'bg-primary/10',
            border: 'border-primary/20',
            tagBg: 'bg-primary/10',
            tagText: 'text-primary',
            bar: 'bg-primary'
        },
        red: {
            text: 'text-red-500',
            bg: 'bg-red-500/10',
            border: 'border-red-500/20',
            tagBg: 'bg-red-500/10',
            tagText: 'text-red-500',
            bar: 'bg-red-500'
        },
        orange: {
            text: 'text-orange-500',
            bg: 'bg-orange-500/10',
            border: 'border-orange-500/20',
            tagBg: 'bg-orange-500/10',
            tagText: 'text-orange-500',
            bar: 'bg-orange-500'
        },
        green: {
            text: 'text-green-500',
            bg: 'bg-green-500/10',
            border: 'border-green-500/20',
            tagBg: 'bg-green-500/10',
            tagText: 'text-green-500',
            bar: 'bg-green-500'
        },
        indigo: {
            text: 'text-indigo-500',
            bg: 'bg-indigo-500/10',
            border: 'border-indigo-500/20',
            tagBg: 'bg-indigo-500/10',
            tagText: 'text-indigo-500',
            bar: 'bg-indigo-500'
        }
    };

    const styles = allStyles[color] || allStyles.primary;

    return (
        <div className="bg-surface p-4 md:p-6 rounded-3xl border border-border-subtle relative overflow-hidden group hover:border-primary/30 transition-all flex flex-col justify-between min-h-[140px] md:min-h-[180px] w-full gap-4">
            {/* Top Row: Icon and Badge */}
            <div className="flex items-start justify-between w-full">
                <div className={`p-2.5 md:p-3 ${styles.bg} rounded-xl ${styles.text} border ${styles.border} shrink-0`}>
                    {icon}
                </div>
                <span className={`text-[10px] font-black uppercase tracking-widest ${styles.tagText} ${styles.tagBg} px-2.5 py-1 rounded-lg whitespace-nowrap`}>
                    {badge}
                </span>
            </div>

            {/* Bottom Row: Count and Label */}
            <div className="flex flex-col items-start">
                <h3 className="text-3xl md:text-5xl font-black text-text-main tracking-tight leading-none mb-1 md:mb-2">{count}</h3>
                <p className="text-text-muted text-[10px] md:text-sm font-black uppercase tracking-widest leading-none">{label}</p>
            </div>

            {/* Bottom Accent Bar */}
            <div className={`absolute bottom-0 left-0 w-full h-1 ${styles.bar} opacity-20 group-hover:opacity-100 transition-all`}></div>
        </div>
    );
});
