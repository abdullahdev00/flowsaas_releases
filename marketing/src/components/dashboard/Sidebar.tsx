"use client";

import React from "react";
import {
    LayoutDashboard,
    User,
    Globe,
    CreditCard,
    BookOpen,
    LogOut,
    Menu,
    X,
    ChevronLeft,
    ChevronRight,
    Package,
    Users,
    ShoppingBag
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { auth } from "@/lib/firebase";

interface SidebarProps {
    isOpen: boolean;
    setOpen: (open: boolean) => void;
}

export const DashboardSidebar: React.FC<SidebarProps> = ({ isOpen, setOpen }) => {
    const pathname = usePathname();

    const navLinks = [
        { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
        { href: "/websites", label: "Websites", icon: Globe },
        { href: "/softwares", label: "Softwares", icon: ShoppingBag },
        { href: "/billing", label: "Billing", icon: CreditCard },
        { href: "/request", label: "Requests", icon: Package },
        { href: "/affiliate", label: "Affiliate", icon: Users },
        { href: "/tutorial", label: "Tutorials", icon: BookOpen },
        { href: "/profile", label: "Profile", icon: User },
    ];

    return (
        <>
            {/* Mobile Toggle Overlay */}
            {!isOpen && (
                <button
                    onClick={() => setOpen(true)}
                    className="md:hidden fixed bottom-6 right-6 w-14 h-14 bg-brand-accent text-white rounded-full shadow-2xl z-50 flex items-center justify-center border border-white/10"
                >
                    <Menu size={24} />
                </button>
            )}

            <aside className={`${isOpen ? 'w-72 translate-x-0' : 'w-0 -translate-x-full md:w-20 md:translate-x-0'} transition-all duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] border-r border-[var(--border)] fixed md:relative h-full z-40 flex flex-col bg-white overflow-hidden shadow-2xl md:shadow-none`}>
                <div className="p-8 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="min-w-[40px] h-10 bg-brand-accent rounded-xl flex items-center justify-center transition-transform hover:rotate-6 shadow-lg shadow-brand-accent/20">
                            <span className="text-white font-black text-xl">H</span>
                        </div>
                        {isOpen && <span className="font-black text-xl tracking-tighter text-black uppercase">Ecosystem</span>}
                    </div>
                </div>

                <nav className="flex-1 px-4 py-8 space-y-2">
                    {navLinks.map((link) => {
                        const isActive = pathname === link.href;
                        return (
                            <Link
                                key={link.href}
                                href={link.href}
                                className={`flex items-center gap-4 px-4 py-4 rounded-2xl transition-all duration-300 text-[10px] font-black uppercase tracking-widest group relative ${isActive ? 'bg-brand-accent text-white shadow-lg shadow-brand-accent/30' : 'text-black/40 hover:bg-brand-accent/5 hover:text-brand-accent'}`}
                            >
                                <link.icon size={20} className={`${isOpen ? '' : 'mx-auto'} transition-transform group-hover:scale-110 ${isActive ? 'text-white' : ''}`} />
                                {isOpen && <span>{link.label}</span>}
                                {isActive && !isOpen && <div className="absolute right-0 w-1 h-5 bg-white rounded-l-full" />}
                            </Link>
                        );
                    })}
                </nav>

                <div className="p-4 mt-auto border-t border-[var(--border)]">
                    <button
                        onClick={() => auth.signOut()}
                        className="flex items-center gap-4 px-4 py-4 w-full rounded-2xl hover:bg-red-500/10 text-red-500 transition-all duration-300 text-[10px] font-black uppercase tracking-widest group"
                    >
                        <LogOut size={20} className={`${isOpen ? '' : 'mx-auto'}`} />
                        {isOpen && <span>Sign Out</span>}
                    </button>
                </div>

                {/* Desktop Collapse Toggle */}
                <button
                    onClick={() => setOpen(!isOpen)}
                    className="absolute bottom-24 -right-3 w-6 h-12 bg-white border border-[var(--border)] rounded-full hidden md:flex items-center justify-center hover:bg-gray-50 transition-colors z-50 shadow-sm"
                >
                    {isOpen ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
                </button>
            </aside>

            {/* Mobile Sidebar Close Overlay */}
            {isOpen && (
                <div
                    onClick={() => setOpen(false)}
                    className="md:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-30 transition-opacity"
                />
            )}
        </>
    );
};
