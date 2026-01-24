"use client";

import React from "react";
import { motion } from "framer-motion";
import { Server, ShieldCheck, Zap, Lock } from "lucide-react";

export const Infrastructure = () => {
    const points = [
        { icon: Server, title: "Isolated Resources", text: "No shared CPU or memory. Your restaurant runs on its own dedicated node." },
        { icon: ShieldCheck, title: "Private Database", text: "Your data is strictly yours. Isolated storage ensures zero cross-contamination." },
        { icon: Zap, title: "High-Speed Access", text: "Globally distributed infrastructure ensures ultra-low latency for your staff and customers." },
        { icon: Lock, title: "Enterprise Security", text: "Bank-grade encryption and isolated environments protect your business 24/7." },
    ];

    return (
        <section id="infrastructure" className="py-48 relative overflow-hidden bg-brand-dark">
            <div className="absolute top-1/2 left-0 w-[500px] h-[500px] bg-brand-accent/5 blur-[120px] rounded-full -translate-x-1/2" />

            <div className="max-w-7xl mx-auto px-6 relative z-10">
                <div className="flex flex-col lg:flex-row items-center gap-24">
                    <div className="flex-1">
                        <motion.h2
                            initial={{ opacity: 0, x: -20 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            className="text-5xl md:text-6xl font-black mb-10 leading-[1.1]"
                        >
                            Dedicated <span className="text-brand-accent">Infrastructure</span> <br /> for Every Client.
                        </motion.h2>
                        <motion.p
                            initial={{ opacity: 0, x: -20 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.2 }}
                            className="text-brand-text-muted text-xl mb-16 leading-relaxed"
                        >
                            Unlike generic platforms, we provide a dedicated environment for each business.
                            This means you never compete for resources, your data stays isolated, and your
                            system stays lightning-fast even during peak hours.
                        </motion.p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-10">
                            {points.map((point, index) => (
                                <motion.div
                                    key={point.title}
                                    initial={{ opacity: 0, y: 10 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true }}
                                    transition={{ delay: index * 0.1 + 0.3 }}
                                    className="flex gap-5"
                                >
                                    <div className="shrink-0">
                                        <div className="p-3 bg-brand-surface border border-white/5 rounded-xl">
                                            <point.icon className="w-6 h-6 text-brand-accent" />
                                        </div>
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-white text-lg mb-2">{point.title}</h4>
                                        <p className="text-brand-text-muted leading-relaxed">{point.text}</p>
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    </div>

                    <div className="flex-1 w-full max-w-2xl relative">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            whileInView={{ opacity: 1, scale: 1 }}
                            viewport={{ once: true }}
                            className="p-10 rounded-[4rem] bg-brand-surface border border-white/10 relative overflow-hidden shadow-3xl"
                        >
                            {/* Visual representation of server nodes */}
                            <div className="space-y-6">
                                {[1, 2, 3].map((i) => (
                                    <div key={i} className="flex items-center gap-6 p-6 rounded-2xl bg-brand-dark/50 border border-white/5">
                                        <div className="w-4 h-4 rounded-full bg-brand-accent animate-pulse shadow-[0_0_15px_rgba(217,249,157,0.5)]" />
                                        <div className="flex-1">
                                            <div className="h-2 w-1/2 bg-brand-accent/20 rounded-full mb-3" />
                                            <div className="h-2 w-1/3 bg-brand-accent/10 rounded-full" />
                                        </div>
                                        <div className="text-brand-accent text-xs font-mono tracking-wider">NODE-0{i} [ACTIVE]</div>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-10 p-8 rounded-2xl bg-brand-dark/80 border border-brand-accent/10 font-mono text-sm leading-relaxed">
                                <div className="flex gap-2 mb-2">
                                    <span className="text-brand-accent">$</span>
                                    <span className="text-white/80 tracking-wide">provisioning_isolated_node_v2...</span>
                                </div>
                                <div className="flex gap-2 mb-2">
                                    <span className="text-brand-accent">$</span>
                                    <span className="text-white/80 tracking-wide">status: [OPTIMIZED]</span>
                                </div>
                                <div className="flex gap-2">
                                    <span className="text-brand-accent">$</span>
                                    <span className="text-brand-accent animate-pulse">ready_to_serve_traffic_0x3F</span>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </div>
        </section>
    );
};
