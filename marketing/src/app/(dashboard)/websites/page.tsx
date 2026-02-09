"use client";

import React, { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { collection, query, where, getDocs } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { Globe, Clock, ChevronRight, ShoppingBag } from "lucide-react";
import { Button } from "@/components/Button";
import { useDashboard } from "@/context/DashboardContext";

export default function WebsitesPage() {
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
        <div className="p-6 md:p-10 space-y-6 bg-gray-50/30 min-h-full">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h2 className="text-2xl md:text-3xl font-black tracking-tighter uppercase leading-[0.9] text-black">
                        Licensed <span className="text-brand-accent">Hubs</span>
                    </h2>
                    <p className="text-[var(--color-brand-text-muted)] font-medium mt-4 text-lg">Manage your decentralized restaurant services and domains.</p>
                </div>
                <Button className="h-14 px-10 bg-brand-accent text-white font-black uppercase tracking-widest text-[10px] rounded-xl flex items-center gap-2 hover:scale-105 transition-transform shadow-lg shadow-brand-accent/30 border-0">
                    Deploy New Project
                </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
                {clients.map((client) => (
                    <div key={client.id} className="group p-8 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] hover:border-brand-accent/20 transition-all duration-500 shadow-sm hover:shadow-xl">
                        <div className="flex justify-between items-start mb-8">
                            <div className="w-14 h-14 rounded-2xl bg-brand-accent text-white flex items-center justify-center text-xl font-black group-hover:scale-110 transition-transform shadow-lg shadow-brand-accent/20">
                                {client.name.charAt(0)}
                            </div>
                            <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-[0.2em] border ${client.status === 'active' ? 'border-brand-accent/10 text-brand-accent bg-brand-accent/5' : 'border-red-500/10 text-red-500 bg-red-500/5'}`}>
                                {client.status}
                            </span>
                        </div>

                        <h4 className="text-2xl font-black mb-2 uppercase tracking-tighter text-black group-hover:translate-x-1 transition-transform">{client.name}</h4>
                        <div className="flex items-center gap-2 mb-10 text-[var(--color-brand-text-muted)] text-[10px] font-black tracking-widest uppercase opacity-60">
                            <Globe size={12} className="text-brand-accent" /> {client.id}.techdine.io
                        </div>

                        <div className="space-y-3 mb-10">
                            <div className="p-5 bg-gray-50/50 rounded-xl border border-[var(--border)] flex justify-between items-center transition-colors group-hover:bg-brand-accent/[0.02] group-hover:border-brand-accent/10">
                                <span className="text-[9px] font-black text-black/40 uppercase tracking-[0.2em]">Renewal Date</span>
                                <span className="font-black text-[10px] uppercase tracking-widest flex items-center gap-2 text-black"><Clock size={12} className="text-brand-accent" /> {client.plan?.expiryDate?.toDate().toLocaleDateString('en-GB') || 'N/A'}</span>
                            </div>

                            {client.services && client.services.length > 0 ? client.services.map((service: any) => (
                                <a
                                    key={service.id}
                                    href={service.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-5 bg-gray-50/50 rounded-xl border border-[var(--border)] flex justify-between items-center transition-all hover:bg-brand-accent/5 hover:border-brand-accent/20 cursor-pointer group/service"
                                >
                                    <div className="flex flex-col">
                                        <span className="text-[9px] font-black text-black/40 uppercase tracking-[0.2em]">{service.type}</span>
                                        <span className="text-[11px] font-black text-black uppercase tracking-tight">{service.name}</span>
                                    </div>
                                    <span className="font-black text-[9px] uppercase tracking-widest flex items-center gap-1 text-brand-accent group-hover/service:gap-2 transition-all">
                                        Open <ChevronRight size={12} />
                                    </span>
                                </a>
                            )) : (
                                <div className="p-5 bg-gray-50/20 rounded-xl border border-dashed border-[var(--border)] text-center">
                                    <span className="text-[9px] font-black text-black/20 uppercase tracking-[0.2em]">No services linked</span>
                                </div>
                            )}
                        </div>

                        <Button className="w-full h-14 rounded-2xl bg-black text-white hover:bg-brand-accent font-black uppercase tracking-widest text-[10px] gap-2 group/btn transition-colors border-0">
                            Manage Project <ChevronRight size={14} className="group-hover/btn:translate-x-1 transition-transform" />
                        </Button>
                    </div>
                ))}

                <button className="p-8 border-2 border-dashed border-gray-200 rounded-[var(--radius-xl)] flex flex-col items-center justify-center gap-4 hover:border-brand-accent/20 hover:bg-white transition-all group min-h-[400px]">
                    <div className="w-14 h-14 bg-gray-50 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform border border-[var(--border)] group-hover:bg-brand-accent/10 group-hover:border-brand-accent/20">
                        <ShoppingBag size={24} className="text-black/20 group-hover:text-brand-accent transition-colors" />
                    </div>
                    <div className="text-center">
                        <div className="font-black text-[10px] uppercase tracking-widest text-black">Add New Project</div>
                        <div className="text-[9px] text-[var(--color-brand-text-muted)] font-black uppercase tracking-widest mt-2 opacity-60">Scale your empire</div>
                    </div>
                </button>
            </div>
        </div>
    );
}
