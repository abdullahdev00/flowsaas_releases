import React from 'react';
import { Save, Database, Globe, Zap } from 'lucide-react';
import { Button } from '../components/shared/Button';

const Settings: React.FC = () => {
    return (
        <div className="space-y-12">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-bold tracking-tight">Protocol Overrides</h1>
                    <p className="text-gray-500 mt-2">Adjusting the global logic gates of the Empire.</p>
                </div>
                <Button variant="primary" leftIcon={<Save size={20} />}>Save Master Changes</Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                {/* Infrastructure Core */}
                <section className="space-y-6">
                    <div className="flex items-center gap-3 text-primary">
                        <Database size={24} />
                        <h2 className="text-xl font-bold uppercase tracking-tight">Infrastructure Core</h2>
                    </div>
                    <div className="space-y-4">
                        <ConfigItem label="Empire Sync Interval" value="5 minutes" description="Frequency of global state synchronization with client nodes." />
                        <ConfigItem label="Default Provisioning Tier" value="Trial" description="The starting plan for newly initialized restaurants." />
                        <ConfigItem label="Automated Backups" value="Enabled" description="Redundant snapshots of client Firestore data." />
                    </div>
                </section>

                {/* Deployment Defaults */}
                <section className="space-y-6">
                    <div className="flex items-center gap-3 text-blue-500">
                        <Globe size={24} />
                        <h2 className="text-xl font-bold uppercase tracking-tight">Deployment Defaults</h2>
                    </div>
                    <div className="space-y-4">
                        <ConfigItem label="Region Policy" value="US Central (Iowa)" description="Primary compute region for edge functions and hosting." />
                        <ConfigItem label="SSL Protocol" value="Strict (HSTS)" description="Encryption standard for all client subdomains." />
                    </div>
                </section>

                {/* Feature Beta Gates */}
                <section className="lg:col-span-2 space-y-6">
                    <div className="flex items-center gap-3 text-orange-500">
                        <Zap size={24} />
                        <h2 className="text-xl font-bold uppercase tracking-tight">Feature Beta Gates</h2>
                    </div>
                    <div className="p-8 rounded-[2.5rem] bg-white/[0.02] border border-white/5 space-y-6">
                        <p className="text-sm text-gray-500 leading-relaxed font-medium">These features are globally available but can be toggled per client in the Provisioning section. Activating them here enables them in the registry but does not force them onto existing nodes.</p>
                        <div className="flex flex-wrap gap-4">
                            {['AI Analytics v2', 'Multi-Currency', 'Kitchen Display v3', 'Inventory Guard', 'White-Label Branding'].map((feature) => (
                                <div key={feature} className="px-5 py-2.5 rounded-2xl bg-surface border border-white/5 text-xs font-bold text-gray-300 flex items-center gap-3 group hover:border-primary/30 transition-all cursor-pointer">
                                    <div className="w-2 h-2 rounded-full bg-gray-600 group-hover:bg-primary" />
                                    {feature}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
};

const ConfigItem = ({ label, value, description }: { label: string; value: string; description: string }) => (
    <div className="p-8 rounded-[2rem] bg-surface border border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-6 group hover:border-white/10 transition-all shadow-xl shadow-black/20">
        <div className="space-y-2">
            <div className="font-bold text-white text-lg">{label}</div>
            <div className="text-xs text-gray-500 font-medium leading-relaxed">{description}</div>
        </div>
        <div className="flex items-center gap-6">
            <span className="font-mono text-xs px-4 py-2 rounded-xl bg-dark border border-white/5 text-primary font-bold">{value}</span>
            <button className="text-[10px] font-black text-gray-600 hover:text-white uppercase tracking-[0.2em] transition-colors border-b border-transparent hover:border-white">Modify</button>
        </div>
    </div>
);

export default Settings;
