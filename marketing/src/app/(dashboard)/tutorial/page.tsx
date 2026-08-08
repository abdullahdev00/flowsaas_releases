"use client";

import React from "react";
import { BookOpen, PlayCircle, Clock, ArrowRight, Star } from "lucide-react";
import { Button } from "@/components/Button";
import Link from "next/link";

export default function TutorialPage() {
    const modules = [
        { title: "LAN & MongoDB Setup", category: "Infrastructure", duration: "10m", href: "/tutorial/lan-setup" },
        { title: "Dashboard Architecture", category: "Core Ops", duration: "15m", href: "#" },
        { title: "Staff Protocol Setup", category: "HR Management", duration: "20m", href: "#" },
        { title: "Customer Retention Loops", category: "Growth", duration: "30m", href: "#" },
        { title: "Cloud Backup Strategy", category: "Infrastructure", duration: "12m", href: "#" },
        { title: "Kitchen Display Logic", category: "Orders", duration: "25m", href: "#" },
        { title: "Rider Dispatch Sync", category: "Last Mile", duration: "18m", href: "#" },
    ];

    return (
        <div className="p-6 md:p-10 space-y-12 bg-gray-50/30 min-h-full">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h2 className="text-2xl md:text-3xl font-black tracking-tighter uppercase leading-[0.9] text-black">
                        Instructional <span className="text-brand-accent">Library</span>
                    </h2>
                    <p className="text-[var(--color-brand-text-muted)] font-medium mt-4 text-lg">Master the Hafizsons ecosystem with targeted instructional modules.</p>
                </div>
            </div>

            {/* Featured Series */}
            <div className="relative p-12 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] overflow-hidden group shadow-sm hover:shadow-xl transition-all hover:border-brand-accent/20">
                <div className="absolute top-0 right-0 w-1/3 h-full bg-gradient-to-l from-brand-accent/5 to-transparent pointer-events-none" />
                <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-brand-accent/5 blur-[100px] rounded-full" />

                <div className="relative z-10 space-y-8 max-w-xl">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 border border-brand-accent/20 text-brand-accent bg-brand-accent/5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] shadow-sm">
                        Top Rated System
                    </div>
                    <h3 className="text-3xl md:text-4xl font-black tracking-tighter uppercase leading-[0.9] text-black">Mastering Integrated <br /> <span className="text-brand-accent">Inventory Control</span></h3>
                    <p className="text-[var(--color-brand-text-muted)] font-medium leading-relaxed text-lg">
                        Learn how to architect your menu with automated stock deduction, recipe management, and real-time replenishment logic.
                    </p>
                    <div className="flex items-center gap-6 text-[10px] font-black uppercase tracking-[0.3em] text-[var(--color-brand-text-muted)]">
                        <span className="flex items-center gap-2"><Clock size={14} className="text-brand-accent" /> 45 Minutes</span>
                        <span className="flex items-center gap-2 text-black"><Star size={14} fill="#6366f1" className="text-brand-accent" /> 4.9 Rating</span>
                    </div>
                    <Button className="h-16 px-12 bg-brand-accent text-white font-black uppercase tracking-widest text-xs rounded-2xl flex gap-3 hover:scale-[1.02] transition-transform shadow-lg shadow-brand-accent/30 border-0">
                        Initialize Session <PlayCircle size={24} />
                    </Button>
                </div>
            </div>

            {/* Modules Grid */}
            <div className="space-y-8">
                <div className="flex items-center gap-3 border-b border-[var(--border)] pb-8">
                    <div className="p-2 bg-brand-accent/10 text-brand-accent rounded-xl border border-brand-accent/20">
                        <BookOpen size={18} />
                    </div>
                    <h3 className="font-black text-[10px] uppercase tracking-[0.3em] text-[var(--color-brand-text-muted)]">Deployment Curriculum</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {modules.map((module, i) => (
                        <Link href={module.href} key={i} className="group p-10 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] hover:border-brand-accent/30 transition-all cursor-pointer relative overflow-hidden shadow-sm hover:shadow-xl">
                            <div className="absolute -right-4 -bottom-4 opacity-[0.03] group-hover:scale-125 transition-transform group-hover:opacity-10 text-brand-accent">
                                <PlayCircle size={100} />
                            </div>
                            <div className="space-y-6 relative z-10">
                                <div className="flex justify-between items-start">
                                    <span className="text-[9px] font-black text-brand-accent uppercase tracking-[0.2em] border border-brand-accent/10 bg-brand-accent/5 px-3 py-1 rounded-full">{module.category}</span>
                                    <span className="text-[9px] font-black text-black/40 uppercase tracking-widest opacity-60">{module.duration}</span>
                                </div>
                                <h4 className="text-xl font-black uppercase tracking-tighter group-hover:text-brand-accent transition-colors leading-tight text-black">{module.title}</h4>
                                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-black/20 pt-4 opacity-40 group-hover:opacity-100 group-hover:text-brand-accent transition-all">
                                    Proceed <ArrowRight size={14} />
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            </div>
        </div>
    );
}
