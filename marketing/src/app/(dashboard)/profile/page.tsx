"use client";

import React, { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { updateProfile } from "firebase/auth";
import { doc, updateDoc, Timestamp } from "firebase/firestore";
import {
    User,
    Shield,
    Key,
    Mail,
    Camera,
    Phone,
    MessageSquare,
    Building2,
    MapPin,
    Globe,
    Map
} from "lucide-react";
import { Button } from "@/components/Button";
import Link from "next/link";
import { useDashboard } from "@/context/DashboardContext";

export default function ProfilePage() {
    const { user, profile, loading, refreshData } = useDashboard();
    const [displayName, setDisplayName] = useState("");
    const [saving, setSaving] = useState(false);

    // Business & Contact States
    const [formData, setFormData] = useState({
        phone: "",
        whatsapp: "",
        country: "",
        address: "",
        businessName: "",
        businessPhone: "",
        locationUrl: ""
    });

    useEffect(() => {
        if (user) setDisplayName(user.displayName || "");
        if (profile) {
            setFormData({
                phone: profile.phone || "",
                whatsapp: profile.whatsapp || "",
                country: profile.country || "Pakistan",
                address: profile.address || "",
                businessName: profile.businessName || "",
                businessPhone: profile.businessPhone || "",
                locationUrl: profile.locationUrl || ""
            });
        }
    }, [user, profile]);

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!auth.currentUser) return;
        setSaving(true);
        try {
            // Update Auth Profile
            await updateProfile(auth.currentUser, {
                displayName: displayName
            });

            // Update Firestore Profile
            const userRef = doc(db, "users", auth.currentUser.uid);
            await updateDoc(userRef, {
                name: displayName,
                ...formData,
                updatedAt: Timestamp.now()
            });

            await refreshData();
            alert("Identity registry synchronized successfully.");
        } catch (error: any) {
            console.error("Update failed:", error);
            alert("Sync failure: " + error.message);
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex-1 p-6 md:p-10 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-brand-accent border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="p-6 md:p-10 lg:p-12 max-w-4xl mx-auto space-y-12 bg-gray-50/30 min-h-full">
            {/* Elegant Header */}
            <div>
                <h2 className="text-3xl font-black tracking-tighter uppercase text-black italic italic">
                    Identity <span className="text-brand-accent">Registry</span>
                </h2>
                <p className="mt-4 text-[10px] font-black uppercase tracking-widest text-black/40">Manage your business credentials and communication links.</p>
            </div>

            <form onSubmit={handleUpdateProfile} className="space-y-10">
                {/* Visual Identity Section */}
                <div className="flex flex-col md:flex-row items-center gap-10 p-10 bg-white rounded-[var(--radius-xl)] border border-black/5 shadow-sm">
                    <div className="relative group shrink-0">
                        <div className="w-36 h-36 rounded-3xl bg-brand-accent flex items-center justify-center font-black text-5xl text-white overflow-hidden border-4 border-white shadow-xl relative z-10 transition-transform group-hover:scale-105">
                            {user?.photoURL ? (
                                <img src={user.photoURL} alt="p" className="w-full h-full object-cover" />
                            ) : (
                                user?.email?.charAt(0).toUpperCase()
                            )}
                            <button type="button" className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1">
                                <Camera size={20} className="text-white" />
                                <span className="text-[8px] font-black uppercase text-white">Edit</span>
                            </button>
                        </div>
                    </div>
                    <div className="text-center md:text-left space-y-3">
                        <div className="space-y-1">
                            <h3 className="font-black text-2xl uppercase tracking-tighter text-black leading-none">
                                {user?.displayName || 'Operator'}
                            </h3>
                            <p className="text-[10px] font-black text-brand-accent uppercase tracking-[0.2em] opacity-60">
                                {user?.email}
                            </p>
                        </div>
                        <div className="pt-2 flex items-center justify-center md:justify-start gap-4">
                            <span className="bg-black text-white text-[9px] font-black uppercase tracking-[0.2em] px-4 py-2 rounded-xl">Verified Operator</span>
                            <span className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-green-600">
                                <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" /> Live System
                            </span>
                        </div>
                    </div>
                </div>

                {/* Form Sections */}
                <div className="space-y-8">
                    {/* Individual Protocol */}
                    <div className="p-10 bg-white rounded-[var(--radius-xl)] border border-black/5 shadow-sm space-y-8">
                        <div className="flex items-center gap-4 border-b border-black/5 pb-6">
                            <div className="w-10 h-10 bg-brand-accent/5 rounded-xl flex items-center justify-center text-brand-accent">
                                <User size={18} />
                            </div>
                            <h3 className="font-black text-[11px] uppercase tracking-widest text-black">Individual Protocol</h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-2 md:col-span-2">
                                <label className="text-[9px] font-black text-black/40 uppercase tracking-widest ml-1">Legal Identity (Full Name)</label>
                                <input
                                    type="text"
                                    value={displayName}
                                    onChange={(e) => setDisplayName(e.target.value)}
                                    className="w-full bg-gray-50/50 border border-black/5 rounded-2xl px-6 py-4 font-black uppercase tracking-widest outline-none focus:border-brand-accent/30 focus:bg-white transition-all text-[11px] text-black"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-black/40 uppercase tracking-widest ml-1">Mobile Connection</label>
                                <div className="relative group">
                                    <Phone className="absolute left-6 top-1/2 -translate-y-1/2 text-black/10 group-focus-within:text-brand-accent transition-colors" size={14} />
                                    <input
                                        type="tel"
                                        value={formData.phone}
                                        onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                        className="w-full bg-gray-50/50 border border-black/5 rounded-2xl pl-14 pr-6 py-4 font-black uppercase tracking-widest outline-none focus:border-brand-accent/30 focus:bg-white transition-all text-[11px] text-black"
                                        placeholder="+92 XXX XXXXXXX"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-black/40 uppercase tracking-widest ml-1">WhatsApp Protocol</label>
                                <div className="relative group">
                                    <MessageSquare className="absolute left-6 top-1/2 -translate-y-1/2 text-black/10 group-focus-within:text-brand-accent transition-colors" size={14} />
                                    <input
                                        type="tel"
                                        value={formData.whatsapp}
                                        onChange={e => setFormData({ ...formData, whatsapp: e.target.value })}
                                        className="w-full bg-gray-50/50 border border-black/5 rounded-2xl pl-14 pr-6 py-4 font-black uppercase tracking-widest outline-none focus:border-brand-accent/30 focus:bg-white transition-all text-[11px] text-black"
                                        placeholder="+92 XXX XXXXXXX"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Business Registry */}
                    <div className="p-10 bg-white rounded-[var(--radius-xl)] border border-black/5 shadow-sm space-y-8">
                        <div className="flex items-center gap-4 border-b border-black/5 pb-6">
                            <div className="w-10 h-10 bg-brand-accent/5 rounded-xl flex items-center justify-center text-brand-accent">
                                <Building2 size={18} />
                            </div>
                            <h3 className="font-black text-[11px] uppercase tracking-widest text-black">Business Identity</h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-2 md:col-span-2">
                                <label className="text-[9px] font-black text-black/40 uppercase tracking-widest ml-1">Corporate Entity Name</label>
                                <input
                                    type="text"
                                    value={formData.businessName}
                                    onChange={e => setFormData({ ...formData, businessName: e.target.value })}
                                    className="w-full bg-gray-50/50 border border-black/5 rounded-2xl px-6 py-4 font-black uppercase tracking-widest outline-none focus:border-brand-accent/30 focus:bg-white transition-all text-[11px] text-black"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-black/40 uppercase tracking-widest ml-1">Business Line</label>
                                <input
                                    type="tel"
                                    value={formData.businessPhone}
                                    onChange={e => setFormData({ ...formData, businessPhone: e.target.value })}
                                    className="w-full bg-gray-50/50 border border-black/5 rounded-2xl px-6 py-4 font-black uppercase tracking-widest outline-none focus:border-brand-accent/30 focus:bg-white transition-all text-[11px] text-black"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-black/40 uppercase tracking-widest ml-1">Region/Country</label>
                                <input
                                    type="text"
                                    value={formData.country}
                                    onChange={e => setFormData({ ...formData, country: e.target.value })}
                                    className="w-full bg-gray-50/50 border border-black/5 rounded-2xl px-6 py-4 font-black uppercase tracking-widest outline-none focus:border-brand-accent/30 focus:bg-white transition-all text-[11px] text-black"
                                />
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <label className="text-[9px] font-black text-black/40 uppercase tracking-widest ml-1">Physical Location</label>
                                <div className="relative group">
                                    <MapPin className="absolute left-6 top-5 text-black/10 group-focus-within:text-brand-accent transition-colors" size={14} />
                                    <textarea
                                        rows={3}
                                        value={formData.address}
                                        onChange={e => setFormData({ ...formData, address: e.target.value })}
                                        className="w-full bg-gray-50/50 border border-black/5 rounded-2xl pl-14 pr-6 py-4 font-black uppercase tracking-widest outline-none focus:border-brand-accent/30 focus:bg-white transition-all text-[11px] text-black resize-none"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <label className="text-[9px] font-black text-black/40 uppercase tracking-widest ml-1">Map Navigation Link</label>
                                <div className="relative group">
                                    <Map className="absolute left-6 top-1/2 -translate-y-1/2 text-black/10 group-focus-within:text-brand-accent transition-colors" size={14} />
                                    <input
                                        type="url"
                                        value={formData.locationUrl}
                                        onChange={e => setFormData({ ...formData, locationUrl: e.target.value })}
                                        className="w-full bg-gray-50/50 border border-black/5 rounded-2xl pl-14 pr-6 py-4 font-black uppercase tracking-widest outline-none focus:border-brand-accent/30 focus:bg-white transition-all text-[11px] text-black"
                                        placeholder="https://maps.google.com/..."
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end pt-4 pb-12">
                        <Button
                            type="submit"
                            size="lg"
                            className="h-16 px-16 bg-brand-accent text-white font-black uppercase tracking-widest text-[11px] rounded-2xl hover:bg-brand-accent/90 hover:scale-[1.02] transition-all shadow-xl shadow-brand-accent/20 border-0"
                            disabled={saving}
                        >
                            {saving ? (
                                <div className="flex items-center gap-3">
                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                    <span>Syncing...</span>
                                </div>
                            ) : "Update Identity Portal"}
                        </Button>
                    </div>
                </div>
            </form>
        </div>
    );
}