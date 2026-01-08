import { LayoutDashboard, Users, CreditCard, Box, Search, ArrowUpRight, Shield } from 'lucide-react'
import { Link } from 'react-router-dom'

const Billing = () => {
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
                    <NavItem icon={CreditCard} label="Billing" active />
                    <Link to="/settings">
                        <NavItem icon={Box} label="Global Config" />
                    </Link>
                </nav>
            </aside>

            {/* Main Content */}
            <main className="flex-1 overflow-auto">
                <header className="h-20 border-b border-white/5 flex items-center justify-between px-8 bg-surface/50 backdrop-blur-md sticky top-0 z-10">
                    <div className="flex items-center gap-4 bg-surface-light px-4 py-2 rounded-xl border border-white/5 w-96">
                        <Search className="text-gray-500 w-5 h-5" />
                        <input
                            type="text"
                            placeholder="Find invoice or client..."
                            className="bg-transparent border-none outline-none text-sm w-full"
                        />
                    </div>
                </header>

                <div className="p-8 space-y-8">
                    <div>
                        <h1 className="text-3xl font-bold font-display">Financial Logistics</h1>
                        <p className="text-gray-400 mt-1">Monitor revenue streams and subscription cycles.</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="p-8 rounded-3xl bg-surface border border-white/5 space-y-4">
                            <div className="text-sm font-medium text-gray-500 uppercase tracking-widest">Total ARR</div>
                            <div className="text-4xl font-bold font-mono">₨ 360,000</div>
                            <div className="flex items-center gap-2 text-primary text-sm font-bold">
                                <ArrowUpRight className="w-4 h-4" /> +12.5% this month
                            </div>
                        </div>
                        <div className="p-8 rounded-3xl bg-surface border border-white/5 space-y-4">
                            <div className="text-sm font-medium text-gray-500 uppercase tracking-widest">Active MRR</div>
                            <div className="text-4xl font-bold font-mono">₨ 30,000</div>
                            <div className="text-gray-500 text-sm">From 12 active nodes</div>
                        </div>
                        <div className="p-8 rounded-3xl bg-surface border border-white/5 space-y-4">
                            <div className="text-sm font-medium text-gray-500 uppercase tracking-widest">Pending Payouts</div>
                            <div className="text-4xl font-bold font-mono text-orange-500">₨ 45,000</div>
                            <div className="text-gray-500 text-sm">3 clients awaiting billing</div>
                        </div>
                    </div>

                    <div className="rounded-3xl bg-surface border border-white/5 p-12 text-center space-y-4">
                        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto text-primary">
                            <CreditCard className="w-8 h-8" />
                        </div>
                        <h2 className="text-xl font-bold">Billing Infrastructure Active</h2>
                        <p className="text-gray-400 max-w-md mx-auto">Detailed invoice tracking and automated stripe subscriptions are being synchronized with the empire database.</p>
                        <button className="px-6 h-12 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 font-bold transition-all">Download Audit Log</button>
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

export default Billing
