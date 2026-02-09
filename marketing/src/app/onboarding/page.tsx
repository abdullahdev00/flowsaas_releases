"use client";

import React, { useState, useEffect } from "react";
import { useDashboard } from "@/context/DashboardContext";
import { useRouter } from "next/navigation";
import { db } from "@/lib/firebase";
import { doc, updateDoc, Timestamp } from "firebase/firestore";
import { Button } from "@/components/Button";
import {
    Phone,
    MessageSquare,
    Globe,
    MapPin,
    Building2,
    Map,
    CheckCircle2,
    ArrowRight,
    Loader2
} from "lucide-react";

export default function OnboardingPage() {
    const { profile, user, loading, refreshData } = useDashboard();
    const router = useRouter();
    const [submitting, setSubmitting] = useState(false);

    const [formData, setFormData] = useState({
        phone: "",
        whatsapp: "",
        country: "Pakistan",
        address: "",
        businessName: "",
        businessPhone: "",
        locationUrl: ""
    });

    useEffect(() => {
        if (!loading && !user) {
            router.push("/login");
        }
        if (!loading && profile?.onboardingComplete) {
            router.push("/dashboard");
        }
    }, [loading, user, profile, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;

        setSubmitting(true);
        try {
            const userRef = doc(db, "users", user.uid);
            await updateDoc(userRef, {
                ...formData,
                onboardingComplete: true,
                updatedAt: Timestamp.now()
            });
            await refreshData();
            router.push("/dashboard");
        } catch (error) {
            console.error("Onboarding failed:", error);
            alert("Failed to save profile. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-white">
                <Loader2 className="w-8 h-8 text-brand-accent animate-spin" />
            </div>
        );
    }

    return (
        <main className="min-h-screen bg-[var(--background)] flex items-center justify-center px-6 py-20 relative overflow-hidden">
            {/* Background Glows */}
            <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
                <div className="absolute top-1/2 left-0 w-[600px] h-[600px] bg-brand-accent/5 blur-[120px] rounded-full -translate-x-1/2" />
                <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-brand-purple/5 blur-[100px] rounded-full translate-x-1/2" />
            </div>

            <div className="max-w-2xl w-full p-12 bg-white rounded-[var(--radius-xl)] border border-brand-accent/10 shadow-3xl relative z-10">
                <div className="text-center mb-12">
                    <div className="w-16 h-16 bg-brand-accent/10 rounded-2xl flex items-center justify-center mx-auto mb-6 text-brand-accent">
                        <Building2 size={32} />
                    </div>
                    <h1 className="text-4xl font-black uppercase tracking-tighter text-black italic italic leading-none mb-3">
                        Business <span className="text-brand-accent">Identity</span>
                    </h1>
                    <p className="text-[var(--color-brand-text-muted)] font-black uppercase tracking-[0.2em] text-[10px] opacity-60">Complete your profile to unlock the ecosystem.</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-8">
                    {/* Contact Protocol */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 mb-2">
                            <Phone size={14} className="text-brand-accent" />
                            <h2 className="text-[11px] font-black uppercase tracking-widest text-black/40">Contact Protocol</h2>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black uppercase tracking-widest ml-2 text-black/50 text-black/40">Mobile Number</label>
                                <input
                                    required
                                    type="tel"
                                    placeholder="+92 XXX XXXXXXX"
                                    value={formData.phone}
                                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                    className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 outline-none transition-all"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black uppercase tracking-widest ml-2 text-black/50 text-black/40">WhatsApp Number</label>
                                <input
                                    required
                                    type="tel"
                                    placeholder="+92 XXX XXXXXXX"
                                    value={formData.whatsapp}
                                    onChange={e => setFormData({ ...formData, whatsapp: e.target.value })}
                                    className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 outline-none transition-all"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Business Registry */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 mb-2">
                            <Building2 size={14} className="text-brand-accent" />
                            <h2 className="text-[11px] font-black uppercase tracking-widest text-black/40">Business Registry</h2>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1.5 md:col-span-2">
                                <label className="text-[9px] font-black uppercase tracking-widest ml-2 text-black/50 text-black/40">Legal Business Name</label>
                                <input
                                    required
                                    type="text"
                                    placeholder="e.g. FINE DINE RESTAURANT"
                                    value={formData.businessName}
                                    onChange={e => setFormData({ ...formData, businessName: e.target.value })}
                                    className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 outline-none transition-all"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black uppercase tracking-widest ml-2 text-black/50 text-black/40">Business Phone</label>
                                <input
                                    required
                                    type="tel"
                                    placeholder="LANDLINE OR SECONDARY"
                                    value={formData.businessPhone}
                                    onChange={e => setFormData({ ...formData, businessPhone: e.target.value })}
                                    className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 outline-none transition-all"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black uppercase tracking-widest ml-2 text-black/50 text-black/40">Country</label>
                                <input
                                    required
                                    type="text"
                                    value={formData.country}
                                    onChange={e => setFormData({ ...formData, country: e.target.value })}
                                    className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 outline-none transition-all"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Geographic Point */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 mb-2">
                            <MapPin size={14} className="text-brand-accent" />
                            <h2 className="text-[11px] font-black uppercase tracking-widest text-black/40">Geographic Point</h2>
                        </div>
                        <div className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black uppercase tracking-widest ml-2 text-black/50 text-black/40">Detailed Physical Address</label>
                                <textarea
                                    required
                                    rows={3}
                                    placeholder="STREET, SECTOR, BUILDING NO."
                                    value={formData.address}
                                    onChange={e => setFormData({ ...formData, address: e.target.value })}
                                    className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 outline-none transition-all resize-none"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black uppercase tracking-widest ml-2 text-black/50 text-black/40 text-black/40">Map Location URL (Optional)</label>
                                <div className="relative">
                                    <Map className="absolute left-6 top-1/2 -translate-y-1/2 text-black/20" size={16} />
                                    <input
                                        type="url"
                                        placeholder="GOOGLE MAPS LINK"
                                        value={formData.locationUrl}
                                        onChange={e => setFormData({ ...formData, locationUrl: e.target.value })}
                                        className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl pl-14 pr-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 outline-none transition-all"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <Button
                        type="submit"
                        size="lg"
                        className="w-full h-18 bg-brand-accent text-white font-black uppercase tracking-[0.3em] text-xs rounded-2xl hover:scale-[1.01] transition-all shadow-xl shadow-brand-accent/30 border-0"
                        disabled={submitting}
                    >
                        {submitting ? (
                            <span className="flex items-center gap-3">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Archiving Identity...
                            </span>
                        ) : (
                            <span className="flex items-center gap-3">
                                Finalize Onboarding <ArrowRight size={16} />
                            </span>
                        )}
                    </Button>
                </form>
            </div>
        </main>
    );
}
