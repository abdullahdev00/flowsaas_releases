"use client";

import React from "react";
import { motion } from "framer-motion";
import { LayoutDashboard, ChefHat, ShoppingBag, Terminal, Database, Smartphone } from "lucide-react";

const features = [
    {
        title: "Admin Hub",
        description: "Complete control over orders, inventory, staff, and analytics in one sleek dashboard.",
        icon: LayoutDashboard,
    },
    {
        title: "Kitchen (KDS)",
        description: "Paperless kitchen operations with real-time order routing and status monitoring.",
        icon: ChefHat,
    },
    {
        title: "Branded Site",
        description: "Every restaurant gets a premium, mobile-optimized ordering website for their customers.",
        icon: ShoppingBag,
    },
    {
        title: "Dispatch UI",
        description: "Manage riders, track deliveries, and optimize routes for maximum efficiency.",
        icon: Terminal,
    },
    {
        title: "Private Server",
        description: "Your own dedicated server and database. No shared resources, ever.",
        icon: Database,
    },
    {
        title: "Mobile Apps",
        description: "Powerful apps for both staff and customers, optimized for high-speed interaction.",
        icon: Smartphone,
    },
];

export const Features = () => {
    return (
        <section id="solution" className="bg-[var(--background)]">
            <div className="max-w-7xl mx-auto px-6">
                <div className="text-center mb-32">
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-5xl md:text-8xl font-black mb-8 text-[var(--foreground)] uppercase tracking-tighter leading-none"
                    >
                        A Complete <span className="text-gradient">Ecosystem</span>
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 }}
                        className="text-[var(--color-brand-text-muted)] text-xl max-w-2xl mx-auto font-medium"
                    >
                        Everything you need to run a high-performance modern restaurant,
                        backed by isolated infrastructure.
                    </motion.p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
                    {features.map((feature, index) => (
                        <motion.div
                            key={feature.title}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: index * 0.1 }}
                            className="p-10 rounded-[var(--radius-xl)] bg-white border border-[var(--border)] hover:border-brand-accent/30 transition-all group relative overflow-hidden shadow-sm hover:shadow-xl"
                        >
                            <div className="absolute -right-4 -bottom-4 opacity-[0.03] group-hover:scale-125 transition-transform group-hover:opacity-10 text-brand-accent">
                                <feature.icon size={120} />
                            </div>
                            <div className="w-16 h-16 bg-brand-accent/10 rounded-2xl border border-brand-accent/20 flex items-center justify-center mb-8 group-hover:rotate-6 transition-all relative z-10 shadow-sm">
                                <feature.icon className="w-8 h-8 text-brand-accent" />
                            </div>
                            <h3 className="text-2xl font-black mb-4 text-black uppercase tracking-tighter relative z-10 group-hover:translate-x-1 transition-transform">{feature.title}</h3>
                            <p className="text-[var(--color-brand-text-muted)] leading-relaxed text-lg font-medium relative z-10">
                                {feature.description}
                            </p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
};
