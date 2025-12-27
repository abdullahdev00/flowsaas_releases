import { Search, Bell, Grid, Moon, ChevronDown, Activity } from 'lucide-react';

export default function Topbar() {
    return (
        <header className="h-20 bg-black/50 backdrop-blur-xl border-b border-white/5 px-8 flex items-center justify-between sticky top-0 z-40">
            {/* Search Bar */}
            <div className="flex-1 max-w-md">
                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-gold transition-colors" size={16} />
                    <input
                        type="text"
                        placeholder="Search clients, projects, or deployment IDs..."
                        className="w-full bg-white/5 border border-white/5 rounded-2xl py-3 pl-12 pr-4 text-xs font-bold outline-none focus:border-gold/30 focus:bg-white/[0.08] transition-all placeholder:text-gray-600"
                    />
                </div>
            </div>

            {/* Right Side Actions */}
            <div className="flex items-center gap-6">
                {/* System Status */}
                <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20">
                    <Activity size={12} className="text-green-500 animate-pulse" />
                    <span className="text-[9px] font-black uppercase text-green-500 tracking-widest">CDN Servers Online</span>
                </div>

                <div className="flex items-center gap-2 pr-6 border-r border-white/5">
                    <button className="p-2.5 rounded-xl hover:bg-white/5 text-gray-400 hover:text-white transition-all relative">
                        <Bell size={20} />
                        <span className="absolute top-2 right-2 size-2 bg-gold rounded-full ring-4 ring-black" />
                    </button>
                    <button className="p-2.5 rounded-xl hover:bg-white/5 text-gray-400 hover:text-white transition-all">
                        <Grid size={20} />
                    </button>
                    <button className="p-2.5 rounded-xl hover:bg-white/5 text-gray-400 hover:text-white transition-all">
                        <Moon size={20} />
                    </button>
                </div>

                <button className="flex items-center gap-3 pl-2 group">
                    <div className="text-right hidden sm:block">
                        <p className="text-[10px] font-black uppercase text-white">Project Root</p>
                        <p className="text-[8px] font-bold text-gray-500 uppercase tracking-tighter group-hover:text-gold transition-colors">Switch Organization</p>
                    </div>
                    <div className="size-8 rounded-lg bg-white/5 flex items-center justify-center text-gray-400 group-hover:text-gold transition-colors">
                        <ChevronDown size={16} />
                    </div>
                </button>
            </div>
        </header>
    );
}
