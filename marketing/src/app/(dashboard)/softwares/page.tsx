"use client";

import React, { useState } from "react";
import {
    LayoutDashboard,
    Monitor,
    ChefHat,
    Globe,
    Truck,
    Smartphone,
    ShoppingBag,
    CheckCircle2,
    ArrowRight,
    Zap,
    Plus,
    X,
    Loader2,
    CreditCard,
    DollarSign,
    Target
} from "lucide-react";
import { Button } from "@/components/Button";
import { useDashboard } from "@/context/DashboardContext";
import { db } from "@/lib/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { motion, AnimatePresence } from "framer-motion";

const SOFTWARES = [
    {
        id: "admin-hub",
        name: "Admin Dashboard",
        description: "The central nervous system. Manage orders, inventory, staff, and deep analytics in one high-performance hub.",
        icon: LayoutDashboard,
        prices: { USD: 49, PKR: 14000 },
        features: ["Financial Analytics", "Staff Payroll", "Inventory Tracking", "Multi-branch Support"]
    },
    {
        id: "pos-terminal",
        name: "POS Terminal",
        description: "High-speed order taking with offline support, thermal printer integration, and customer profile lookup.",
        icon: Monitor,
        prices: { USD: 29, PKR: 8000 },
        features: ["Thermal Printing", "Keyboard Shortcuts", "Offline Sync", "Kitchen Routing"]
    },
    {
        id: "kds-pro",
        name: "Kitchen Display (KDS)",
        description: "Eliminate paper fatigue. Real-time order routing, chef performance timers, and automated KOT management.",
        icon: ChefHat,
        prices: { USD: 19, PKR: 5500 },
        features: ["Chef Timers", "Order Prioritization", "Paperless KOT", "Section Splitting"]
    },
    {
        id: "customer-web",
        name: "Branded Ordering Site",
        description: "Transform your brand. A premium, mobile-optimized ordering experience hosted on your own dedicated domain.",
        icon: Globe,
        prices: { USD: 39, PKR: 11000 },
        features: ["Own Domain", "Premium UI", "SEO Optimized", "Real-time Tracking"]
    },
    {
        id: "dispatch-hub",
        name: "Dispatch & Rider App",
        description: "Logistics perfected. Manage rider assignments, track real-time locations, and optimize delivery routes.",
        icon: Truck,
        prices: { USD: 25, PKR: 7000 },
        features: ["Rider Live Tracking", "Route Optimization", "Delivery Proof", "Cash Collection"]
    },
    {
        id: "inventory-pro",
        name: "Inventory Pro",
        description: "Advanced recipe-based inventory. Automated stock alerts, supplier management, and wastage tracking.",
        icon: Target,
        prices: { USD: 15, PKR: 4200 },
        features: ["Recipe Management", "Stock Alerts", "Supplier Ledger", "Wastage Analytics"]
    }
];

type Currency = "USD" | "PKR";

