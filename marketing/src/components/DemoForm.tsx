"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Button } from "./Button";
import { db } from "@/lib/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { CheckCircle2, ChevronRight } from "lucide-react";

export const DemoForm = () => {
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [formData, setFormData] = useState({
        name: "",
        email: "",
        restaurant: "",
        phone: "",
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await addDoc(collection(db, "leads"), {
                ...formData,
                timestamp: serverTimestamp(),
            });
            setSuccess(true);
            setFormData({ name: "", email: "", restaurant: "", phone: "" });
        } catch (error) {
            console.error("Error adding document: ", error);
            alert("Something went wrong. Please try again.");
        }
        setLoading(false);
    };

    if (success) {
        return (
            <div className="flex justify-center items-center py-[var(--spacing-section)]">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="p-16 max-w-2xl bg-white rounded-[var(--radius-2xl)] border border-brand-accent/20 text-center shadow-3xl relative overflow-hidden"
                >
                    <div className="absolute top-0 left-0 w-full h-2 bg-brand-accent" />
                    <CheckCircle2 className="w-24 h-24 text-brand-accent mx-auto mb-8 animate-bounce" />
                    <h3 className="text-4xl font-black mb-6 uppercase tracking-tighter text-black">Request Received!</h3>
                    <p className="text-[var(--color-brand-text-muted)] text-xl leading-relaxed font-medium">
                        Our team will contact you shortly to schedule your personalized live demo.
                    </p>
                    <Button
                        variant="ghost"
                        size="lg"
                        className="mt-10 font-black uppercase tracking-widest text-[10px] text-brand-accent hover:bg-brand-accent/5 rounded-xl px-10"
                        onClick={() => setSuccess(false)}
                    >
                        Send another request
                    </Button>
                </motion.div>
            </div>
        );
    }

    return (
        <section id="demo" className="relative overflow-hidden bg-[var(--background)] py-[var(--spacing-section)]">
            {/* Background ambient glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-brand-accent/5 blur-[120px] rounded-full pointer-events-none" />

            <div className="max-w-4xl mx-auto px-6 relative z-10">
                <div className="bg-white p-10 md:p-20 rounded-[var(--radius-2xl)] border border-brand-accent/10 shadow-3xl hover:border-brand-accent/20 transition-all">
                    <div className="text-center mb-16 px-4">
                        <h2 className="text-5xl md:text-7xl font-black mb-6 tracking-tighter uppercase leading-[0.9] text-black italic">
                            Book a <span className="text-brand-accent">Live Demo</span>
                        </h2>
                        <p className="text-[var(--color-brand-text-muted)] text-xl font-medium">
                            Experience the power of the Hafizsons ecosystem in action.
                        </p>
                    </div>

                    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-3">
                            <label className="text-[10px] font-black text-black/40 ml-2 uppercase tracking-[0.2em]">Your Name</label>
                            <input
                                required
                                type="text"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="John Doe"
                                className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-8 py-5 text-black focus:border-brand-accent/30 focus:bg-white outline-none transition-all placeholder:opacity-20 font-black uppercase tracking-widest text-[10px]"
                            />
                        </div>
                        <div className="space-y-3">
                            <label className="text-[10px] font-black text-black/40 ml-2 uppercase tracking-[0.2em]">Restaurant Name</label>
                            <input
                                required
                                type="text"
                                value={formData.restaurant}
                                onChange={(e) => setFormData({ ...formData, restaurant: e.target.value })}
                                placeholder="The Grand Palace"
                                className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-8 py-5 text-black focus:border-brand-accent/30 focus:bg-white outline-none transition-all placeholder:opacity-20 font-black uppercase tracking-widest text-[10px]"
                            />
                        </div>
                        <div className="space-y-3">
                            <label className="text-[10px] font-black text-black/40 ml-2 uppercase tracking-[0.2em]">Email Address</label>
                            <input
                                required
                                type="email"
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                placeholder="john@example.com"
                                className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-8 py-5 text-black focus:border-brand-accent/30 focus:bg-white outline-none transition-all placeholder:opacity-20 font-black uppercase tracking-widest text-[10px]"
                            />
                        </div>
                        <div className="space-y-3">
                            <label className="text-[10px] font-black text-black/40 ml-2 uppercase tracking-[0.2em]">Phone Number</label>
                            <input
                                required
                                type="tel"
                                value={formData.phone}
                                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                placeholder="+92 300 0000000"
                                className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-8 py-5 text-black focus:border-brand-accent/30 focus:bg-white outline-none transition-all placeholder:opacity-20 font-black uppercase tracking-widest text-[10px]"
                            />
                        </div>
                        <div className="md:col-span-2 mt-8">
                            <Button
                                type="submit"
                                size="lg"
                                className="w-full h-20 text-xs font-black uppercase tracking-[0.3em] bg-brand-accent text-white group rounded-2xl shadow-xl shadow-brand-accent/30 border-0 hover:scale-[1.01] transition-all"
                                disabled={loading}
                            >
                                {loading ? "Synchronizing..." : "Propel Your Business Today"}
                                <ChevronRight className="ml-2 w-6 h-6 group-hover:translate-x-1 transition-transform" />
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </section>
    );
};
