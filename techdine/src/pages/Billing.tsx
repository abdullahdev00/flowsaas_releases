import React, { useState, useEffect } from 'react';
import {
    CreditCard,
    Download,
    Clock,
    CheckCircle2,
    Search,
    Filter,
    Loader2
} from 'lucide-react';
import { motion } from 'framer-motion';
import { clientService, Client, PaymentRecord } from '../services/clientService';
import { Badge } from '../components/shared/Badge';
import { Button } from '../components/shared/Button';

const Billing: React.FC = () => {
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
            console.error('Error loading billing data:', err);
        } finally {
            setLoading(false);
        }
    };

    const allPayments: (PaymentRecord & { clientName: string, clientId: string })[] = clients.flatMap(c =>
        (c.paymentHistory || []).map(p => ({ ...p, clientName: c.name, clientId: c.id }))
    ).filter(p => p.date) // Ensure date exists
        .sort((a, b) => (b.date?.toDate().getTime() || 0) - (a.date?.toDate().getTime() || 0));

    const totalRevenue = allPayments.reduce((acc, p) => acc + p.amount, 0);
    const pendingRevenue = 15000; // Simulation
    const activeSubscriptions = clients.filter(c => c.status === 'active').length;

    const stats = [
        { label: 'Cumulative Revenue', value: `₨ ${totalRevenue.toLocaleString()}`, icon: CreditCard, color: 'text-primary' },
        { label: 'Active Subscriptions', value: activeSubscriptions, icon: CheckCircle2, color: 'text-blue-500' },
        { label: 'Pending Collections', value: `₨ ${pendingRevenue.toLocaleString()}`, icon: Clock, color: 'text-orange-500' },
        { label: 'System Health', value: 'Optimal', icon: CheckCircle2, color: 'text-green-500' },
    ];

    return (
        <div className="space-y-12">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-bold tracking-tight">Empire Billing</h1>
                    <p className="text-gray-500 mt-2">Monetary control and subscription management.</p>
                </div>
                <div className="flex items-center gap-4">
                    <Button variant="secondary" leftIcon={<Download size={20} />}>Export Audit Log</Button>
                    <Button variant="primary">Initiate Global Sync</Button>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {stats.map((stat, idx) => (
                    <motion.div
                        key={idx}
                        className="p-8 rounded-[2rem] bg-surface border border-white/5"
                    >
                        <div className={`p-3 w-fit rounded-xl bg-white/5 ${stat.color} mb-6`}>
                            <stat.icon size={24} />
                        </div>
                        <div className="text-2xl font-bold font-mono tracking-tight">{stat.value}</div>
                        <div className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-2">{stat.label}</div>
                    </motion.div>
                ))}
            </div>

            {/* Main Billing Table */}
            <div className="space-y-6">
                <div className="flex items-center justify-between px-2">
                    <h2 className="text-xl font-bold">Inbound Transactions</h2>
                    <div className="flex items-center gap-4">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={16} />
                            <input
                                placeholder="Search payments..."
                                className="h-10 bg-surface border border-white/5 rounded-xl pl-10 pr-4 outline-none text-xs w-64"
                            />
                        </div>
                        <Button variant="secondary" size="sm" leftIcon={<Filter size={14} />}>Filters</Button>
                    </div>
                </div>

                <div className="bg-surface border border-white/5 rounded-[2.5rem] overflow-hidden shadow-2xl">
                    <table className="w-full text-left">
                        <thead className="bg-white/[0.02] border-b border-white/5">
                            <tr>
                                <th className="px-8 py-6 text-[10px] font-bold uppercase tracking-widest text-gray-500">Transaction ID</th>
                                <th className="px-8 py-6 text-[10px] font-bold uppercase tracking-widest text-gray-500">Node Origin</th>
                                <th className="px-8 py-6 text-[10px] font-bold uppercase tracking-widest text-gray-500">Amount</th>
                                <th className="px-8 py-6 text-[10px] font-bold uppercase tracking-widest text-gray-500">Status</th>
                                <th className="px-8 py-6 text-[10px] font-bold uppercase tracking-widest text-gray-500">Timestamp</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center">
                                        <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
                                    </td>
                                </tr>
                            ) : allPayments.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center text-gray-500">No transactions recorded in current epoch.</td>
                                </tr>
                            ) : allPayments.map((payment) => (
                                <tr key={payment.id} className="hover:bg-white/[0.01] transition-colors">
                                    <td className="px-8 py-6 font-mono text-xs text-gray-400 capitalize">{payment.id.slice(0, 12)}...</td>
                                    <td className="px-8 py-6">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold">
                                                {payment.clientName.charAt(0)}
                                            </div>
                                            <span className="font-bold text-sm">{payment.clientName}</span>
                                        </div>
                                    </td>
                                    <td className="px-8 py-6 font-mono text-sm font-bold">₨ {payment.amount.toLocaleString()}</td>
                                    <td className="px-8 py-6">
                                        <Badge variant={payment.status === 'paid' ? 'success' : 'warning'}>
                                            {payment.status}
                                        </Badge>
                                    </td>
                                    <td className="px-8 py-6 text-xs text-gray-500 font-mono italic">
                                        {payment.date.toDate().toLocaleString()}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default Billing;
