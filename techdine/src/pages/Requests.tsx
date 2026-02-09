import React, { useState } from 'react';
import {
    Search,
    Users,
    Loader2,
    Calendar,
    History,
    CheckCircle2,
    Box,
    ChevronRight
} from 'lucide-react';
import { clientService, ClientRequest } from '../services/clientService';
import { Badge } from '../components/shared/Badge';
import { SlideOver } from '../components/shared/SlideOver';
import { useTechDine, FlattenedRequest } from '../context/TechDineContext';

const Requests: React.FC = () => {
    const { requests, loading, refreshData } = useTechDine();
    const [updatingRequestId, setUpdatingRequestId] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'in_progress'>('all');

    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState<FlattenedRequest | null>(null);

    const handleStatusChange = async (clientId: string, requestId: string, newStatus: ClientRequest['status']) => {
        setUpdatingRequestId(requestId);
        try {
            const client = await clientService.getClient(clientId);
            if (!client) return;

            const updatedRequests = client.requests.map(req =>
                req.id === requestId ? { ...req, status: newStatus } : req
            );

            await clientService.updateClient(clientId, { requests: updatedRequests });
            await refreshData();

            if (selectedRequest?.id === requestId) {
                setSelectedRequest({ ...selectedRequest, status: newStatus });
            }
        } catch (err) {
            console.error('Failed to update status:', err);
        } finally {
            setUpdatingRequestId(null);
        }
    };

    const getStatusVariant = (status: string) => {
        switch (status) {
            case 'completed': return 'success';
            case 'pending': return 'warning';
            case 'in_progress': return 'primary';
            default: return 'neutral';
        }
    };

    const filteredRequests = requests.filter(req => {
        const matchesSearch = (req.clientName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
            (req.title || '').toLowerCase().includes(searchQuery.toLowerCase());
        const matchesStatus = statusFilter === 'all' || req.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    return (
        <div className="space-y-10 pb-20">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h2 className="text-2xl font-black uppercase tracking-tight">Service Requests</h2>
                    <p className="text-[10px] text-gray-500 mt-1 uppercase tracking-widest font-bold">Protocol handling and client requirement logs.</p>
                </div>

                <div className="flex items-center gap-4">
                    <div className="flex bg-white/5 p-1 rounded-xl">
                        {(['all', 'pending', 'in_progress', 'completed'] as const).map(f => (
                            <button
                                key={f}
                                onClick={() => setStatusFilter(f)}
                                className={`px-4 h-8 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${statusFilter === f ? 'bg-primary text-black' : 'text-gray-500 hover:text-white'}`}
                            > {f.replace('_', ' ')} </button>
                        ))}
                    </div>
                    <div className="relative group w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary transition-colors" size={16} />
                        <input
                            placeholder="Search requests..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-10 bg-surface border border-white/5 rounded-xl pl-10 pr-4 outline-none focus:border-primary/30 transition-all text-[11px]"
                        />
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="bg-surface border border-white/5 rounded-[1.5rem] overflow-hidden shadow-2xl">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr className="border-b border-white/5 bg-white/[0.02]">
                                <th className="px-6 py-4 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Client Store</th>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Request Details</th>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Date Logged</th>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-gray-500 uppercase tracking-widest">Status Matrix</th>
                                <th className="px-6 py-4 text-right text-[10px] font-black text-gray-500 uppercase tracking-widest">Control</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center">
                                        <div className="flex flex-col items-center gap-4">
                                            <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                            <span className="text-gray-500 font-bold uppercase tracking-widest text-xs">Syncing logs...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredRequests.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-20 text-center text-gray-500 font-bold uppercase tracking-widest text-xs">Zero requests found.</td>
                                </tr>
                            ) : filteredRequests.map((req) => (
                                <tr
                                    key={req.id}
                                    className="group hover:bg-white/[0.02] transition-all cursor-pointer"
                                    onClick={() => {
                                        setSelectedRequest(req);
                                        setIsDetailOpen(true);
                                    }}
                                >
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="text-sm font-bold text-white group-hover:text-primary transition-colors">{req.clientName}</span>
                                            <span className="text-[9px] text-gray-500 font-mono flex items-center gap-1 opacity-60 uppercase">
                                                <Users size={9} /> {req.clientId}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-black transition-all">
                                                <Box size={14} />
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-xs font-bold text-gray-300">{req.title}</span>
                                                <span className="text-[10px] text-gray-500">ID: {req.id}</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2 text-gray-400">
                                            <Calendar size={12} className="text-gray-600" />
                                            <span className="text-[10px] font-bold">{req.createdAt.toDate().toLocaleDateString('en-GB')}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <Badge variant={getStatusVariant(req.status)} className="h-6 px-3 text-[9px] font-black uppercase tracking-widest">
                                            {req.status.replace('_', ' ')}
                                        </Badge>
                                    </td>
                                    <td className="px-6 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                                        <div className="relative inline-block text-left">
                                            <select
                                                value={req.status}
                                                onChange={(e) => handleStatusChange(req.clientId, req.id, e.target.value as any)}
                                                disabled={updatingRequestId === req.id}
                                                className="bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-[9px] font-black uppercase tracking-widest text-white outline-none focus:border-primary/50 transition-all appearance-none cursor-pointer pr-8 hover:bg-black/60"
                                            >
                                                <option value="pending">Pending</option>
                                                <option value="in_progress">In Progress</option>
                                                <option value="completed">Completed</option>
                                            </select>
                                            <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-gray-500">
                                                {updatingRequestId === req.id ? <Loader2 size={10} className="animate-spin" /> : <ChevronRight size={10} className="rotate-90" />}
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Detail Sidebar */}
            <SlideOver
                isOpen={isDetailOpen}
                onClose={() => setIsDetailOpen(false)}
                title="Request Audit Trail"
                description={`Tracking workflow for ID: ${selectedRequest?.id}`}
            >
                {selectedRequest && (
                    <div className="space-y-10 pb-10">
                        {/* Status Hero */}
                        <div className="p-8 rounded-[2rem] bg-gradient-to-br from-primary/10 via-transparent to-transparent border border-primary/5">
                            <div className="flex items-center justify-between mb-6">
                                <Badge variant={getStatusVariant(selectedRequest.status)} className="h-8 px-4 text-xs font-black uppercase tracking-widest">
                                    {selectedRequest.status.replace('_', ' ')}
                                </Badge>
                                <div className="text-[10px] text-gray-500 font-mono">{selectedRequest.createdAt.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}</div>
                            </div>
                            <h3 className="text-2xl font-black text-white leading-tight mb-2">{selectedRequest.title}</h3>
                            <div className="flex items-center gap-2 text-gray-500 font-bold uppercase tracking-widest text-[10px]">
                                <Users size={12} /> {selectedRequest.clientName} ({selectedRequest.clientId})
                            </div>
                        </div>

                        {/* Description */}
                        <section className="space-y-4 px-2">
                            <div className="flex items-center gap-2 text-primary font-bold uppercase tracking-[0.2em] text-[10px]">
                                <History size={12} /> Log Description
                            </div>
                            <div className="bg-white/5 rounded-2xl border border-white/5 p-6 border-l-4 border-l-primary">
                                <p className="text-gray-300 text-sm leading-relaxed italic">
                                    "{selectedRequest.description || 'No manual log description provided for this protocol entry. This is a system-generated or basic service request.'}"
                                </p>
                            </div>
                        </section>

                        {/* Audit Timeline */}
                        <section className="space-y-6 px-2">
                            <div className="flex items-center gap-2 text-primary font-bold uppercase tracking-[0.2em] text-[10px]">
                                <CheckCircle2 size={12} /> Execution History
                            </div>
                            <div className="space-y-6 relative ml-4">
                                <div className="absolute left-[-17px] top-2 bottom-2 w-[2px] bg-gradient-to-b from-primary via-white/10 to-transparent" />

                                <div className="relative group">
                                    <div className="absolute left-[-21px] top-1.5 w-3 h-3 rounded-full bg-primary shadow-lg shadow-primary/20" />
                                    <div>
                                        <div className="text-xs font-bold text-white">Registry Initialization</div>
                                        <div className="text-[10px] text-gray-500 mt-1 uppercase tracking-widest leading-none">
                                            {selectedRequest.createdAt.toDate().toLocaleTimeString()} • AUTOMATED LOG
                                        </div>
                                        <div className="mt-2 text-[11px] text-gray-400">Request successfully logged in the global protocol registry.</div>
                                    </div>
                                </div>

                                <div className="relative group opacity-50">
                                    <div className="absolute left-[-21px] top-1.5 w-3 h-3 rounded-full bg-white/10" />
                                    <div>
                                        <div className="text-xs font-bold text-white">Protocol Verification</div>
                                        <div className="text-[10px] text-gray-500 mt-1 uppercase tracking-widest leading-none">PENDING SYNC</div>
                                        <div className="mt-2 text-[11px] text-gray-400">Awaiting technician approval for manual code overrider.</div>
                                    </div>
                                </div>

                                {selectedRequest.status === 'completed' && (
                                    <div className="relative group">
                                        <div className="absolute left-[-21px] top-1.5 w-3 h-3 rounded-full bg-green-500 shadow-lg shadow-green-500/20" />
                                        <div>
                                            <div className="text-xs font-bold text-white">Mission Success</div>
                                            <div className="text-[10px] text-gray-500 mt-1 uppercase tracking-widest leading-none">COMPLETED</div>
                                            <div className="mt-2 text-[11px] text-gray-400">All protocol requirements have been satisfied and deployed.</div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* Footer Action */}
                        <div className="pt-6 border-t border-white/5 px-2">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-3 block">Update Workflow Status</label>
                            <div className="grid grid-cols-3 gap-2">
                                {(['pending', 'in_progress', 'completed'] as const).map((s) => (
                                    <button
                                        key={s}
                                        onClick={() => handleStatusChange(selectedRequest.clientId, selectedRequest.id, s)}
                                        className={`h-10 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all border ${selectedRequest.status === s ? 'bg-primary text-black border-transparent' : 'bg-transparent text-gray-500 border-white/5 hover:border-primary/30'}`}
                                    >
                                        {s.replace('_', ' ')}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </SlideOver>
        </div>
    );
};

export default Requests;
