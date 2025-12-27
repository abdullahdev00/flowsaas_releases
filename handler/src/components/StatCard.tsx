import type { LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';

interface StatCardProps {
    label: string;
    value: string;
    trend?: string;
    trendUp?: boolean;
    icon: LucideIcon;
    color?: 'gold' | 'green' | 'blue' | 'purple';
}

export default function StatCard({ label, value, trend, trendUp, icon: Icon, color = 'gold' }: StatCardProps) {
    const colorMap = {
        gold: 'text-gold bg-gold/5 border-gold/10',
        green: 'text-green-500 bg-green-500/5 border-green-500/10',
        blue: 'text-blue-500 bg-blue-500/5 border-blue-500/10',
        purple: 'text-purple-500 bg-purple-500/5 border-purple-500/10',
    };

    return (
        <motion.div
            whileHover={{ y: -4 }}
            className="glass-card bg-surface-light/30 border-white/5 p-6 space-y-4 group relative overflow-hidden"
        >
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity translate-x-4 -translate-y-4">
                <Icon size={120} />
            </div>

            <div className="flex items-center justify-between relative z-10">
                <div className={`size-12 rounded-2xl flex items-center justify-center border ${colorMap[color]}`}>
                    <Icon size={24} />
                </div>
                {trend && (
                    <div className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${trendUp ? 'text-green-500 bg-green-500/10' : 'text-red-500 bg-red-500/10'}`}>
                        {trendUp ? '↑' : '↓'} {trend}
                    </div>
                )}
            </div>

            <div className="relative z-10">
                <p className="text-[10px] font-black uppercase text-gray-500 tracking-widest mb-1">{label}</p>
                <h3 className="text-3xl font-black text-white tracking-tight">{value}</h3>
            </div>
        </motion.div>
    );
}
