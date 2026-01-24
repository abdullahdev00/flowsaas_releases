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
            <div className="py-48 flex justify-center items-center">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="p-16 max-w-2xl bg-brand-surface rounded-[4rem] border border-brand-accent/30 text-center shadow-3xl"
                >
                    <CheckCircle2 className="w-24 h-24 text-brand-accent mx-auto mb-8" />
                    <h3 className="text-4xl font-black mb-6">Request Received!</h3>
                    <p className="text-brand-text-muted text-xl leading-relaxed">
                        Our team will contact you shortly to schedule your personalized live demo.
                    </p>
                    <Button
                        variant="outline"
                        size="lg"
                        className="mt-10"
                        onClick={() => setSuccess(false)}
                    >
                        Send another request
                    </Button>
                </motion.div>
            </div>
        );
    }

    return (
        <section id="demo" className="py-48 relative overflow-hidden bg-brand-dark/30">
            <div className="max-w-4xl mx-auto px-6 relative z-10">
                <div className="bg-brand-surface/60 backdrop-blur-2xl p-10 md:p-20 rounded-[4rem] border border-white/10 shadow-3xl">
                    <div className="text-center mb-16 px-4">
                        <h2 className="text-5xl font-black mb-6 tracking-tight">Book a Live Demo</h2>
                        <p className="text-brand-text-muted text-lg font-medium opacity-80">
                            Experience the power of the Hafizsons ecosystem in action.
                        </p>
                    </div>

                    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-3">
                            <label className="text-sm font-semibold text-brand-text-muted/80 ml-2 uppercase tracking-widest">Your Name</label>
                            <input
                                required
                                type="text"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="John Doe"
                                className="w-full bg-brand-dark/80 border border-white/5 rounded-2xl px-8 py-5 text-white focus:border-brand-accent outline-none transition-all placeholder:opacity-30"
                            />
                        </div>
                        <div className="space-y-3">
                            <label className="text-sm font-semibold text-brand-text-muted/80 ml-2 uppercase tracking-widest">Restaurant Name</label>
                            <input
                                required
                                type="text"
                                value={formData.restaurant}
                                onChange={(e) => setFormData({ ...formData, restaurant: e.target.value })}
                                placeholder="The Grand Palace"
                                className="w-full bg-brand-dark/80 border border-white/5 rounded-2xl px-8 py-5 text-white focus:border-brand-accent outline-none transition-all placeholder:opacity-30"
                            />
                        </div>
                        <div className="space-y-3">
                            <label className="text-sm font-semibold text-brand-text-muted/80 ml-2 uppercase tracking-widest">Email Address</label>
                            <input
                                required
                                type="email"
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                placeholder="john@example.com"
                                className="w-full bg-brand-dark/80 border border-white/5 rounded-2xl px-8 py-5 text-white focus:border-brand-accent outline-none transition-all placeholder:opacity-30"
                            />
                        </div>
                        <div className="space-y-3">
                            <label className="text-sm font-semibold text-brand-text-muted/80 ml-2 uppercase tracking-widest">Phone Number</label>
                            <input
                                required
                                type="tel"
                                value={formData.phone}
                                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                placeholder="+92 300 0000000"
                                className="w-full bg-brand-dark/80 border border-white/5 rounded-2xl px-8 py-5 text-white focus:border-brand-accent outline-none transition-all placeholder:opacity-30"
                            />
                        </div>
                        <div className="md:col-span-2 mt-8">
                            <Button
                                type="submit"
                                size="lg"
                                className="w-full h-18 text-xl font-bold group"
                                disabled={loading}
                            >
                                {loading ? "Sending..." : "Propel Your Business Today"}
                                <ChevronRight className="ml-2 w-6 h-6 group-hover:translate-x-1 transition-transform" />
                            </Button>
                        </div>
                    </form>
                </div>
            </div>
        </section>
    );
};
