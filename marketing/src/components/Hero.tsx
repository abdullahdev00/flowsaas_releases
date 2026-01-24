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
        <section className="relative pt-40 pb-48 overflow-hidden min-h-[140vh] flex flex-col items-center">
            {/* Background Glow */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[1000px] h-[600px] bg-brand-accent/5 blur-[120px] rounded-full -z-10" />

            <motion.div
                style={{ y: contentY, opacity: contentOpacity }}
                className="max-w-7xl mx-auto px-6 text-center relative z-10 mb-20"
            >
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6 }}
                >
                    <div className="inline-flex items-center gap-2 bg-brand-surface border border-brand-border px-4 py-2 rounded-full mb-8">
                        <span className="w-2 h-2 bg-brand-accent rounded-full animate-pulse" />
                        <span className="text-brand-accent text-sm font-semibold tracking-wide uppercase">
                            Next-Gen Restaurant OS
                        </span>
                    </div>
                </motion.div>

                <motion.h1
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.2 }}
                    className="text-5xl md:text-7xl lg:text-8xl font-black tracking-tight mb-8 leading-[1.1] text-white"
                >
                    Your Brand. <span className="accent-gradient">Your Server.</span><br />
                    Your Control.
                </motion.h1>

                <motion.p
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.4 }}
                    className="text-xl md:text-2xl text-brand-text-muted max-w-3xl mx-auto mb-12"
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
                    <Button size="lg" className="group">
                        Get a Demo
                        <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                    </Button>
                    <Button variant="secondary" size="lg" className="group">
                        <Play className="mr-2 w-5 h-5 fill-white" />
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
                    <div className="relative p-1 rounded-[2.5rem] bg-gradient-to-b from-brand-accent/20 to-transparent border border-white/10 shadow-[0_50px_100px_-20px_rgba(217,249,157,0.15)]">
                        <div className="relative aspect-video overflow-hidden rounded-[2.2rem] bg-brand-dark/80 backdrop-blur-sm">
                            <Image
                                src="/hero-mockup.png"
                                alt="Hafizsons Dashboard Mockup"
                                fill
                                className="object-cover"
                                priority
                            />
                        </div>
                    </div>

                    {/* Decorative side glows for the zooming image */}
                    <div className="absolute -inset-4 bg-brand-accent/5 blur-3xl -z-10 rounded-[3rem] opacity-50" />
                </motion.div>
            </div>

            {/* Extra space for the zoom scroll effect */}
            <div className="h-[20vh]" />
        </section>
    );
};
