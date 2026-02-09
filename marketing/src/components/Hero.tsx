"use client";

import React from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Button } from "./Button";
import Image from "next/image";
import { ArrowRight, Play } from "lucide-react";

export const Hero = () => {
    const { scrollYProgress } = useScroll();

    // Hero content fades out and moves up
    const contentY = useTransform(scrollYProgress, [0, 0.2], [0, -50]);
    const contentOpacity = useTransform(scrollYProgress, [0, 0.15], [1, 0]);

    // Simple Scale Zoom as you scroll
    const imageScale = useTransform(scrollYProgress, [0, 0.4], [1, 1.2]);
    const imageY = useTransform(scrollYProgress, [0, 0.4], [50, 0]);

    return (
        <section className="relative pt-[20vh] pb-[var(--spacing-section)] overflow-hidden min-h-[140vh] flex flex-col items-center bg-[var(--background)]">
            {/* Background Glow - Premium Branded */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[1200px] h-[600px] bg-brand-accent/[0.05] blur-[120px] rounded-full -z-10" />
            <div className="absolute -top-[10%] right-0 w-[400px] h-[400px] bg-brand-purple/[0.05] blur-[100px] rounded-full -z-10" />

            <motion.div
                style={{ y: contentY, opacity: contentOpacity }}
                className="max-w-7xl mx-auto px-6 text-center relative z-10 mb-[var(--spacing-container)]"
            >
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6 }}
                >
                    <div className="inline-flex items-center gap-2 bg-brand-accent/[0.03] border border-brand-accent/10 px-4 py-2 rounded-full mb-8 shadow-sm">
                        <span className="w-2 h-2 bg-brand-accent rounded-full animate-pulse shadow-[0_0_10px_rgba(79,70,229,0.5)]" />
                        <span className="text-brand-accent text-[10px] font-black tracking-[0.2em] uppercase">
                            Next-Gen Restaurant OS
                        </span>
                    </div>
                </motion.div>

                <motion.h1
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.2 }}
                    className="text-5xl md:text-7xl lg:text-9xl font-black tracking-tighter mb-8 leading-[0.9] text-black uppercase"
                >
                    Your Brand. <br />
                    <span className="text-gradient">Your Control.</span>
                </motion.h1>

                <motion.p
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.4 }}
                    className="text-xl md:text-2xl text-[var(--color-brand-text-muted)] max-w-3xl mx-auto mb-12 font-medium"
                >
                    Transform your restaurant with a dedicated cloud infrastructure. No shared resources,
                    maximum speed, and a premium ordering experience for your customers.
                </motion.p>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.6 }}
                    className="flex flex-col sm:flex-row items-center justify-center gap-6"
                >
                    <Button size="lg" className="group bg-brand-accent text-white hover:scale-105 transition-all min-w-[220px] h-16 rounded-2xl font-black uppercase tracking-widest text-[11px] shadow-xl shadow-brand-accent/30 border-0">
                        Get a Demo
                        <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                    </Button>
                    <Button variant="outline" size="lg" className="group border-brand-accent/10 bg-brand-accent/5 hover:bg-brand-accent hover:text-white min-w-[220px] h-16 rounded-2xl font-black uppercase tracking-widest text-[11px] text-brand-accent transition-all">
                        <Play className="mr-2 w-5 h-5 fill-current" />
                        Watch Video
                    </Button>
                </motion.div>
            </motion.div>

            {/* Mockup Showcase - Scroll to Zoom Experience */}
            <div className="w-full max-w-6xl mx-auto px-6 relative z-20">
                <motion.div
                    style={{
                        scale: imageScale,
                        y: imageY
                    }}
                    className="relative w-full"
                >
                    <div className="relative p-1 rounded-[var(--radius-xl)] bg-gradient-to-b from-brand-accent/20 to-transparent border border-brand-accent/10 shadow-3xl">
                        <div className="relative aspect-video overflow-hidden rounded-[2.2rem] bg-white border border-[var(--border)]">
                            <Image
                                src="/hero-mockup.png"
                                alt="Hafizsons Dashboard Mockup"
                                fill
                                className="object-cover"
                                priority
                            />
                            {/* Overlay Brand Gradient */}
                            <div className="absolute inset-0 bg-gradient-to-t from-brand-accent/5 to-transparent pointer-events-none" />
                        </div>
                    </div>

                    {/* Decorative side glows for the zooming image */}
                    <div className="absolute -inset-10 bg-brand-accent/[0.03] blur-3xl -z-10 rounded-[3rem]" />
                </motion.div>
            </div>

            {/* Extra space for the zoom scroll effect */}
            <div className="h-[20vh]" />
        </section>
    );
};
