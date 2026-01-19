import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
    LayoutDashboard,
    Users,
    CreditCard,
    Box,
    Shield,
    ChevronRight,
    Menu,
    X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const Sidebar: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);

    const links = [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/clients', label: 'Network Nodes', icon: Users },
        { to: '/billing', label: 'Empire Billing', icon: CreditCard },
        { to: '/settings', label: 'Global Config', icon: Box },
    ];

    const SidebarContent = () => (
        <div className="flex flex-col h-full">
            <div className="flex items-center gap-4 mb-12">
                <div className="w-10 h-10 rounded-2xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
                    <Shield className="text-black w-6 h-6" />
                </div>
                <div>
                    <h1 className="text-xl font-bold tracking-tight">TechDine</h1>
                    <p className="text-[10px] text-primary font-bold uppercase tracking-widest leading-none">The Handler</p>
                </div>
            </div>

            <nav className="flex-1 space-y-2">
                {links.map((link) => (
                    <NavLink
                        key={link.to}
                        to={link.to}
                        onClick={() => setIsOpen(false)}
                        className={({ isActive }) => `
                            flex items-center justify-between px-5 py-4 rounded-2xl transition-all group
                            ${isActive
                                ? 'bg-primary text-black font-bold shadow-xl shadow-primary/10'
                                : 'text-gray-400 hover:bg-white/5 hover:text-white'}
                        `}
                    >
                        {({ isActive }) => (
                            <>
                                <div className="flex items-center gap-4">
                                    <link.icon className="w-5 h-5" />
                                    <span className="text-sm">{link.label}</span>
                                </div>
                                <ChevronRight className={`w-4 h-4 transition-transform group-hover:translate-x-1 ${isActive ? 'text-black' : 'text-gray-600'}`} />
                            </>
                        )}
                    </NavLink>
                ))}
            </nav>

            <div className="pt-8 border-t border-white/5">
                <div className="bg-surface border border-white/5 rounded-2xl p-4 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-transparent flex items-center justify-center font-bold text-primary text-xs">
                        ROOT
                    </div>
                    <div>
                        <div className="text-sm font-bold">Administrator</div>
                        <div className="text-[10px] text-gray-500 uppercase font-bold tracking-tighter">Authorized Access</div>
                    </div>
                </div>
            </div>
        </div>
    );

    return (
        <>
            {/* Desktop Sidebar */}
            <aside className="hidden lg:flex w-72 h-screen border-r border-white/5 flex-col p-8 bg-dark sticky top-0">
                <SidebarContent />
            </aside>

            {/* Mobile Header */}
            <header className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-dark/80 backdrop-blur-xl border-b border-white/5 z-40 px-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Shield className="text-primary w-6 h-6" />
                    <span className="font-bold tracking-tight">TechDine Handler</span>
                </div>
                <button
                    onClick={() => setIsOpen(true)}
                    className="p-2 rounded-xl bg-white/5 text-gray-400 hover:text-white"
                >
                    <Menu size={24} />
                </button>
            </header>

            {/* Mobile Drawer */}
            <AnimatePresence>
                {isOpen && (
                    <div className="fixed inset-0 z-50 lg:hidden">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsOpen(false)}
                            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
                        />
                        <motion.aside
                            initial={{ x: '-100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '-100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                            className="absolute top-0 left-0 bottom-0 w-80 bg-dark border-r border-white/5 p-8 shadow-2xl"
                        >
                            <button
                                onClick={() => setIsOpen(false)}
                                className="absolute top-8 right-8 p-2 rounded-xl bg-white/5 text-gray-400 hover:text-white"
                            >
                                <X size={20} />
                            </button>
                            <SidebarContent />
                        </motion.aside>
                    </div>
                )}
            </AnimatePresence>
        </>
    );
};
