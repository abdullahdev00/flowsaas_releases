import { useState, useEffect } from 'react'
import { LayoutDashboard, Users, CreditCard, Box, Search, Plus, ExternalLink, MoreVertical, Shield, CheckCircle2, X, Loader2 } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { Link } from 'react-router-dom'
import { clientService, Client, ClientConfig } from '../services/clientService'

const Clients = () => {
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const [clients, setClients] = useState<Client[]>([])
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)

    // Form State
    const [formData, setFormData] = useState({
        name: '',
        id: '',
        folderPath: '',
        plan: 'Trial' as Client['plan'],
        cardLast4: '',
    })

    const [config, setConfig] = useState<ClientConfig['features']>({
        onlinePayment: false,
        loyaltyPoints: false,
        tableOrdering: true,
        analytics: true,
        inventory: false,
        thermalPrinting: true,
        directPrinting: false
    })

    useEffect(() => {
        loadClients()
    }, [])

    const loadClients = async () => {
        try {
            const data = await clientService.getAllClients()
            setClients(data)
        } catch (err) {
            console.error('Error loading clients:', err)
        } finally {
            setLoading(false)
        }
    }

    const handleAddClient = async () => {
        if (!formData.id || !formData.name) return;

        setSubmitting(true)
        try {
            const newClient: Client = {
                ...formData,
                status: 'active',
                config: {
                    features: config,
                    branding: {
                        primaryColor: '#10B981',
                        secondaryColor: '#000000'
                    }
                }
            } as Client;

            await clientService.createClient(newClient)
            setIsModalOpen(false)
            loadClients()
            setFormData({ name: '', id: '', folderPath: '', plan: 'Trial', cardLast4: '' })
            setConfig({
                onlinePayment: false,
                loyaltyPoints: false,
                tableOrdering: true,
                analytics: true,
                inventory: false,
                thermalPrinting: true,
                directPrinting: false
            })
        } catch (err) {
            console.error('Error creating client:', err)
            alert('Failed to create client')
        } finally {
            setSubmitting(false)
        }
    }

    const filteredClients = clients.filter(c =>
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.id.toLowerCase().includes(searchQuery.toLowerCase())
    )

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
                    <NavItem icon={Users} label="Clients" active />
                    <Link to="/billing">
                        <NavItem icon={CreditCard} label="Billing" />
                    </Link>
                    <Link to="/settings">
                        <NavItem icon={Box} label="Global Config" />
                    </Link>
                </nav>

                <div className="pt-6 border-t border-white/5">
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5">
                        <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center font-bold text-primary">A</div>
                        <div className="flex-1 overflow-hidden">
                            <div className="text-sm font-bold truncate">Admin</div>
                            <div className="text-xs text-gray-500 truncate">Handler v1.0</div>
                        </div>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col">
                <header className="h-20 border-b border-white/5 flex items-center justify-between px-8 bg-dark/50 backdrop-blur-xl sticky top-0 z-10">
                    <div className="flex items-center gap-3 px-4 py-2 bg-white/5 rounded-xl border border-white/5 w-96 transition-all focus-within:border-primary/50">
                        <Search className="w-4 h-4 text-gray-500" />
                        <input
                            type="text"
                            placeholder="Find a restaurant..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="bg-transparent border-none outline-none text-sm w-full"
                        />
                    </div>

                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="h-10 px-4 rounded-lg bg-primary text-black font-bold flex items-center gap-2 hover:bg-primary-light transition-colors"
                    >
                        <Plus className="w-5 h-5" /> Add New Client
                    </button>
                </header>

                <div className="p-8">
                    <div className="mb-6 flex justify-between items-end">
                        <div className="space-y-1">
                            <h1 className="text-2xl font-bold">Manage Restaurants</h1>
                            <p className="text-gray-400 text-sm">Deploy and monitor all clients across the platform.</p>
                        </div>
                        <div className="text-sm font-mono text-gray-500 bg-white/5 p-2 rounded-lg">
                            Active: {clients.filter(c => c.status === 'active').length} / {clients.length}
                        </div>
                    </div>

                    {/* Clients Table */}
                    <div className="rounded-2xl bg-surface border border-white/5 overflow-hidden shadow-2xl">
                        <table className="w-full text-left">
                            <thead className="bg-white/2 border-b border-white/5">
                                <tr>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500 tabular-nums">Restaurant</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500">Plan</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500">Status</th>
                                    <th className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-gray-500 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {loading ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-12 text-center text-gray-500">
                                            <div className="flex flex-col items-center gap-4">
                                                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                                <div className="text-sm font-medium animate-pulse">Syncing with Empire Database...</div>
                                            </div>
                                        </td>
                                    </tr>
                                ) : filteredClients.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-12 text-center text-gray-500">
                                            No clients found. Start by provisioning one.
                                        </td>
                                    </tr>
                                ) : filteredClients.map((client) => (
                                    <tr key={client.id} className="hover:bg-white/[0.02] transition-colors group">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-transparent flex items-center justify-center font-bold text-primary">
                                                    {client.name.charAt(0)}
                                                </div>
                                                <div>
                                                    <div className="font-bold">{client.name}</div>
                                                    <div className="text-xs text-gray-500 font-mono tracking-tighter">{client.folderPath}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${client.plan === 'Pro' ? 'bg-orange-500/10 text-orange-500 border border-orange-500/20' :
                                                client.plan === 'Enterprise' ? 'bg-purple-500/10 text-purple-500 border border-purple-500/20' :
                                                    'bg-blue-500/10 text-blue-500 border border-blue-500/20'
                                                }`}>
                                                {client.plan}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                <div className={`w-1.5 h-1.5 rounded-full ${client.status === 'active' ? 'bg-primary' : 'bg-gray-500'}`} />
                                                <span className="text-sm font-medium capitalize">{client.status}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all transform translate-x-2 group-hover:translate-x-0">
                                                <button title="View in Client App" className="p-2 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition-colors">
                                                    <ExternalLink className="w-4 h-4" />
                                                </button>
                                                <button title="More Actions" className="p-2 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition-colors">
                                                    <MoreVertical className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </main>

            {/* Client Provisioning Modal */}
            <AnimatePresence>
                {isModalOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => !submitting && setIsModalOpen(false)}
                            className="absolute inset-0 bg-black/80 backdrop-blur-md"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-3xl bg-surface border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
                        >
                            {/* Modal Header */}
                            <div className="p-8 border-b border-white/5 flex items-center justify-between">
                                <div className="space-y-1">
                                    <h2 className="text-2xl font-bold flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
                                            <Plus className="w-5 h-5 text-primary" />
                                        </div>
                                        Provision New Client
                                    </h2>
                                    <p className="text-gray-500 text-sm">Create a new restaurant identity in the Empire.</p>
                                </div>
                                <button onClick={() => !submitting && setIsModalOpen(false)} className="p-2 rounded-xl hover:bg-white/5 transition-colors">
                                    <X className="w-6 h-6" />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="p-8 space-y-8 overflow-y-auto custom-scrollbar">
                                {/* Basic Info Grid */}
                                <div className="grid md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-400 ml-1">Restaurant Name</label>
                                        <input
                                            value={formData.name}
                                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                            className="w-full h-12 px-4 rounded-xl bg-dark border border-white/5 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                                            placeholder="e.g. Food Lab"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-400 ml-1">Project Key (Unique)</label>
                                        <input
                                            value={formData.id}
                                            onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                                            className="w-full h-12 px-4 rounded-xl bg-dark border border-white/5 focus:border-primary focus:ring-1 focus:ring-primary outline-none font-mono text-sm"
                                            placeholder="e.g. foodlab"
                                        />
                                    </div>
                                    <div className="space-y-2 col-span-2">
                                        <label className="text-sm font-medium text-gray-400 ml-1">Master Folder Path</label>
                                        <div className="relative">
                                            <input
                                                value={formData.folderPath}
                                                onChange={(e) => setFormData({ ...formData, folderPath: e.target.value })}
                                                className="w-full h-12 pl-12 pr-4 rounded-xl bg-dark border border-white/5 focus:border-primary focus:ring-1 focus:ring-primary outline-none font-mono text-sm"
                                                placeholder="/clients/foodlab"
                                            />
                                            <Box className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-400 ml-1">Subscription Plan</label>
                                        <select
                                            value={formData.plan}
                                            onChange={(e) => setFormData({ ...formData, plan: e.target.value as any })}
                                            className="w-full h-12 px-4 rounded-xl bg-dark border border-white/5 focus:border-primary focus:ring-1 focus:ring-primary outline-none appearance-none capitalize cursor-pointer"
                                        >
                                            <option value="Trial">Trial (14 Days)</option>
                                            <option value="Basic">Basic (Monthly)</option>
                                            <option value="Pro">Pro (Yearly)</option>
                                            <option value="Enterprise">Enterprise</option>
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-gray-400 ml-1">Card Last 4 Digits</label>
                                        <div className="relative">
                                            <input
                                                value={formData.cardLast4}
                                                onChange={(e) => setFormData({ ...formData, cardLast4: e.target.value })}
                                                className="w-full h-12 pl-12 pr-4 rounded-xl bg-dark border border-white/5 focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                                placeholder="4242"
                                                maxLength={4}
                                            />
                                            <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                                        </div>
                                    </div>
                                </div>

                                {/* Feature Toggles Section */}
                                <div className="space-y-4">
                                    <h3 className="text-xs font-bold uppercase tracking-widest text-primary/60 ml-1 font-mono">Core Feature Gates</h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {Object.entries(config).map(([key, value]) => (
                                            <label key={key} className="flex items-center gap-3 p-4 rounded-2xl bg-dark/50 border border-white/5 cursor-pointer hover:bg-white/10 transition-all group">
                                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${value ? 'bg-primary/20 text-primary' : 'bg-white/5 text-gray-600'}`}>
                                                    <Shield className="w-5 h-5" />
                                                </div>
                                                <div className="flex-1">
                                                    <div className="text-xs font-bold text-gray-200 capitalize">{key.replace(/([A-Z])/g, ' $1')}</div>
                                                    <div className="text-[10px] text-gray-500">{value ? 'Subscription Active' : 'Feature Locked'}</div>
                                                </div>
                                                <div className={`w-10 h-6 rounded-full transition-colors relative flex items-center px-1 ${value ? 'bg-primary' : 'bg-white/10'}`}>
                                                    <div className={`w-4 h-4 rounded-full bg-white transition-transform ${value ? 'translate-x-4' : 'translate-x-0'}`} />
                                                    <input
                                                        type="checkbox"
                                                        checked={value}
                                                        onChange={(e) => setConfig({ ...config, [key]: e.target.checked })}
                                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                                    />
                                                </div>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div className="p-8 bg-white/[0.02] border-t border-white/5 flex gap-4">
                                <button
                                    onClick={handleAddClient}
                                    disabled={submitting}
                                    className="flex-1 h-14 rounded-2xl bg-primary text-black font-bold flex items-center justify-center gap-2 hover:bg-primary-light transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:scale-100"
                                >
                                    {submitting ? (
                                        <Loader2 className="w-6 h-6 animate-spin" />
                                    ) : (
                                        <>
                                            <CheckCircle2 className="w-6 h-6" />
                                            Initialize Client Identification
                                        </>
                                    )}
                                </button>
                                <button
                                    onClick={() => setIsModalOpen(false)}
                                    disabled={submitting}
                                    className="px-8 h-14 rounded-2xl bg-white/5 font-bold hover:bg-white/10 transition-colors disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    )
}

const NavItem = ({ icon: Icon, label, active = false }: any) => (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer transition-all ${active ? 'bg-primary text-black font-bold shadow-lg shadow-primary/20' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}>
        <Icon className="w-5 h-5" />
        <span className="text-sm">{label}</span>
    </div>
)

export default Clients