export default function SoftwaresPage() {
    const { user, profile } = useDashboard();
    const [currency, setCurrency] = useState<Currency>("USD");
    const [selectedSoftwares, setSelectedSoftwares] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);

    const toggleSoftware = (id: string) => {
        setSelectedSoftwares(prev =>
            prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
        );
    };

    const calculateTotal = () => {
        return SOFTWARES
            .filter(s => selectedSoftwares.includes(s.id))
            .reduce((total, s) => total + s.prices[currency], 0);
    };

    const handleSendRequest = async () => {
        if (!user || selectedSoftwares.length === 0) return;
        setSubmitting(true);
        try {
            const requestedSoftwares = SOFTWARES.filter(s => selectedSoftwares.includes(s.id));

            await addDoc(collection(db, "software_requests"), {
                userId: user.uid,
                email: user.email,
                userName: profile?.name || user.displayName,
                softwares: requestedSoftwares.map(s => ({
                    id: s.id,
                    name: s.name,
                    price: s.prices[currency]
                })),
                currency,
                totalAmount: calculateTotal(),
                status: "pending",
                createdAt: serverTimestamp(),
            });

            setShowSuccess(true);
            setSelectedSoftwares([]);
            setTimeout(() => setShowSuccess(false), 5000);
        } catch (error) {
            console.error("Failed to send software request:", error);
            alert("Failed to send request. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="p-6 md:p-10 space-y-10 bg-gray-50/30 min-h-full">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
                <div className="space-y-2">
                    <h2 className="text-3xl md:text-4xl font-black tracking-tighter uppercase leading-[0.9] text-black">
                        Software <span className="text-brand-accent">Marketplace</span>
                    </h2>
                    <p className="text-[var(--color-brand-text-muted)] font-medium text-lg max-w-xl">
                        Power your ecosystem with our dedicated software modules. Select the tools you need to scale.
                    </p>
                </div>

                <div className="flex bg-white border border-[var(--border)] p-1.5 rounded-2xl shadow-sm self-start md:self-auto">
                    {(["USD", "PKR"] as Currency[]).map((c) => (
                        <button
                            key={c}
                            onClick={() => setCurrency(c)}
                            className={`px-8 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${currency === c
                                    ? 'bg-black text-white shadow-lg'
                                    : 'text-black/40 hover:text-black hover:bg-gray-50'
                                }`}
                        >
                            {c === "USD" ? <span className="flex items-center gap-2"><DollarSign size={12} /> USD</span> : "PKR"}
                        </button>
                    ))}
                </div>
            </div>

            {/* Grid of Softwares */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {SOFTWARES.map((software, idx) => {
                    const isSelected = selectedSoftwares.includes(software.id);
                    const Icon = software.icon;

                    return (
                        <motion.div
                            key={software.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.05 }}
                            onClick={() => toggleSoftware(software.id)}
                            className={`group relative p-8 rounded-[var(--radius-xl)] bg-white border transition-all duration-500 cursor-pointer overflow-hidden ${isSelected
                                    ? 'border-brand-accent ring-2 ring-brand-accent/5'
                                    : 'border-[var(--border)] hover:border-brand-accent/20'
                                }`}
                        >
                            {/* Selected Indicator */}
                            <div className={`absolute top-6 right-6 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${isSelected ? 'bg-brand-accent border-brand-accent text-white' : 'border-gray-200'
                                }`}>
                                {isSelected && <CheckCircle2 size={16} />}
                            </div>

                            {/* Icon & Title */}
                            <div className={`w-14 h-14 rounded-2xl mb-8 flex items-center justify-center transition-all duration-500 ${isSelected ? 'bg-brand-accent text-white scale-110' : 'bg-gray-50 text-black/40 group-hover:bg-brand-accent/5 group-hover:text-brand-accent'
                                }`}>
                                <Icon size={28} />
                            </div>

                            <h3 className="text-2xl font-black mb-3 text-black uppercase tracking-tighter group-hover:translate-x-1 transition-transform">
                                {software.name}
                            </h3>
                            <p className="text-sm text-[var(--color-brand-text-muted)] font-medium leading-relaxed mb-8 line-clamp-3">
                                {software.description}
                            </p>

                            {/* Features Preview */}
                            <ul className="space-y-2 mb-8">
                                {software.features.slice(0, 3).map(f => (
                                    <li key={f} className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-black/30">
                                        <div className="w-1.5 h-1.5 rounded-full bg-brand-accent" />
                                        {f}
                                    </li>
                                ))}
                            </ul>

                            {/* Pricing */}
                            <div className="flex items-baseline gap-1 mt-auto">
                                <span className="text-3xl font-black text-black">
                                    {currency === "USD" ? "$" : ""}{software.prices[currency].toLocaleString()}
                                </span>
                                <span className="text-[10px] font-black uppercase tracking-widest text-black/40 ml-1">
                                    {currency === "PKR" ? "PKR" : "/ One-time"}
                                </span>
                            </div>
                        </motion.div>
                    );
                })}
            </div>

            {/* Selection Summary Bar */}
            <AnimatePresence>
                {selectedSoftwares.length > 0 && (
                    <motion.div
                        initial={{ y: 100, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 100, opacity: 0 }}
                        className="fixed bottom-10 left-1/2 -translate-x-1/2 w-[90%] max-w-4xl z-50 px-8 py-6 bg-black text-white rounded-3xl shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6 border border-white/10"
                    >
                        <div className="flex items-center gap-6">
                            <div className="flex -space-x-3">
                                {SOFTWARES.filter(s => selectedSoftwares.includes(s.id)).map(s => (
                                    <div key={s.id} className="w-12 h-12 rounded-2xl bg-brand-accent border-4 border-black flex items-center justify-center">
                                        <s.icon size={18} />
                                    </div>
                                ))}
                            </div>
                            <div>
                                <h4 className="font-black text-lg uppercase tracking-tighter leading-none">
                                    {selectedSoftwares.length} Component{selectedSoftwares.length > 1 ? 's' : ''} Selected
                                </h4>
                                <p className="text-[10px] font-black uppercase tracking-[0.2em] opacity-40 mt-1.5">
                                    Ready for deployment
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-8">
                            <div className="text-right">
                                <p className="text-[10px] font-black uppercase tracking-widest opacity-40">Total Amount</p>
                                <p className="text-2xl font-black">
                                    {currency === "USD" ? "$" : ""}{calculateTotal().toLocaleString()} <span className="text-xs">{currency}</span>
                                </p>
                            </div>
                            <Button
                                disabled={submitting}
                                onClick={handleSendRequest}
                                className="h-14 px-10 bg-brand-accent text-white font-black uppercase tracking-widest text-[11px] rounded-2xl flex items-center gap-3 hover:scale-105 transition-transform shadow-xl shadow-brand-accent/30 border-0"
                            >
                                {submitting ? (
                                    <>
                                        <Loader2 className="animate-spin" size={18} />
                                        Processing...
                                    </>
                                ) : (
                                    <>
                                        Send Buy Request <Target size={18} />
                                    </>
                                )}
                            </Button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Success Toast */}
            <AnimatePresence>
                {showSuccess && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 20 }}
                        className="fixed top-24 right-10 z-[60] p-6 bg-white border border-brand-accent/20 rounded-2xl shadow-2xl max-w-sm flex items-start gap-4"
                    >
                        <div className="w-10 h-10 rounded-xl bg-green-500/10 text-green-500 flex items-center justify-center shrink-0">
                            <CheckCircle2 size={20} />
                        </div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-tight text-black">Request Dispatched</h4>
                            <p className="text-xs font-medium text-black/40 mt-1 leading-relaxed">
                                Our engineers have received your software requirements. We will contact you shortly to finalize the setup.
                            </p>
                            <button
                                onClick={() => setShowSuccess(false)}
                                className="absolute top-4 right-4 text-black/20 hover:text-black transition-colors"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
