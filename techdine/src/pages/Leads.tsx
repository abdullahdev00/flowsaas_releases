import React, { useState } from 'react';
import {
    Search,
    Flame,
    Users,
    Loader2,
    Calendar,
    Phone,
    Mail,
    Store,
    ArrowUpRight
} from 'lucide-react';
import { Badge } from '../components/shared/Badge';
import { Button } from '../components/shared/Button';
import { useTechDine } from '../context/TechDineContext';

const Leads: React.FC = () => {
    const { leads, loading, refreshData } = useTechDine();
    const [searchQuery, setSearchQuery] = useState('');

    const filteredLeads = leads.filter(lead =>
        (lead.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (lead.restaurant || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (lead.email || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="space-y-10 pb-20">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h2 className="text-2xl font-black uppercase tracking-tight flex items-center gap-3">
                        <Flame className="text-primary animate-pulse" /> Marketing Hub
                    </h2>
                    <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-widest font-bold">Potential leads and demo requests from the marketing platform.</p>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary transition-colors" size={16} />
                        <input
                            placeholder="Search leads..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-10 bg-surface border border-white/5 rounded-xl pl-10 pr-4 outline-none focus:border-primary/30 transition-all text-[11px]"
                        />
                    </div>
                    <Button size="sm" variant="outline" onClick={refreshData} disabled={loading}>
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Refresh Registry'}
                    </Button>
                </div>
            </div>

            {/* Leads Table */}
            <div className="bg-surface border border-white/5 rounded-[1.5rem] overflow-hidden shadow-2xl">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr className="border-b border-white/5 bg-white/[0.02]">
                                <th className="px-6 py-4 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Prospect</th>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Restaurant Entity</th>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Contact Info</th>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Registry Date</th>
                                <th className="px-6 py-4 text-right text-[10px] font-black text-gray-500 uppercase tracking-widest">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center">
                                        <div className="flex flex-col items-center gap-4">
                                            <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                            <span className="text-gray-500 font-bold uppercase tracking-widest text-xs">Scanning Digital Footprints...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredLeads.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center text-gray-500 font-bold uppercase tracking-widest text-xs">No leads recorded in the system.</td>
                                </tr>
                            ) : filteredLeads.map((lead) => (
                                <tr key={lead.id} className="group hover:bg-white/[0.02] transition-all">
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-black text-xs border border-primary/20">
                                                {(lead.name || '?').charAt(0).toUpperCase()}
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-sm font-black text-white">{lead.name}</span>
                                                <span className="text-[9px] text-gray-500 uppercase font-bold tracking-widest opacity-60">Potential Partner</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <Store size={14} className="text-gray-600" />
                                            <span className="text-xs font-bold text-gray-300">{lead.restaurant}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2 text-primary font-bold text-[10px]">
                                                <Mail size={10} /> {lead.email}
                                            </div>
                                            <div className="flex items-center gap-2 text-gray-400 font-mono text-[10px]">
                                                <Phone size={10} /> {lead.phone}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2 text-gray-500">
                                            <Calendar size={12} />
                                            <span className="text-[10px] font-bold">
                                                {lead.timestamp?.toDate().toLocaleDateString('en-GB') || 'Unknown'}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <Badge variant="primary" className="h-6 px-3 text-[9px] font-black uppercase tracking-widest">
                                            New Lead
                                        </Badge>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-6 bg-surface border border-white/5 rounded-3xl group hover:border-primary/20 transition-all">
                    <div className="flex items-center justify-between mb-4">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                            <Users size={20} />
                        </div>
                        <ArrowUpRight size={16} className="text-gray-700" />
                    </div>
                    <div className="text-2xl font-black text-white">{leads.length}</div>
                    <div className="text-[10px] text-gray-500 uppercase font-black tracking-widest mt-1">Total Digital Leads</div>
                </div>

                <div className="p-6 bg-surface border border-white/5 rounded-3xl opacity-50">
                    <div className="flex items-center justify-between mb-4">
                        <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-500 border border-orange-500/20">
                            <Flame size={20} />
                        </div>
                    </div>
                    <div className="text-2xl font-black text-white">0</div>
                    <div className="text-[10px] text-gray-500 uppercase font-black tracking-widest mt-1">High Conversion Probability</div>
                </div>

                <div className="p-6 bg-surface border border-white/5 rounded-3xl opacity-50">
                    <div className="flex items-center justify-between mb-4">
                        <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center text-green-500 border border-green-500/20">
                            <ArrowUpRight size={20} />
                        </div>
                    </div>
                    <div className="text-2xl font-black text-white">0%</div>
                    <div className="text-[10px] text-gray-500 uppercase font-black tracking-widest mt-1">Conversion Metric</div>
                </div>
            </div>
        </div>
    );
};

export default Leads;
