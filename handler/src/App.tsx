import { useState } from 'react';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import StatCard from './components/StatCard';
import ClientListItem from './components/ClientListItem';
import type { Client } from './types';
import {
  Plus,
  Filter,
  Download,
  Users,
  Rocket,
  Zap,
  Target,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const INITIAL_CLIENTS: Client[] = [
  {
    id: '1',
    name: 'Hafiz Sons',
    projectId: 'resturant-project-de4ec',
    version: '1.0.4',
    plan: 'Enterprise',
    status: 'Active',
    lastDeployed: '2 hours ago',
    features: {
      points: true,
      inventory: true,
      sms: false,
      onlineOrdering: true,
      mobileApp: true
    }
  },
  {
    id: '2',
    name: 'Pizza Max',
    projectId: 'pizzamax-pos-bf22',
    version: '1.0.0',
    plan: 'Pro',
    status: 'Idle' as any,
    lastDeployed: 'Oct 12, 2025',
    features: {
      points: false,
      inventory: true,
      sms: true,
      onlineOrdering: true,
      mobileApp: false
    }
  }
];

export default function App() {
  const [clients, setClients] = useState<Client[]>(INITIAL_CLIENTS);
  const [isAddingClient, setIsAddingClient] = useState(false);

  const handleDeploy = (id: string) => {
    setClients(prev => prev.map(c => c.id === id ? { ...c, status: 'Deploying' } : c));

    // Simulate deployment process
    setTimeout(() => {
      setClients(prev => prev.map(c => c.id === id ? { ...c, status: 'Active', lastDeployed: 'Just now' } : c));
    }, 3000);
  };

  return (
    <div className="flex min-h-screen bg-black text-white font-sans selection:bg-gold selection:text-black">
      <Sidebar />

      <main className="flex-1 flex flex-col min-w-0">
        <Topbar />

        <div className="p-8 space-y-10 max-w-[1600px] w-full mx-auto">
          {/* Dashboard Stats */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <StatCard label="Live Instances" value="24" trend="12%" trendUp icon={Users} color="gold" />
            <StatCard label="Total Deployments" value="842" trend="5.2%" trendUp icon={Rocket} color="blue" />
            <StatCard label="Monthly Revenue" value="Rs. 420K" trend="18%" trendUp icon={Zap} color="green" />
            <StatCard label="System Uptime" value="99.9%" trend="Stable" trendUp icon={Target} color="purple" />
          </div>

          {/* Client List Section */}
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 bg-surface-light/20 p-6 rounded-[2.5rem] border border-white/5 shadow-xl">
              <div>
                <h2 className="text-2xl font-black text-white uppercase tracking-tighter">Client Management</h2>
                <p className="text-gray-500 text-[10px] font-bold uppercase tracking-widest mt-1">Orchestrate and update SaaS instances</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 pr-4 border-r border-white/10 hidden sm:flex">
                  <button className="size-10 rounded-xl bg-white/5 border border-white/5 flex items-center justify-center text-gray-500 hover:text-white transition-all cursor-pointer">
                    <Filter size={18} />
                  </button>
                  <button className="size-10 rounded-xl bg-white/5 border border-white/5 flex items-center justify-center text-gray-500 hover:text-white transition-all cursor-pointer">
                    <Download size={18} />
                  </button>
                </div>
                <button
                  onClick={() => setIsAddingClient(true)}
                  className="gold-gradient text-black px-6 py-3.5 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center gap-2 hover:scale-105 transition-all shadow-lg shadow-gold/20 active:scale-95 cursor-pointer"
                >
                  <Plus size={18} strokeWidth={3} />
                  New Instance
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6">
              {clients.map(client => (
                <ClientListItem
                  key={client.id}
                  client={client}
                  onDeploy={handleDeploy}
                />
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* Modern Add Client Modal */}
      <AnimatePresence>
        {isAddingClient && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setIsAddingClient(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-xl cursor-pointer"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="w-full max-w-2xl bg-surface border border-white/5 rounded-[3rem] p-10 relative z-10 shadow-2xl overflow-hidden"
            >
              {/* Background Glow */}
              <div className="absolute top-0 right-0 size-64 bg-gold/5 blur-[100px] -translate-y-1/2 translate-x-1/2" />

              <div className="flex justify-between items-start mb-10">
                <div>
                  <h2 className="text-3xl font-black gold-text-gradient uppercase tracking-tighter">New Client Onboarding</h2>
                  <p className="text-gray-500 text-xs font-bold tracking-widest uppercase mt-1">Configure environment & feature tiers</p>
                </div>
                <button
                  onClick={() => setIsAddingClient(false)}
                  className="size-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-gray-600">Business Name</label>
                  <input type="text" className="w-full bg-white/5 border border-white/5 rounded-2xl p-4 text-sm font-bold outline-none focus:border-gold/30 hover:bg-white/10 transition-all" placeholder="Enter restaurant name" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-gray-600">Service Plan</label>
                  <select className="w-full bg-white/5 border border-white/5 rounded-2xl p-4 text-sm font-bold outline-none focus:border-gold/30 hover:bg-white/10 transition-all appearance-none text-white">
                    <option className="bg-surface">Basic Starter</option>
                    <option className="bg-surface">Pro Scale</option>
                    <option className="bg-surface">Enterprise Suite</option>
                  </select>
                </div>
                <div className="md:col-span-2 space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-gray-600">Firebase Configuration Credentials</label>
                  <textarea className="w-full bg-white/5 border border-white/5 rounded-2xl p-4 h-32 font-mono text-xs outline-none focus:border-gold/30 hover:bg-white/10 transition-all resize-none" placeholder='{ "apiKey": "AIza...", "authDomain": "..." }'></textarea>
                </div>
              </div>

              <div className="flex items-center justify-between mt-12 bg-white/5 p-6 rounded-[2rem] border border-white/5">
                <div className="flex items-center gap-4">
                  <Rocket size={24} className="text-gold" />
                  <div>
                    <p className="text-xs font-black text-white uppercase italic">Auto-Provision Hosting</p>
                    <p className="text-[9px] font-bold text-gray-500 uppercase">Instantly create Firebase targets</p>
                  </div>
                </div>
                <button className="gold-gradient text-black px-10 py-4 rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl shadow-gold/20 hover:scale-105 active:scale-95 transition-all">
                  Initialize Client
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
