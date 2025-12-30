import { Rocket, ShieldCheck, Database, MessageSquare, Globe, Settings, MoreVertical, type LucideIcon } from 'lucide-react';
import type { Client } from '../types';
import { motion } from 'framer-motion';

interface Props {
    client: Client;
    onDeploy: (id: string) => void;
    onViewConfig: (client: Client) => void;
}

export default function ClientListItem({ client, onDeploy, onViewConfig }: Props) {
    const statusColors = {
        Active: 'bg-green-500/10 text-green-500 border-green-500/20',
        Deploying: 'bg-gold/10 text-gold border-gold/20 animate-pulse',
        Paused: 'bg-gray-500/10 text-gray-500 border-gray-500/20',
        Error: 'bg-red-500/10 text-red-500 border-red-500/20',
        Idle: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
    };

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-surface-light/30 border border-white/5 rounded-[2rem] p-6 hover:border-gold/30 hover:bg-surface-light/50 transition-all group"
        >
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-8">
                {/* Basic Info */}
                <div className="flex items-center gap-6">
                    <div className="size-16 rounded-3xl bg-black border border-white/5 flex items-center justify-center relative overflow-hidden group-hover:gold-gradient transition-all duration-500">
                        <span className="text-2xl font-black text-gold group-hover:text-black transition-colors">{client.name[0]}</span>
                        <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-10" />
                    </div>

                    <div className="space-y-1">
                        <div className="flex items-center gap-3">
                            <h3 className="text-xl font-black text-white tracking-tight uppercase">{client.name}</h3>
                            <span className={`px-2 py-0.5 rounded-lg text-[8px] font-black uppercase tracking-widest border ${statusColors[client.status as keyof typeof statusColors]}`}>
                                {client.status}
                            </span>
                        </div>
                        <p className="font-mono text-[10px] text-gray-500">{client.projectId}</p>
                        <div className="flex gap-2 pt-2">
                            <span className="px-2 py-1 rounded-lg bg-white/5 text-gray-400 text-[8px] font-black uppercase tracking-widest border border-white/5">
                                {client.plan} Plan
                            </span>
                            <span className="px-2 py-1 rounded-lg bg-gold/5 text-gold text-[8px] font-black uppercase tracking-widest border border-gold/10">
                                v{client.version}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Feature Matrix - The "Gating" UI */}
                <div className="flex items-center gap-8 border-l border-white/5 pl-8">
                    <div className="grid grid-cols-5 gap-6">
                        <FeatureIcon active={client.features.points} icon={ShieldCheck} label="Points" />
                        <FeatureIcon active={client.features.inventory} icon={Database} label="Stock" />
                        <FeatureIcon active={client.features.sms} icon={MessageSquare} label="SMS" />
                        <FeatureIcon active={client.features.onlineOrdering} icon={Globe} label="Web" />
                        <FeatureIcon active={client.features.mobileApp} icon={Rocket} label="App" />
                    </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-4">
                    <div className="text-right mr-4 hidden xxl:block">
                        <p className="text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1">Last Deployment</p>
                        <p className="text-xs font-bold text-white uppercase">{client.lastDeployed || 'Never'}</p>
                    </div>

                    <button
                        onClick={() => onDeploy(client.id)}
                        className="flex items-center gap-2 px-6 py-3 bg-gold text-black rounded-2xl font-black uppercase text-[10px] tracking-widest hover:scale-105 transition-all shadow-lg shadow-gold/20 disabled:opacity-50"
                        disabled={client.status === 'Deploying'}
                    >
                        <Rocket size={14} strokeWidth={3} />
                        Push Build
                    </button>

                    <button
                        onClick={() => onViewConfig(client)}
                        className="size-11 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                    >
                        <Settings size={18} />
                    </button>

                    <button className="size-11 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer">
                        <MoreVertical size={18} />
                    </button>
                </div>
            </div>
        </motion.div>
    );
}

function FeatureIcon({ active, icon: Icon, label }: { active: boolean, icon: LucideIcon, label: string }) {
    return (
        <div className="flex flex-col items-center gap-2 group/icon">
            <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${active ? 'bg-gold/10 text-gold border border-gold/20 shadow-[0_0_15px_rgba(212,175,55,0.05)]' : 'bg-white/[0.02] text-gray-800 border border-white/5 opacity-50'}`}>
                <Icon size={18} />
            </div>
            <span className={`text-[8px] font-black uppercase tracking-widest ${active ? 'text-gray-400' : 'text-gray-800'}`}>{label}</span>
        </div>
    );
}
