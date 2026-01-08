import { useState, useEffect } from 'react'
import { LayoutDashboard, Users, CreditCard, Box, Settings, Bell, Search, Plus, Loader2, ArrowUpRight, Shield } from 'lucide-react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { clientService, Client } from '../services/clientService'

const Dashboard = () => {
    const [clients, setClients] = useState<Client[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        loadData()
    }, [])

    const loadData = async () => {
        try {
            const data = await clientService.getAllClients()
            setClients(data)
        } catch (err) {
            console.error('Error loading dashboard data:', err)
        } finally {
            setLoading(false)
        }
    }

    const totalClients = clients.length
    const activeClients = clients.filter(c => c.status === 'active').length
    // Pricing rule: 2500 PKR / month as per proposal
    const estimatedRevenue = activeClients * 2500
    const systemAlerts = clients.filter(c => c.status === 'suspended').length

    const stats = [
        { label: 'Total Clients', value: totalClients.toString(), icon: Users, color: 'text-blue-500', bg: 'bg-blue-500/10' },
        { label: 'Active Plans', value: activeClients.toString(), icon: Box, color: 'text-primary', bg: 'bg-primary/10' },
        { label: 'Monthly Revenue', value: `₨ ${estimatedRevenue.toLocaleString()}`, icon: CreditCard, color: 'text-orange-500', bg: 'bg-orange-500/10' },
        { label: 'System Alerts', value: systemAlerts.toString(), icon: Bell, color: 'text-red-500', bg: 'bg-red-500/10' },
    ]

    return (
        <div className="min-h-screen bg-dark flex">
            {/* Sidebar */}
            <aside className="w-64 border-r border-white/5 flex flex-col p-6 space-y-8">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                        <Box className="text-black w-5 h-5" />
                    </div>
                    <span className="font-bold tracking-tight">TechDine <span className="text-primary italic text-xs">Handler</span></span>
                </div>

                <nav className="flex-1 space-y-2">
                    <NavItem icon={LayoutDashboard} label="Dashboard" active />
                    <Link to="/clients">
                        <NavItem icon={Users} label="Clients" />
                    </Link>
                    <Link to="/billing">
                        <NavItem icon={CreditCard} label="Billing" />
                    </Link>
                    <Link to="/settings">
                        <NavItem icon={Box} label="Global Config" />
                    </Link>
                </nav>

                <div className="p-4 rounded-xl bg-surface border border-white/5 space-y-3">
                    <div className="text-xs text-gray-400 font-medium uppercase tracking-wider">System Status</div>
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                        <span className="text-sm font-medium">All Systems Operational</span>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-auto">
                <header className="h-20 border-b border-white/5 flex items-center justify-between px-8 bg-surface/50 backdrop-blur-md sticky top-0 z-10">
                    <div className="flex items-center gap-4 bg-surface-light px-4 py-2 rounded-xl border border-white/5 w-96 transition-all focus-within:border-primary/30">
                        <Search className="text-gray-500 w-5 h-5" />
                        <input
                            type="text"
                            placeholder="Search clients or plans..."
                            className="bg-transparent border-none outline-none text-sm w-full"
                        />
                    </div>

                    <div className="flex items-center gap-4">
                        <button className="p-2 rounded-xl hover:bg-white/5 relative">
                            <Bell className="w-5 h-5 text-gray-400" />
                            <div className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-dark" />
                        </button>
                        <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center font-bold text-primary">
                            A
                        </div>
                    </div>
                </header>

                <div className="p-8 space-y-8">
                    {/* Welcome Header */}
                    <div className="flex justify-between items-center">
                        <div>
                            <h1 className="text-3xl font-bold">Empire Overview</h1>
                            <p className="text-gray-400 mt-1">Unified control center for all restaurant nodes.</p>
                        </div>
                        <div className="flex gap-3">
                            <button className="px-4 h-11 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 font-medium transition-all">Download Report</button>
                            <Link to="/clients">
                                <button className="px-4 h-11 rounded-xl bg-primary text-black font-bold hover:bg-primary-light transition-all shadow-lg shadow-primary/10 flex items-center gap-2">
                                    <Plus className="w-5 h-5" /> Provision Client
                                </button>
                            </Link>
                        </div>
                    </div>

                    {/* Stats Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {stats.map((stat, idx) => (
                            <motion.div
                                key={idx}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.1 }}
                                className="p-6 rounded-3xl bg-surface border border-white/5 hover:border-primary/20 transition-all group"
                            >
                                <div className="flex items-start justify-between">
                                    <div className={`p-3 rounded-2xl ${stat.bg} ${stat.color}`}>
                                        <stat.icon className="w-6 h-6" />
                                    </div>
                                    <div className="flex items-center gap-1 text-xs font-medium text-primary">
                                        <ArrowUpRight className="w-3 h-3" />
                                        +4%
                                    </div>
                                </div>
                                <div className="mt-4">
                                    <div className="text-3xl font-bold font-mono tracking-tight tabular-nums">
                                        {loading ? (
                                            <div className="h-9 w-16 bg-white/5 rounded-lg animate-pulse" />
                                        ) : (
                                            stat.value
                                        )}
                                    </div>
                                    <div className="text-sm text-gray-400 font-medium mt-1">{stat.label}</div>
                                </div>
                            </motion.div>
                        ))}
                    </div>

                    {/* Dashboard Sections */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* Recent Activity */}
                        <div className="lg:col-span-2 space-y-6">
                            <h2 className="text-xl font-bold px-1">Recent Node Deployments</h2>
                            <div className="rounded-3xl bg-surface border border-white/5 overflow-hidden">
                                {loading ? (
                                    <div className="p-12 flex flex-col items-center gap-4">
                                        <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                        <span className="text-gray-500 font-medium">Syncing with Empire Nodes...</span>
                                    </div>
                                ) : clients.length === 0 ? (
                                    <div className="p-12 text-center text-gray-500">
                                        No active nodes in the empire yet.
                                    </div>
                                ) : (
                                    <div className="divide-y divide-white/5">
                                        {clients.slice(0, 5).map((client) => (
                                            <div key={client.id} className="p-4 hover:bg-white/[0.02] transition-colors flex items-center justify-between group">
                                                <div className="flex items-center gap-4">
                                                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary/20 to-transparent flex items-center justify-center font-bold text-primary">
                                                        {client.name.charAt(0)}
                                                    </div>
                                                    <div>
                                                        <div className="font-bold flex items-center gap-2">
                                                            {client.name}
                                                            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider">{client.plan}</span>
                                                        </div>
                                                        <div className="text-xs text-gray-500 font-mono mt-0.5">{client.folderPath}</div>
                                                    </div>
                                                </div>
                                                <div className="text-right flex items-center gap-4">
                                                    <div className="hidden md:block">
                                                        <div className="text-sm font-bold capitalize">{client.status}</div>
                                                        <div className="text-[10px] text-gray-500 uppercase tracking-widest">Active Node</div>
                                                    </div>
                                                    <button className="p-3 rounded-xl bg-white/5 opacity-0 group-hover:opacity-100 transition-all hover:bg-primary hover:text-black hover:rotate-12 transform">
                                                        <Settings className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <div className="p-4 bg-white/[0.02] border-t border-white/5 text-center">
                                    <Link to="/clients" className="text-sm font-bold text-primary hover:underline">View All Network Nodes</Link>
                                </div>
                            </div>
                        </div>

                        {/* Quick Actions & System Info */}
                        <div className="space-y-8">
                            <div className="space-y-6">
                                <h2 className="text-xl font-bold px-1">Quick Actions</h2>
                                <div className="grid grid-cols-1 gap-4">
                                    <ActionButton label="Update Pricing Model" icon={CreditCard} color="bg-orange-500/10 text-orange-500" />
                                    <ActionButton label="Global Feature Toggle" icon={Box} color="bg-primary/10 text-primary" />
                                    <ActionButton label="Security Protocol Audit" icon={Settings} color="bg-blue-500/10 text-blue-500" />
                                </div>
                            </div>

                            <div className="p-6 rounded-3xl bg-gradient-to-br from-primary/10 to-transparent border border-primary/10 relative overflow-hidden group">
                                <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-all" />
                                <div className="relative z-10 flex flex-col gap-4">
                                    <Shield className="w-10 h-10 text-primary" />
                                    <div>
                                        <div className="font-bold text-lg">Empire Status</div>
                                        <div className="text-sm text-gray-400">Database synchronized with Google Cloud Services. All client configs are live.</div>
                                    </div>
                                    <button className="w-full h-11 rounded-xl bg-primary text-black font-bold text-sm shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all">Run Integrity Check</button>
                                </div>
                            </div>
                        </div>
                    </div>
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

const ActionButton = ({ label, icon: Icon, color }: any) => (
    <button className="w-full p-4 rounded-2xl bg-surface border border-white/5 flex items-center gap-4 hover:border-white/10 hover:bg-white/[0.02] transition-all group group">
        <div className={`p-3 rounded-xl ${color}`}>
            <Icon className="w-5 h-5" />
        </div>
        <span className="font-medium text-sm text-gray-300 group-hover:text-white transition-colors">{label}</span>
    </button>
)

export default Dashboard
