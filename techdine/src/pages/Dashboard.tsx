import React, { useState, useEffect } from 'react';
import {
    Users,
    Box,
    CreditCard,
    ArrowUpRight,
    Search,
    Plus,
    Loader2,
    Zap,
    ShieldAlert
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { clientService, Client } from '../services/clientService';
import { Button } from '../components/shared/Button';
import { Badge } from '../components/shared/Badge';

const Dashboard: React.FC = () => {
    const [clients, setClients] = useState<Client[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const data = await clientService.getAllClients();
            setClients(data);
        } catch (err) {
            console.error('Error loading dashboard data:', err);
        } finally {
            setLoading(false);
        }
    };

    const isExpired = (expiryDate: any) => {
        const date = expiryDate?.toDate ? expiryDate.toDate() : new Date(expiryDate);
        return date < new Date();
    };

    const activeClients = clients.filter(c => c.status === 'active' && !isExpired(c.plan.expiryDate)).length;
    const expiredClients = clients.filter(c => isExpired(c.plan.expiryDate)).length;
    const totalRevenue = clients.reduce((acc, c) => acc + (c.paymentHistory?.reduce((a, p) => a + p.amount, 0) || 0), 0);

    const stats = [
        { label: 'Network Nodes', value: clients.length, icon: Users, color: 'text-blue-500', bg: 'bg-blue-500/10' },
        { label: 'Active Channels', value: activeClients, icon: Box, color: 'text-primary', bg: 'bg-primary/10' },
        { label: 'Empire Revenue', value: `₨ ${totalRevenue.toLocaleString()}`, icon: CreditCard, color: 'text-orange-500', bg: 'bg-orange-500/10' },
        { label: 'Locked Nodes', value: expiredClients, icon: ShieldAlert, color: 'text-red-500', bg: 'bg-red-500/10' },
    ];

    return (
        <div className="space-y-12">
            {/* Top Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-bold tracking-tight">Empire Overview</h1>
                    <p className="text-gray-500 mt-2">Unified command center for all restaurant nodes.</p>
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
                        <Button leftIcon={<Plus size={20} />}>Provision Node</Button>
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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Recent Activity */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="flex items-center justify-between px-2">
                        <h2 className="text-xl font-bold">Protocol Sync Status</h2>
                        <Link to="/clients" className="text-xs font-bold text-primary hover:underline">View All Nodes</Link>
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
                                                {client.name.charAt(0)}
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
                                                    Version Match: 100%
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

                {/* System Alerts */}
                <div className="space-y-6">
                    <h2 className="text-xl font-bold px-2">Security Audit</h2>
                    <div className="bg-gradient-to-br from-primary/10 to-transparent border border-primary/20 rounded-[2.5rem] p-8 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-all -mr-16 -mt-16" />
                        <div className="relative z-10 flex flex-col gap-6">
                            <div className="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                                <ShieldAlert className="text-black w-6 h-6" />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold">Integrity Active</h3>
                                <p className="text-sm text-gray-400 mt-2 leading-relaxed">All client clusters are currently being monitored for protocol violations. Firestore sync is live.</p>
                            </div>
                            <Button variant="primary" className="w-full">Initiate Protocol Check</Button>
                        </div>
                    </div>

                    <div className="p-6 bg-surface border border-white/5 rounded-[2.5rem] flex items-center gap-4">
                        <div className="flex -space-x-3">
                            {[1, 2, 3].map(i => (
                                <div key={i} className="w-10 h-10 rounded-full border-4 border-dark bg-surface flex items-center justify-center text-[10px] font-bold">
                                    {String.fromCharCode(64 + i)}
                                </div>
                            ))}
                        </div>
                        <div className="text-xs text-gray-500 font-bold uppercase tracking-widest">
                            3 Nodes Pending Sync
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
