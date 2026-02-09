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
        <section id="infrastructure" className="relative overflow-hidden bg-[var(--background)] py-[var(--spacing-section)]">
            <div className="absolute top-1/2 left-0 w-[600px] h-[600px] bg-brand-accent/5 blur-[120px] rounded-full -translate-x-1/2" />
            <div className="absolute right-0 top-0 w-[400px] h-[400px] bg-brand-purple/5 blur-[100px] rounded-full translate-x-1/3" />

            <div className="max-w-7xl mx-auto px-6 relative z-10">
                <div className="flex flex-col lg:flex-row items-center gap-24">
                    <div className="flex-1">
                        <motion.h2
                            initial={{ opacity: 0, x: -20 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            className="text-5xl md:text-8xl font-black mb-10 leading-[0.9] text-black uppercase tracking-tighter italic"
                        >
                            Dedicated <br /> <span className="text-gradient">Infrastructure</span>
                        </motion.h2>
                        <motion.p
                            initial={{ opacity: 0, x: -20 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.2 }}
                            className="text-[var(--color-brand-text-muted)] text-xl mb-16 leading-relaxed font-medium"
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
                                        <div className="p-3 bg-brand-accent/10 border border-brand-accent/20 rounded-xl shadow-sm">
                                            <point.icon className="w-6 h-6 text-brand-accent" />
                                        </div>
                                    </div>
                                    <div>
                                        <h4 className="font-black text-black text-lg mb-2 uppercase tracking-tighter">{point.title}</h4>
                                        <p className="text-[var(--color-brand-text-muted)] leading-relaxed font-medium text-sm">{point.text}</p>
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
                            className="p-10 rounded-[var(--radius-2xl)] bg-white border border-brand-accent/10 relative overflow-hidden shadow-3xl group transition-all hover:border-brand-accent/30"
                        >
                            {/* Abstract Glow */}
                            <div className="absolute top-0 right-0 w-64 h-64 bg-brand-accent/5 blur-[80px] -mr-32 -mt-32 rounded-full" />

                            {/* Visual representation of server nodes */}
                            <div className="space-y-6 relative z-10">
                                {[1, 2, 3].map((i) => (
                                    <div key={i} className="flex items-center gap-6 p-6 rounded-2xl bg-gray-50/50 border border-[var(--border)] group-hover:border-brand-accent/20 transition-colors">
                                        <div className="w-4 h-4 rounded-full bg-brand-accent animate-pulse shadow-[0_0_15px_rgba(79,70,229,0.3)]" />
                                        <div className="flex-1">
                                            <div className="h-2 w-1/2 bg-brand-accent/10 rounded-full mb-3" />
                                            <div className="h-2 w-1/3 bg-brand-accent/5 rounded-full" />
                                        </div>
                                        <div className="text-brand-accent/60 text-[10px] font-black tracking-[0.2em] uppercase">NODE-0{i} [ACTIVE]</div>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-10 p-8 rounded-2xl bg-black border border-white/10 font-mono text-xs leading-relaxed relative z-10 shadow-2xl">
                                <div className="flex gap-2 mb-2">
                                    <span className="text-white/20">$</span>
                                    <span className="text-white/40 tracking-wide font-bold">provisioning_isolated_node_v3...</span>
                                </div>
                                <div className="flex gap-2 mb-2">
                                    <span className="text-white/20">$</span>
                                    <span className="text-brand-accent tracking-wide font-black uppercase tracking-widest text-[9px] shadow-[0_0_10px_rgba(79,70,229,0.2)]">status: [OPTIMIZED]</span>
                                </div>
                                <div className="flex gap-2">
                                    <span className="text-white/20">$</span>
                                    <span className="text-white animate-pulse font-bold">ready_to_serve_traffic_0x9A_STABLE</span>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </div>
        </section>
    );
};
