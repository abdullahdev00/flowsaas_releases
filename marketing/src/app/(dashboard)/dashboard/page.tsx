"use client";

import React, { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { collection, query, where, getDocs } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useDashboard } from "@/context/DashboardContext";
import {
    Globe,
    CreditCard,
    Clock,
    ChevronRight,
    Search,
    ShoppingBag,
    HelpCircle,
    Bell,
    BookOpen,
    Link,
    TrendingUp
} from "lucide-react";
import { Button } from "@/components/Button";

export default function DashboardPage() {
    const { user, clients, loading } = useDashboard();
    const router = useRouter();

    if (loading || !user) {
        return (
            <div className="flex-1 p-6 md:p-10 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-[var(--foreground)] border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="p-6 md:p-10 space-y-4 bg-gray-50/30 min-h-full">
            {/* Hero Section */}
            <div className="relative p-8 md:p-10 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] overflow-hidden shadow-sm">
                <div className="absolute top-0 right-0 w-1/2 h-full bg-gradient-to-l from-[var(--brand-glow)] to-transparent pointer-events-none" />
                <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-[var(--brand-blue)]/5 blur-[100px] rounded-full" />

                <div className="relative z-10 space-y-6">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-brand-accent/10 text-brand-accent rounded-full text-[11px] font-bold border border-brand-accent/20">
                        Protocol Active
                    </div>
                    <h2 className="text-2xl md:text-4xl font-bold tracking-tight leading-tight max-w-2xl text-black">
                        Command Center for <br /> <span className="text-brand-accent">Hafizsons</span> Ecosystem
                    </h2>
                    <p className="text-[var(--color-brand-text-muted)] font-medium max-w-lg leading-relaxed text-base">
                        Manage your licensed domains, monitor cloud sync, and update your restaurant portfolio from a single hub.
                    </p>
                    <div className="flex flex-wrap gap-4 pt-4">
                        <Button
                            onClick={() => router.push("/request")}
                            className="h-12 px-8 bg-brand-accent text-white hover:scale-105 transition-transform text-sm font-bold rounded-xl shadow-[0_10px_30px_rgba(79,70,229,0.3)] border-0"
                        >
                            New Deployment
                        </Button>
                        <Button
                            variant="ghost"
                            onClick={() => router.push("/tutorial")}
                            className="h-12 px-8 border border-brand-accent/10 hover:bg-brand-accent/5 text-sm font-bold flex gap-2 rounded-xl text-brand-accent"
                        >
                            Documentation <HelpCircle size={18} />
                        </Button>
                    </div>
                </div>
            </div>

            {/* Websites Registry */}
            <section className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-6">
                    <div className="lg:col-span-3 p-8 bg-black text-white rounded-[var(--radius-xl)] flex flex-col md:flex-row items-center justify-between gap-8 relative overflow-hidden group">
                        <div className="space-y-4 relative z-10">
                            <h4 className="text-xl font-bold italic">Ecosystem Health Monitor</h4>
                            <div className="flex gap-10">
                                <div className="space-y-1">
                                    <p className="text-[11px] font-bold text-white/40 uppercase tracking-wider">Licenses</p>
                                    <p className="text-3xl font-bold tracking-tight">{clients.length}</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[11px] font-bold text-white/40 uppercase tracking-wider">Renewals</p>
                                    <p className="text-3xl font-bold tracking-tight text-brand-accent">
                                        {clients.filter(c => c.plan?.expiryDate?.toDate() < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)).length}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[11px] font-bold text-white/40 uppercase tracking-wider">Cloud Sync</p>
                                    <p className="text-3xl font-bold tracking-tight text-green-500">100%</p>
                                </div>
                            </div>
                        </div>
                        <div className="absolute -bottom-10 -right-10 opacity-10 group-hover:scale-110 transition-transform">
                            <TrendingUp size={200} />
                        </div>
                    </div>
                    <div className="p-8 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] flex flex-col justify-between shadow-sm border-l-4 border-l-brand-accent">
                        <div>
                            <p className="text-[11px] font-bold text-black/40 uppercase tracking-wider mb-1">Critical Expiry</p>
                            <h5 className="font-bold text-sm text-black">
                                {clients.find(c => c.plan?.expiryDate?.toDate() < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))?.name || "All Protocols Stable"}
                            </h5>
                        </div>
                        <Button variant="ghost" className="h-10 text-[11px] font-bold rounded-lg hover:bg-brand-accent hover:text-white transition-all">Verify All</Button>
                    </div>
                </div>

                <div className="flex items-center justify-between border-b border-[var(--border)] pb-6">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-brand-accent/10 text-brand-accent rounded-xl border border-brand-accent/20">
                            <Globe size={18} />
                        </div>
                        <h3 className="font-bold text-xs uppercase tracking-wider text-[var(--color-brand-text-muted)]">Infrastructure Registry</h3>
                    </div>
                    <Button variant="outline" size="sm" className="h-10 px-6 rounded-xl text-xs font-bold border-[var(--border)] hover:bg-brand-accent hover:text-white transition-all">Registry Log</Button>
                </div>

                {clients.length === 0 ? (
                    <div className="p-16 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] text-center space-y-6 shadow-sm">
                        <div className="w-20 h-20 bg-gray-50 rounded-[2rem] flex items-center justify-center mx-auto border border-[var(--border)]">
                            <Globe className="text-black/20" size={32} />
                        </div>
                        <div className="space-y-2">
                            <h4 className="text-2xl font-bold tracking-tight text-black">No Assets Detected</h4>
                            <p className="text-[var(--color-brand-text-muted)] max-w-sm mx-auto text-sm font-medium">No verified infrastructure linked to your email {user.email}.</p>
                        </div>
                        <Button
                            onClick={() => router.push("/request")}
                            className="h-12 px-10 bg-black text-white font-bold rounded-xl hover:scale-105 transition-transform"
                        >
                            Request Access
                        </Button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-8">
                        {clients.map((client) => (
                            <div key={client.id} className="group p-8 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] hover:border-black/20 transition-all duration-500 shadow-sm hover:shadow-xl">
                                <div className="flex justify-between items-start mb-8">
                                    <div className="w-12 h-12 rounded-2xl bg-black text-white flex items-center justify-center border border-white/10 text-xl font-bold group-hover:scale-110 transition-transform">
                                        {client.name.charAt(0)}
                                    </div>
                                    <div className="flex flex-col items-end gap-2">
                                        <span className={`px-4 py-1.5 rounded-full text-xs font-bold border ${client.status === 'active' ? 'border-black/10 text-black' : 'border-red-500/10 text-red-500'}`}>
                                            {client.status}
                                        </span>
                                        <div className="text-[10px] font-bold text-black/30">ID: {client.id}</div>
                                    </div>
                                </div>

                                <h4 className="text-2xl font-bold mb-2 text-black tracking-tight group-hover:translate-x-1 transition-transform">{client.name}</h4>
                                <div className="flex items-center gap-2 mb-8 text-[var(--color-brand-text-muted)] text-xs font-medium opacity-60">
                                    <Globe size={14} /> {client.id}.techdine.io
                                </div>

                                <div className="grid grid-cols-2 gap-3 mb-8">
                                    <div className="p-4 bg-gray-50 rounded-lg border border-[var(--border)] flex flex-col gap-1">
                                        <span className="text-[10px] font-bold text-black/40 uppercase tracking-wider">Plan</span>
                                        <span className="font-bold text-xs text-black">{client.packageType?.replace('_', ' ') || 'Suite'}</span>
                                    </div>
                                    <div className={`p-4 rounded-lg border flex flex-col gap-1 ${client.plan?.expiryDate && (client.plan.expiryDate.toDate() < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))
                                        ? 'bg-red-50 border-red-200'
                                        : 'bg-gray-50 border-[var(--border)]'
                                        }`}>
                                        <span className={`text-[10px] font-bold uppercase tracking-wider ${client.plan?.expiryDate && (client.plan.expiryDate.toDate() < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))
                                            ? 'text-red-500'
                                            : 'text-black/40'
                                            }`}>Renewal</span>
                                        <span className={`font-bold text-xs flex items-center gap-1 ${client.plan?.expiryDate && (client.plan.expiryDate.toDate() < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))
                                            ? 'text-red-600'
                                            : 'text-black'
                                            }`}>
                                            <Clock size={12} />
                                            {client.plan?.expiryDate?.toDate().toLocaleDateString('en-GB') || 'N/A'}
                                        </span>
                                    </div>
                                </div>

                                {client.services && client.services.length > 0 ? (
                                    <div className="space-y-2 mb-6">
                                        {client.services.map((service: any) => (
                                            <a
                                                key={service.id}
                                                href={service.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center justify-between p-3 bg-brand-accent/5 rounded-xl border border-brand-accent/10 hover:bg-brand-accent/10 transition-colors group/link"
                                            >
                                                <span className="text-[10px] font-bold text-brand-accent uppercase tracking-widest">{service.name}</span>
                                                <Link size={12} className="text-brand-accent group-hover/link:translate-x-1 transition-transform" />
                                            </a>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="h-4" />
                                )}
                                <Button className="w-full h-12 rounded-xl bg-brand-accent text-white hover:opacity-90 font-bold text-sm gap-2 group/btn shadow-lg border-0">
                                    Manage Project <ChevronRight size={18} className="group-hover/btn:translate-x-1 transition-transform" />
                                </Button>
                            </div>
                        ))}

                        <button
                            onClick={() => router.push("/request")}
                            className="p-8 border-2 border-dashed border-[var(--border)] rounded-[var(--radius-xl)] flex flex-col items-center justify-center gap-4 hover:border-black/10 hover:bg-white transition-all group min-h-[400px]"
                        >
                            <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform border border-[var(--border)]">
                                <ShoppingBag size={20} className="text-black/20" />
                            </div>
                            <div className="text-center">
                                <div className="font-bold text-sm text-black">Add New Project</div>
                                <div className="text-[11px] text-black/40 font-medium mt-1">Scale your empire</div>
                            </div>
                        </button>
                    </div>
                )}
            </section>

            {/* Tutorial / Coming Soon */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-10">
                <div className="lg:col-span-2 p-10 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] flex flex-col md:flex-row items-center justify-between gap-8 relative overflow-hidden group shadow-sm">
                    <div className="space-y-2 relative z-10">
                        <h4 className="text-2xl font-bold tracking-tight text-black">Instructional Modules</h4>
                        <p className="text-[var(--color-brand-text-muted)] text-sm font-medium max-w-sm">Deep-dive video tutorials on managing inventory, staffing, and customer retention coming soon.</p>
                    </div>
                    <div className="px-6 py-3 bg-gray-50 border border-[var(--border)] rounded-2xl font-bold text-xs relative z-10 group-hover:scale-105 transition-transform text-black">
                        Launching Q1 2026
                    </div>
                    <div className="absolute -bottom-10 -right-10 opacity-5 group-hover:opacity-10 transition-opacity text-black">
                        <BookOpen size={200} />
                    </div>
                </div>

                <div className="p-10 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] flex flex-col justify-between group shadow-sm">
                    <div className="space-y-4">
                        <div className="w-12 h-12 bg-black text-white rounded-2xl flex items-center justify-center border border-white/10">
                            <CreditCard size={20} />
                        </div>
                        <h4 className="text-2xl font-bold tracking-tight text-black">Billing Protocol</h4>
                        <p className="text-[var(--color-brand-text-muted)] text-sm font-medium leading-relaxed">Centralized invoices and payment history records for all your restaurants.</p>
                    </div>
                    <Link href="/billing" className="mt-8">
                        <Button variant="outline" className="w-full h-12 border-[var(--border)] hover:bg-black hover:text-white transition-all font-bold text-sm rounded-xl">Secure Invoices</Button>
                    </Link>
                </div>
            </div>
        </div>
    );
}
