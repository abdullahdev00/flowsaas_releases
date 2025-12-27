import {
    LayoutDashboard,
    Users,
    Settings,
    Database,
    Rocket,
    Shield,
    HelpCircle,
    Menu,
    Terminal,
    LogOut
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard', id: 'dash' },
    { icon: Users, label: 'Clients', id: 'clients', active: true },
    { icon: Database, label: 'Projects', id: 'projects' },
    { icon: Terminal, label: 'Deployment Logs', id: 'logs' },
    { icon: Shield, label: 'Security', id: 'security' },
];

const secondaryNav = [
    { icon: Settings, label: 'Settings', id: 'settings' },
    { icon: HelpCircle, label: 'Support', id: 'support' },
];

export default function Sidebar() {
    return (
        <aside className="w-64 bg-black border-r border-white/5 flex flex-col h-screen sticky top-0 shrink-0 overflow-y-auto no-scrollbar">
            {/* Brand */}
            <div className="p-8 pb-10">
                <div className="flex items-center gap-3">
                    <div className="size-8 rounded-lg gold-gradient flex items-center justify-center text-black">
                        <Rocket size={18} strokeWidth={3} />
                    </div>
                    <div>
                        <h2 className="text-xl font-black gold-text-gradient tracking-tighter leading-none">HANDLER</h2>
                        <p className="text-[9px] text-gray-500 font-bold tracking-[0.2em] mt-1 uppercase">Control Center</p>
                    </div>
                </div>
            </div>

            {/* Main Navigation */}
            <div className="flex-1 px-4 space-y-1">
                <p className="px-4 text-[10px] font-black uppercase tracking-widest text-gray-700 mb-4">Main Navigation</p>
                {navItems.map((item) => (
                    <button
                        key={item.id}
                        className={cn(
                            "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-bold text-xs uppercase tracking-wider group",
                            item.active
                                ? "bg-gold/10 text-gold border border-gold/10"
                                : "text-gray-500 hover:text-white hover:bg-white/5"
                        )}
                    >
                        <item.icon size={18} className={cn(item.active ? "text-gold" : "text-gray-500 group-hover:text-gold transition-colors")} />
                        {item.label}
                        {item.active && <div className="ml-auto size-1.5 rounded-full bg-gold shadow-[0_0_8px_rgba(212,175,55,0.6)]" />}
                    </button>
                ))}
            </div>

            {/* Bottom Actions */}
            <div className="p-4 mt-auto border-t border-white/5 space-y-1">
                {secondaryNav.map((item) => (
                    <button
                        key={item.id}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-bold text-xs uppercase tracking-wider text-gray-500 hover:text-white hover:bg-white/5 group"
                    >
                        <item.icon size={18} className="text-gray-500 group-hover:text-gold transition-colors" />
                        {item.label}
                    </button>
                ))}
                <button className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-bold text-xs uppercase tracking-wider text-red-500/60 hover:text-red-500 hover:bg-red-500/5 group text-left mt-4">
                    <LogOut size={18} />
                    Logout Session
                </button>
            </div>

            {/* Profile Mini */}
            <div className="p-4 mx-4 mb-8 bg-surface-light/50 border border-white/5 rounded-2xl flex items-center gap-3">
                <div className="size-9 rounded-full gold-gradient shadow-lg shadow-gold/10 p-0.5">
                    <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Admin" className="w-full h-full rounded-full" alt="Admin" />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-black uppercase text-white truncate">Khalid Malik</p>
                    <p className="text-[8px] font-bold text-gold uppercase tracking-tighter">Super Admin</p>
                </div>
            </div>
        </aside>
    );
}
