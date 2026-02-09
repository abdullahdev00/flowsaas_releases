"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { Monitor, Smartphone, ChefHat, Truck } from "lucide-react";

const apps = [
    {
        id: "admin",
        name: "Admin Hub",
        icon: Monitor,
        description: "Your operations headquarters. Manage menus, track multi-branch performance, and access deep business analytics.",
        color: "from-brand-accent/20 to-brand-purple/5",
    },
    {
        id: "customer",
        name: "Customer Site",
        icon: Smartphone,
        description: "A high-conversion ordering portal branded for your restaurant. Seamless mobile ordering and secure checkout.",
        color: "from-brand-accent/10 to-transparent",
    },
    {
        id: "kds",
        name: "Kitchen Display",
        icon: ChefHat,
        description: "Optimized for speed and accuracy. Instant order visibility for chefs with priority sorting and prep-timers.",
        color: "from-brand-purple/10 to-transparent",
    },
    {
        id: "dispatch",
        name: "Dispatch Sync",
        icon: Truck,
        description: "Precision delivery management. Track riders in real-time, optimize routes, and keep customers informed.",
        color: "from-brand-accent/5 to-brand-purple/5",
    },
];

export const Ecosystem = () => {
    const [activeApp, setActiveApp] = useState(apps[0]);

    return (
        <section className="bg-[var(--background)] py-[var(--spacing-section)]">
            <div className="max-w-7xl mx-auto px-6">
                <div className="text-center mb-24 px-4">
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-4xl md:text-7xl font-black mb-8 leading-[0.9] text-black uppercase tracking-tighter"
                    >
                        Built for Every <span className="text-brand-accent">Pillar</span> <br className="hidden md:block" /> of Your Business.
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 }}
                        className="text-[var(--color-brand-text-muted)] text-xl max-w-2xl mx-auto font-medium"
                    >
                        Four specialized portals, one unified experience.
                    </motion.p>
                </div>

                <div className="flex flex-col lg:flex-row gap-8 items-stretch min-h-[600px]">
                    {/* Side Menu */}
                    <div className="lg:w-1/3 flex flex-col gap-4">
                        {apps.map((app) => (
                            <button
                                key={app.id}
                                onClick={() => setActiveApp(app)}
                                className={cn(
                                    "p-8 rounded-[var(--radius-xl)] text-left transition-all relative overflow-hidden group border",
                                    activeApp.id === app.id
                                        ? "bg-white border-brand-accent/30 shadow-2xl shadow-brand-accent/10"
                                        : "bg-white/50 border-[var(--border)] hover:bg-white hover:border-brand-accent/10"
                                )}
                            >
                                <div className="flex items-center gap-6 relative z-10">
                                    <div className={cn(
                                        "p-4 rounded-2xl transition-all",
                                        activeApp.id === app.id ? "bg-brand-accent text-white shadow-lg shadow-brand-accent/30 scale-110" : "bg-brand-accent/5 text-brand-accent border border-brand-accent/10"
                                    )}>
                                        <app.icon className="w-7 h-7" />
                                    </div>
                                    <div>
                                        <h3 className={cn(
                                            "text-2xl font-black mb-1 tracking-tighter uppercase transition-colors",
                                            activeApp.id === app.id ? "text-black" : "text-black/40 group-hover:text-black/60"
                                        )}>{app.name}</h3>
                                        <p className={cn(
                                            "text-[10px] font-black uppercase tracking-widest transition-opacity duration-300",
                                            activeApp.id === app.id ? "text-brand-accent opacity-100" : "text-black/20 opacity-0 group-hover:opacity-100"
                                        )}>
                                            {activeApp.id === app.id ? "Currently Viewing" : "Explore Module"}
                                        </p>
                                    </div>
                                </div>
                                {activeApp.id === app.id && (
                                    <motion.div layoutId="active-pill" className="absolute left-0 top-0 bottom-0 w-1 bg-brand-accent" />
                                )}
                            </button>
                        ))}
                    </div>

                    {/* Display Area */}
                    <div className="lg:w-2/3 h-full">
                        <div className="h-full min-h-[500px] relative">
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={activeApp.id}
                                    initial={{ opacity: 0, x: 20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: -20 }}
                                    transition={{ duration: 0.4, ease: "easeOut" }}
                                    className={cn(
                                        "h-full rounded-[var(--radius-2xl)] p-12 md:p-16 bg-gradient-to-br border border-brand-accent/10 flex flex-col justify-between shadow-3xl relative overflow-hidden",
                                        activeApp.color
                                    )}
                                >
                                    {/* Abstract background shapes */}
                                    <div className="absolute top-0 right-0 w-96 h-96 bg-brand-accent/5 blur-[100px] -mr-48 -mt-48 rounded-full" />
                                    <div className="absolute bottom-0 left-0 w-64 h-64 bg-brand-purple/5 blur-[80px] -ml-32 -mb-32 rounded-full" />

                                    <div className="max-w-xl relative z-10">
                                        <div className="p-4 bg-white/80 backdrop-blur-sm border border-brand-accent/10 rounded-3xl w-fit mb-12 shadow-sm">
                                            <activeApp.icon className="w-12 h-12 text-brand-accent" />
                                        </div>
                                        <h2 className="text-5xl md:text-7xl font-black mb-8 uppercase tracking-tighter leading-[0.9] text-black italic">
                                            {activeApp.name.split(' ')[0]} <br />
                                            <span className="text-brand-accent">{activeApp.name.split(' ').slice(1).join(' ')}</span>
                                        </h2>
                                        <p className="text-xl md:text-2xl text-black leading-relaxed font-medium">
                                            "{activeApp.description}"
                                        </p>
                                    </div>

                                    <div className="mt-12 grid grid-cols-2 md:grid-cols-3 gap-6 opacity-40 relative z-10">
                                        {[1, 2, 3].map((i) => (
                                            <div key={i} className="h-32 rounded-3xl bg-white/40 backdrop-blur-md border border-brand-accent/10 p-4 shadow-sm" />
                                        ))}
                                    </div>
                                </motion.div>
                            </AnimatePresence>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};
