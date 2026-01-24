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
        <section id="solution" className="py-48 bg-brand-dark">
            <div className="max-w-7xl mx-auto px-6">
                <div className="text-center mb-32">
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-5xl md:text-6xl font-black mb-8"
                    >
                        A Complete <span className="text-brand-accent">Ecosystem</span>
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 }}
                        className="text-brand-text-muted text-xl max-w-2xl mx-auto"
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
                            className="p-10 rounded-[2.5rem] bg-brand-surface border border-brand-border hover:border-brand-accent/30 transition-all group relative"
                        >
                            <div className="w-16 h-16 bg-brand-dark rounded-2xl flex items-center justify-center mb-8 group-hover:scale-110 transition-transform">
                                <feature.icon className="w-8 h-8 text-brand-accent" />
                            </div>
                            <h3 className="text-2xl font-bold mb-4 text-white">{feature.title}</h3>
                            <p className="text-brand-text-muted leading-relaxed text-lg">
                                {feature.description}
                            </p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
};
