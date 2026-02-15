import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
    LayoutDashboard,
    Users,
    CreditCard,
    Box,
    Shield,
    ChevronRight,
    Flame,
    Menu,
    X,
    Activity,
    ShoppingBag
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export const Sidebar: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false); // Mobile drawer
    const [isCollapsed, setIsCollapsed] = useState(true); // Desktop collapse

    const links = [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/clients', label: 'Client Directory', icon: Users },
        { to: '/plans', label: 'Ecosystem Plans', icon: Activity },
        { to: '/softwares', label: 'Software Marketplace', icon: ShoppingBag },
        { to: '/requests', label: 'Service Requests', icon: Box },
        { to: '/leads', label: 'Marketing Hub', icon: Flame },
        { to: '/billing', label: 'Billing History', icon: CreditCard },
    ];

    const SidebarContent = () => (
        <div className="flex flex-col h-full overflow-hidden">
            <div className={`flex items-center gap-4 mb-10 transition-all duration-300 ${isCollapsed ? 'justify-center' : ''}`}>
                <div className="relative group/logo">
                    <div className="w-10 h-10 rounded-2xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20 transition-transform group-hover/logo:scale-110">
                        <Shield className="text-black w-6 h-6" />
                    </div>
                    {isCollapsed && (
                        <div className="absolute left-14 top-1/2 -translate-y-1/2 px-3 py-1 bg-surface border border-white/10 rounded-lg text-xs font-bold whitespace-nowrap opacity-0 group-hover/logo:opacity-100 transition-opacity z-50">
                            TechDine Handler
                        </div>
                    )}
                </div>
                {!isCollapsed && (
                    <motion.div
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="overflow-hidden whitespace-nowrap"
                    >
                        <h1 className="text-xl font-bold tracking-tight">TechDine</h1>
                        <p className="text-[10px] text-primary font-bold uppercase tracking-widest leading-none">The Handler</p>
                    </motion.div>
                )}
            </div>

            <nav className="flex-1 space-y-1.5 overflow-y-auto custom-scrollbar pr-1">
                {links.map((link) => (
                    <NavLink
                        key={link.to}
                        to={link.to}
                        onClick={() => setIsOpen(false)}
                        className={({ isActive }) => `
                            flex items-center group relative h-12 rounded-xl transition-all
                            ${isActive
                                ? 'bg-primary text-black font-bold shadow-lg shadow-primary/10'
                                : 'text-gray-400 hover:bg-white/5 hover:text-white'}
                            ${isCollapsed ? 'justify-center px-0' : 'justify-between px-4'}
                        `}
                    >
                        {({ isActive }) => (
                            <>
                                <div className="flex items-center gap-3.5">
                                    <link.icon className={`w-5 h-5 transition-transform ${isActive ? 'scale-110' : 'group-hover:scale-110'}`} />
                                    {!isCollapsed && (
                                        <motion.span
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            className="text-sm whitespace-nowrap"
                                        >
                                            {link.label}
                                        </motion.span>
                                    )}
                                </div>
                                {!isCollapsed && (
                                    <ChevronRight className={`w-4 h-4 transition-transform group-hover:translate-x-1 ${isActive ? 'text-black' : 'text-gray-600'}`} />
                                )}

                                {isCollapsed && (
                                    <div className="absolute left-14 px-3 py-2 bg-surface border border-white/10 rounded-xl text-xs font-bold whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-all duration-200 transform translate-x-1 group-hover:translate-x-0 z-50 shadow-2xl">
                                        {link.label}
                                    </div>
                                )}
                            </>
                        )}
                    </NavLink>
                ))}
            </nav>

            <div className="pt-6 mt-4 border-t border-white/5">
                <div className={`bg-surface/50 border border-white/5 rounded-xl transition-all ${isCollapsed ? 'p-1.5' : 'p-3'} flex items-center gap-3 group/user relative`}>
                    <div className="min-w-10 h-10 rounded-lg bg-gradient-to-br from-primary/20 to-transparent flex items-center justify-center font-bold text-primary text-[10px] border border-primary/10">
                        ROOT
                    </div>
                    {!isCollapsed && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="overflow-hidden"
                        >
                            <div className="text-xs font-bold truncate">Administrator</div>
                            <div className="text-[9px] text-gray-500 uppercase font-black tracking-widest truncate">Level 5 Clearance</div>
                        </motion.div>
                    )}
                    {isCollapsed && (
                        <div className="absolute left-14 bottom-0 px-3 py-2 bg-surface border border-white/10 rounded-xl text-[10px] font-bold whitespace-nowrap opacity-0 group-hover/user:opacity-100 pointer-events-none transition-all z-50 shadow-2xl">
                            <div>Administrator</div>
                            <div className="text-primary/60">Level 5 Clearance</div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );

    return (
        <>
            {/* Desktop Sidebar */}
            <aside
                className={`hidden lg:flex flex-col h-screen border-r border-white/5 p-6 bg-dark sticky top-0 transition-all duration-500 ease-in-out group/sidebar ${isCollapsed ? 'w-24' : 'w-72'}`}
            >
                <button
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    className="absolute -right-3 top-24 w-6 h-6 rounded-full bg-surface border border-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-opacity opacity-0 group-hover/sidebar:opacity-100 z-50 hover:bg-primary hover:text-black hover:border-transparent cursor-pointer shadow-lg"
                >
                    <ChevronRight className={`w-3 h-3 transition-transform duration-300 ${isCollapsed ? '' : 'rotate-180'}`} />
                </button>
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
