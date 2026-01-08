import { LayoutDashboard, Users, CreditCard, Settings as SettingsIcon, Shield, Save, Database, Globe, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'

const Settings = () => {
    return (
        <div className="min-h-screen bg-dark flex">
            {/* Sidebar */}
            <aside className="w-64 border-r border-white/5 flex flex-col p-6 space-y-8">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                        <Shield className="w-5 h-5 text-black" />
                    </div>
                    <span className="text-xl font-bold tracking-tight">TechDine</span>
                </div>

                <nav className="flex-1 space-y-2">
                    <Link to="/dashboard">
                        <NavItem icon={LayoutDashboard} label="Dashboard" />
                    </Link>
                    <Link to="/clients">
                        <NavItem icon={Users} label="Clients" />
                    </Link>
                    <Link to="/billing">
                        <NavItem icon={CreditCard} label="Billing" />
                    </Link>
                    <NavItem icon={SettingsIcon} label="Global Config" active />
                </nav>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-auto">
                <header className="h-20 border-b border-white/5 flex items-center justify-between px-8 bg-surface/50 backdrop-blur-md sticky top-0 z-10">
                    <h1 className="text-lg font-bold">Protocol Overrides</h1>
                    <button className="h-10 px-4 rounded-lg bg-primary text-black font-bold flex items-center gap-2 hover:bg-primary-light transition-all shadow-lg shadow-primary/20">
                        <Save className="w-4 h-4" /> Save Master Changes
                    </button>
                </header>

                <div className="p-8 max-w-4xl space-y-12">
                    <section className="space-y-6">
                        <div className="flex items-center gap-3 text-primary">
                            <Database className="w-5 h-5" />
                            <h2 className="text-xl font-bold uppercase tracking-tight">Infrastructure Core</h2>
                        </div>
                        <div className="grid grid-cols-1 gap-4">
                            <ConfigItem label="Empire Sync Interval" value="5 minutes" description="Frequency of global state synchronization with client nodes." />
                            <ConfigItem label="Default Provisioning Tier" value="Trial" description="The starting plan for newly initialized restaurants." />
                            <ConfigItem label="Automated Backups" value="Enabled" description="Redundant snapshots of client Firestore data." />
                        </div>
                    </section>

                    <section className="space-y-6">
                        <div className="flex items-center gap-3 text-blue-500">
                            <Globe className="w-5 h-5" />
                            <h2 className="text-xl font-bold uppercase tracking-tight">Deployment Defaults</h2>
                        </div>
                        <div className="grid grid-cols-1 gap-4">
                            <ConfigItem label="Region Policy" value="US Central (Iowa)" description="Primary compute region for edge functions and hosting." />
                            <ConfigItem label="SSL Protocol" value="Strict (HSTS)" description="Encryption standard for all client subdomains." />
                        </div>
                    </section>

                    <section className="space-y-6">
                        <div className="flex items-center gap-3 text-orange-500">
                            <Zap className="w-5 h-5" />
                            <h2 className="text-xl font-bold uppercase tracking-tight">Feature Beta Gates</h2>
                        </div>
                        <div className="p-6 rounded-3xl bg-white/5 border border-white/10 space-y-4">
                            <p className="text-sm text-gray-400">These features are globally available but can be toggled per client in the Provisioning section.</p>
                            <div className="flex flex-wrap gap-3">
                                <span className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-gray-300">AI Analytics v2 (Hidden)</span>
                                <span className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-gray-300">Multi-Currency (Beta)</span>
                                <span className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-gray-300">Kitchen Display v3</span>
                            </div>
                        </div>
                    </section>
                </div>
            </main>
        </div>
    )
}

const NavItem = ({ icon: Icon, label, active = false }: any) => (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer transition-all ${active ? 'bg-primary text-black font-bold shadow-lg shadow-primary/20' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}>
        <Icon className="w-5 h-5" />
        <span className="text-sm">{label}</span>
    </div>
)

const ConfigItem = ({ label, value, description }: any) => (
    <div className="p-6 rounded-2xl bg-surface border border-white/5 flex items-center justify-between group hover:border-white/10 transition-all">
        <div className="space-y-1">
            <div className="font-bold text-gray-200">{label}</div>
            <div className="text-sm text-gray-500">{description}</div>
        </div>
        <div className="flex items-center gap-4">
            <span className="font-mono text-sm px-3 py-1 rounded bg-dark border border-white/5 text-primary">{value}</span>
            <button className="text-xs font-bold text-gray-600 hover:text-white uppercase tracking-widest transition-colors">Modify</button>
        </div>
    </div>
)

export default Settings
