import { Wallet, AlertCircle, CookingPot, CheckCircle2, RotateCcw } from 'lucide-react';

interface OrderStatsProps {
    waitingPayment: number;
    newOrders: number;
    inKitchen: number;
    ready: number;
    returned: number;
}

export default function OrderStats({ waitingPayment, newOrders, inKitchen, ready, returned }: OrderStatsProps) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 md:gap-6 w-full max-w-full px-1 md:px-0">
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
}

function OrderStatCard({ icon, count, label, badge, color }: any) {
    const allStyles: any = {
        primary: {
            text: 'text-primary',
            bg: 'bg-primary/10',
            border: 'border-primary/20',
            tagBg: 'bg-primary/10',
            tagText: 'text-primary',
            bar: 'bg-primary'
        },
        red: {
            text: 'text-red-600',
            bg: 'bg-red-500/10',
            border: 'border-red-500/20',
            tagBg: 'bg-red-500/10',
            tagText: 'text-red-600',
            bar: 'bg-red-500'
        },
        orange: {
            text: 'text-orange-600',
            bg: 'bg-orange-500/10',
            border: 'border-orange-500/20',
            tagBg: 'bg-orange-500/10',
            tagText: 'text-orange-600',
            bar: 'bg-orange-500'
        },
        green: {
            text: 'text-green-600',
            bg: 'bg-green-500/10',
            border: 'border-green-500/20',
            tagBg: 'bg-green-500/10',
            tagText: 'text-green-600',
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
        <div className="bg-surface p-4 md:p-6 rounded-[1.25rem] md:rounded-3xl border border-border-subtle relative overflow-hidden group hover:border-primary/30 transition-all flex flex-row md:flex-col items-center md:items-start justify-between min-h-[70px] md:min-h-[160px] min-w-0 w-full gap-4">
            <div className="flex items-center gap-4 flex-1">
                <div className={`p-2.5 md:p-3 ${styles.bg} rounded-xl md:rounded-xl ${styles.text} border ${styles.border} shrink-0`}>
                    {icon}
                </div>
                <div className="flex flex-col">
                    <h3 className="text-xl md:text-4xl font-black text-text-main tracking-tight leading-none mb-0.5 md:mb-1">{count}</h3>
                    <p className="text-text-muted text-[10px] md:text-sm font-black uppercase tracking-widest leading-none">{label}</p>
                </div>
            </div>
            <div className="shrink-0 flex items-center gap-2">
                <span className={`text-[9px] md:text-[10px] font-black uppercase tracking-widest ${styles.tagText} ${styles.tagBg} px-2 py-1 rounded-lg whitespace-nowrap`}>
                    {badge}
                </span>
            </div>
            <div className={`absolute bottom-0 left-0 w-full h-1 ${styles.bar} opacity-20 group-hover:opacity-100 transition-all`}></div>
        </div>
    );
}
