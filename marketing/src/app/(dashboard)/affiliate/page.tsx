"use client";

import React, { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import {
    Users,
    Link as LinkIcon,
    TrendingUp,
    DollarSign,
    Gift,
    Copy,
    Check
} from "lucide-react";
import { Button } from "@/components/Button";

export default function AffiliatePage() {
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (u) => {
            if (u) {
                setUser(u);
            }
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    const copyToClipboard = () => {
        const link = `https://hafizsons.techdine.io/register?ref=${user?.uid}`;
        navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    if (loading) {
        return (
            <div className="flex-1 p-6 md:p-10 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-[var(--foreground)] border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="p-6 md:p-10 space-y-6 bg-gray-50/30 min-h-full">
            <div>
                <h2 className="text-2xl md:text-3xl font-black tracking-tighter uppercase leading-[0.9] text-black">
                    Affiliate <span className="text-brand-accent">Protocol</span>
                </h2>
                <p className="text-[var(--color-brand-text-muted)] font-medium mt-4 text-lg">Scale the ecosystem and earn rewards through our decentralized growth network.</p>
            </div>

            {/* Referral Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    { label: "Total Referrals", value: "0", icon: Users, color: "text-blue-500", bg: "bg-blue-50" },
                    { label: "Active Partners", value: "0", icon: TrendingUp, color: "text-green-500", bg: "bg-green-50" },
                    { label: "Revenue Share", value: "PKR 0", icon: DollarSign, color: "text-indigo-500", bg: "bg-indigo-50" },
                    { label: "Available Bonus", value: "PKR 0", icon: Gift, color: "text-rose-500", bg: "bg-rose-50" },
                ].map((stat, i) => (
                    <div key={i} className="p-6 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] shadow-sm hover:shadow-md transition-shadow group">
                        <div className={`w-12 h-12 ${stat.bg} ${stat.color} rounded-lg flex items-center justify-center mb-6 border border-current opacity-20 group-hover:opacity-100 transition-opacity`}>
                            <stat.icon size={20} />
                        </div>
                        <div className="space-y-1">
                            <p className="text-[9px] font-black uppercase tracking-widest text-black/40">{stat.label}</p>
                            <h4 className="text-2xl font-black uppercase text-black">{stat.value}</h4>
                        </div>
                    </div>
                ))}
            </div>

            {/* Link Generation */}
            <div className="p-10 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] shadow-sm space-y-8">
                <div className="flex items-center gap-4 border-b border-[var(--border)] pb-8">
                    <div className="p-3 bg-brand-accent/10 text-brand-accent rounded-2xl border border-brand-accent/20">
                        <LinkIcon size={20} />
                    </div>
                    <h3 className="font-black text-[10px] uppercase tracking-[0.3em] text-[var(--color-brand-text-muted)]">Your Referral Link</h3>
                </div>

                <div className="space-y-6">
                    <p className="text-sm font-medium text-[var(--color-brand-text-muted)] max-w-2xl leading-relaxed">
                        Share your unique referral link to onboard new partners. You will earn a recurring commission on every subscription payment made by partners within your network.
                    </p>

                    <div className="relative group">
                        <div className="w-full bg-gray-50 border border-[var(--border)] rounded-2xl px-8 py-5 font-mono text-[10px] text-black pr-32 overflow-hidden truncate">
                            https://hafizsons.techdine.io/register?ref={user?.uid}
                        </div>
                        <button
                            onClick={copyToClipboard}
                            className="absolute right-2 top-2 bottom-2 px-6 bg-black text-white rounded-xl font-black uppercase tracking-widest text-[9px] hover:bg-brand-accent transition-colors flex items-center gap-2"
                        >
                            {copied ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy Link</>}
                        </button>
                    </div>
                </div>
            </div>

            {/* Information Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="p-10 bg-black text-white rounded-[var(--radius-xl)] space-y-6 relative overflow-hidden group">
                    <div className="relative z-10 space-y-4">
                        <h4 className="text-2xl font-black uppercase tracking-tighter italic">Commission Structure</h4>
                        <ul className="space-y-4">
                            <li className="flex items-center gap-3 text-xs font-black uppercase tracking-widest opacity-80 border-b border-white/10 pb-4">
                                <span className="w-2 h-2 bg-brand-accent rounded-full" />
                                10% Recurring Commission on Subscriptions
                            </li>
                            <li className="flex items-center gap-3 text-xs font-black uppercase tracking-widest opacity-80 border-b border-white/10 pb-4">
                                <span className="w-2 h-2 bg-brand-accent rounded-full" />
                                PKR 5,000 Signup Bonus for First 3 Referrals
                            </li>
                            <li className="flex items-center gap-3 text-xs font-black uppercase tracking-widest opacity-80 pb-4">
                                <span className="w-2 h-2 bg-brand-accent rounded-full" />
                                Exclusive Rewards for Ecosystem Expansion
                            </li>
                        </ul>
                    </div>
                    <div className="absolute -bottom-10 -right-10 opacity-10 group-hover:scale-110 transition-transform">
                        <DollarSign size={200} />
                    </div>
                </div>

                <div className="p-10 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] shadow-sm space-y-6 flex flex-col justify-between">
                    <div className="space-y-4">
                        <h4 className="text-2xl font-black uppercase tracking-tighter text-black">Marketing Assets</h4>
                        <p className="text-sm text-[var(--color-brand-text-muted)] font-medium leading-relaxed">
                            Access professional promotional materials, logos, and ecosystem screenshots to help you onboard new partners effectively.
                        </p>
                    </div>
                    <Button variant="outline" className="h-14 font-black uppercase tracking-widest text-[10px] border-[var(--border)] hover:bg-gray-50 rounded-xl">Download Kit</Button>
                </div>
            </div>
        </div>
    );
}
