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
        color: "from-blue-500/20 to-cyan-500/20",
    },
    {
        id: "customer",
        name: "Customer Website",
        icon: Smartphone,
        description: "A high-conversion ordering portal branded for your restaurant. Seamless mobile ordering and secure checkout.",
        color: "from-brand-accent/20 to-green-500/20",
    },
    {
        id: "kds",
        name: "Kitchen Display (KDS)",
        icon: ChefHat,
        description: "Optimized for speed and accuracy. Instant order visibility for chefs with priority sorting and prep-timers.",
        color: "from-orange-500/20 to-red-500/20",
    },
    {
        id: "dispatch",
        name: "Dispatch Dashboard",
        icon: Truck,
        description: "Precision delivery management. Track riders in real-time, optimize routes, and keep customers informed.",
        color: "from-purple-500/20 to-pink-500/20",
    },
];

export const Ecosystem = () => {
    const [activeApp, setActiveApp] = useState(apps[0]);

    return (
        <section className="py-48 bg-brand-dark/50">
            <div className="max-w-7xl mx-auto px-6">
                <div className="text-center mb-24 px-4">
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-4xl md:text-6xl font-black mb-8 leading-tight"
                    >
                        Built for Every Pillar <br className="hidden md:block" /> of Your Business.
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 }}
                        className="text-brand-text-muted text-xl max-w-2xl mx-auto"
                    >
                        Four specialized portals, one unified experience.
                    </motion.p>
                </div>

                <div className="flex flex-col lg:flex-row gap-12 items-stretch min-h-[600px]">
                    {/* Side Menu */}
                    <div className="lg:w-1/3 flex flex-col gap-4">
                        {apps.map((app) => (
                            <button
                                key={app.id}
                                onClick={() => setActiveApp(app)}
                                className={cn(
                                    "p-8 rounded-[2rem] text-left transition-all relative overflow-hidden group border",
                                    activeApp.id === app.id
                                        ? "bg-brand-surface border-brand-accent/30 shadow-2xl shadow-brand-accent/10"
                                        : "bg-brand-surface/10 border-white/5 hover:bg-brand-surface/20"
                                )}
                            >
                                <div className="flex items-center gap-6 relative z-10">
                                    <div className={cn(
                                        "p-4 rounded-2xl bg-brand-dark border transition-colors",
                                        activeApp.id === app.id ? "border-brand-accent/50" : "border-white/10"
                                    )}>
                                        <app.icon className={cn(
                                            "w-7 h-7 transition-colors",
                                            activeApp.id === app.id ? "text-brand-accent" : "text-brand-text-muted"
                                        )} />
                                    </div>
                                    <div>
                                        <h3 className="text-2xl font-bold text-white mb-1 tracking-tight">{app.name}</h3>
                                        <p className={cn(
                                            "text-sm transition-opacity duration-300",
                                            activeApp.id === app.id ? "text-brand-accent opacity-100" : "text-brand-text-muted opacity-60"
                                        )}>
                                            {activeApp.id === app.id ? "Currently View" : "Explore features"}
                                        </p>
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>

                    {/* Display Area */}
                    <div className="lg:w-2/3 h-full">
                        <div className="h-full min-h-[500px] relative">
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={activeApp.id}
                                    initial={{ opacity: 0, scale: 0.98, y: 10 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.98, y: -10 }}
                                    transition={{ duration: 0.4, ease: "easeOut" }}
                                    className={cn(
                                        "h-full rounded-[3.5rem] p-12 md:p-16 bg-gradient-to-br border border-white/10 flex flex-col justify-between shadow-3xl",
                                        activeApp.color
                                    )}
                                >
                                    <div className="max-w-xl">
                                        <activeApp.icon className="w-20 h-20 text-brand-accent mb-8 opacity-80" />
                                        <h2 className="text-5xl md:text-6xl font-black mb-8 italic tracking-tighter">{activeApp.name}</h2>
                                        <p className="text-2xl md:text-3xl text-white/90 leading-relaxed font-light">
                                            "{activeApp.description}"
                                        </p>
                                    </div>

                                    <div className="mt-12 grid grid-cols-3 gap-6 opacity-40">
                                        {[1, 2, 3].map((i) => (
                                            <div key={i} className="h-40 rounded-3xl bg-brand-dark/40 backdrop-blur-md border border-white/10 p-4" />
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
