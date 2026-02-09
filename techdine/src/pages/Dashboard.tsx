import React from 'react';
import {
    Users,
    Box,
    CreditCard,
    ArrowUpRight,
    Search,
    Plus,
    Loader2,
    Zap,
    Flame
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Button } from '../components/shared/Button';
import { Badge } from '../components/shared/Badge';
import { useTechDine } from '../context/TechDineContext';

const Dashboard: React.FC = () => {
    const { clients, leadsCount, loading } = useTechDine();

    const isExpired = (expiryDate: any) => {
        const date = expiryDate?.toDate ? expiryDate.toDate() : new Date(expiryDate);
        return date < new Date();
    };

    const activeClients = clients.filter(c => c.status === 'active' && !isExpired(c.plan?.expiryDate)).length;
    const totalRevenue = clients.reduce((acc, c) => acc + (c.paymentHistory?.reduce((a, p) => a + p.amount, 0) || 0), 0);

    const stats = [
        { label: 'Total Clients', value: clients.length, icon: Users, color: 'text-blue-500', bg: 'bg-blue-500/10' },
        { label: 'Active Stores', value: activeClients, icon: Box, color: 'text-primary', bg: 'bg-primary/10' },
        { label: 'Marketing Leads', value: leadsCount, icon: Flame, color: 'text-orange-400', bg: 'bg-orange-400/10' },
        { label: 'Total Revenue', value: `₨ ${totalRevenue.toLocaleString()}`, icon: CreditCard, color: 'text-green-500', bg: 'bg-green-500/10' },
    ];

    return (
        <div className="space-y-12">
            {/* Top Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-bold tracking-tight">Main Overview</h1>
                    <p className="text-gray-500 mt-2">Central control for all client stores.</p>
                </div>
                <div className="flex items-center gap-4">
                    <div className="relative group flex-1 md:w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary transition-colors" size={20} />
                        <input
                            placeholder="Search protocol IDs..."
                            className="w-full h-12 bg-surface border border-white/5 rounded-2xl pl-12 pr-4 outline-none focus:border-primary/30 transition-all text-sm"
                        />
                    </div>
                    <Link to="/clients">
                        <Button leftIcon={<Plus size={20} />}>Add New Client</Button>
                    </Link>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {stats.map((stat, idx) => (
                    <motion.div
                        key={idx}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: idx * 0.1 }}
                        className="p-8 rounded-[2rem] bg-surface border border-white/5 hover:border-primary/20 transition-all group"
                    >
                        <div className="flex items-start justify-between">
                            <div className={`p-4 rounded-2xl ${stat.bg} ${stat.color}`}>
                                <stat.icon size={24} />
                            </div>
                            <div className="flex items-center gap-1 text-[10px] font-bold text-primary bg-primary/10 px-2 py-1 rounded-full">
                                <ArrowUpRight size={12} />
                                +12%
                            </div>
                        </div>
                        <div className="mt-6">
                            <div className="text-3xl font-bold font-mono tracking-tighter">
                                {loading ? <div className="h-9 w-24 bg-white/5 rounded-lg animate-pulse" /> : stat.value}
                            </div>
                            <div className="text-xs text-gray-500 font-bold uppercase tracking-widest mt-2">{stat.label}</div>
                        </div>
                    </motion.div>
                ))}
            </div>

            {/* Bottom Grid */}
            <div className="grid grid-cols-1 gap-8">
                {/* Recent Activity */}
                <div className="space-y-6">
                    <div className="flex items-center justify-between px-2">
                        <h2 className="text-xl font-bold">Client Sync Status</h2>
                        <Link to="/clients" className="text-xs font-bold text-primary hover:underline">View All Clients</Link>
                    </div>

                    <div className="bg-surface border border-white/5 rounded-[2.5rem] overflow-hidden">
                        {loading ? (
                            <div className="p-20 flex flex-col items-center gap-4">
                                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                <span className="text-gray-500 font-bold uppercase tracking-widest text-xs">Syncing Empire Data...</span>
                            </div>
                        ) : clients.length === 0 ? (
                            <div className="p-20 text-center text-gray-500 font-medium">No nodes detected in the network.</div>
                        ) : (
                            <div className="divide-y divide-white/5">
                                {clients.slice(0, 5).map((client) => (
                                    <div key={client.id} className="p-6 hover:bg-white/[0.02] transition-colors flex items-center justify-between group">
                                        <div className="flex items-center gap-5">
                                            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary/20 via-transparent to-transparent flex items-center justify-center font-bold text-primary text-xl border border-primary/10">
                                                {(client.name || '?').charAt(0)}
                                            </div>
                                            <div>
                                                <div className="font-bold text-lg flex items-center gap-3">
                                                    {client.name}
                                                    <Badge variant={client.plan?.expiryDate && isExpired(client.plan.expiryDate) ? 'danger' : 'success'}>
                                                        {client.plan?.type || 'Standard'}
                                                    </Badge>
                                                </div>
                                                <div className="text-xs text-gray-500 font-mono mt-1 opacity-60">
                                                    ID: {client.id} • Admin {client.versions?.admin || 'v1.0.0'}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-8">
                                            <div className="hidden md:block text-right">
                                                <div className={`text-sm font-bold ${client.plan?.expiryDate && isExpired(client.plan.expiryDate) ? 'text-red-500' : 'text-primary'}`}>
                                                    {client.plan?.expiryDate && isExpired(client.plan.expiryDate) ? 'LOCKED' : 'SYNCHRONIZED'}
                                                </div>
                                                <div className="text-[10px] text-gray-500 uppercase font-bold tracking-widest mt-1">
                                                    Status: Stable
                                                </div>
                                            </div>
                                            <button className="p-3.5 rounded-2xl bg-white/5 opacity-0 group-hover:opacity-100 transition-all hover:bg-primary hover:text-black hover:rotate-12 transform">
                                                <Zap size={20} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

            </div>
        </div>
    );
};

export default Dashboard;
