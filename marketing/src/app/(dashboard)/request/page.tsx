"use client";

import React, { useState, useEffect } from "react";
import { db } from "@/lib/firebase";
import { collection, query, where, getDocs, orderBy } from "firebase/firestore";
import {
    Package,
    Clock,
    CheckCircle2,
    AlertCircle,
    HelpCircle,
    Server,
    Database,
    Cloud,
    ExternalLink,
    Plus,
    X,
    Layout,
    Globe,
    Zap,
    ShieldCheck,
    ArrowRight,
    Loader2
} from "lucide-react";
import { Button } from "@/components/Button";
import { useDashboard } from "@/context/DashboardContext";
import { addDoc, serverTimestamp } from "firebase/firestore";

export default function RequestsPage() {
    const { user, loading: dashboardLoading } = useDashboard();
    const [requests, setRequests] = useState<any[]>([]);
    const [availablePlans, setAvailablePlans] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isRequesting, setIsRequesting] = useState(false);
    const [step, setStep] = useState(1);
    const [submitting, setSubmitting] = useState(false);

    // Form State
    const [formData, setFormData] = useState({
        restaurantName: "",
        subdomain: "",
        planId: "",
        plan: "",
        notes: ""
    });

    useEffect(() => {
        if (user) {
            Promise.all([
                loadRequests(user.email),
                loadPlans()
            ]).finally(() => setLoading(false));
        } else if (!dashboardLoading) {
            setLoading(false);
        }
    }, [user, dashboardLoading]);

    const loadPlans = async () => {
        try {
            const q = query(collection(db, "plans"), where("isActive", "==", true));
            const querySnapshot = await getDocs(q);
            const plansData = querySnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as any[];
            setAvailablePlans(plansData);

            // Set default plan if available
            if (plansData.length > 0) {
                setFormData(prev => ({
                    ...prev,
                    planId: plansData[0].id,
                    plan: plansData[0].name
                }));
            }
        } catch (error) {
            console.error("Error loading plans:", error);
        }
    };

    const loadRequests = async (email: string | null) => {
        if (!email) return;
        try {
            // We'll look for requests in a "deployment_requests" collection
            // and also check "clients" for pending setups
            const q = query(collection(db, "deployment_requests"), where("email", "==", email), orderBy("createdAt", "desc"));
            const querySnapshot = await getDocs(q);
            const userRequests = querySnapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                type: 'deployment'
            }));
            setRequests(userRequests);
        } catch (error) {
            console.error("Error loading requests:", error);
        }
    };

    const handleCreateRequest = async () => {
        if (!user) return;
        setSubmitting(true);
        try {
            await addDoc(collection(db, "deployment_requests"), {
                ...formData,
                email: user.email,
                userId: user.uid,
                status: "pending",
                createdAt: serverTimestamp(),
            });
            await loadRequests(user.email);
            setIsRequesting(false);
            setStep(1);
            setFormData({
                restaurantName: "",
                subdomain: "",
                planId: availablePlans.length > 0 ? availablePlans[0].id : "",
                plan: availablePlans.length > 0 ? availablePlans[0].name : "",
                notes: ""
            });
        } catch (error) {
            console.error("Failed to submit request:", error);
            alert("Submission failed. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    const getStatusStyles = (status: string) => {
        switch (status?.toLowerCase()) {
            case 'completed':
            case 'active':
                return 'bg-green-500/10 text-green-500 border-green-500/20';
            case 'processing':
            case 'pending':
                return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
            case 'failed':
                return 'bg-red-500/10 text-red-500 border-red-500/20';
            default:
                return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
        }
    };

    if (loading || dashboardLoading) {
        return (
            <div className="flex-1 p-6 md:p-10 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-brand-accent border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    const getPlanIcon = (name: string) => {
        const lowerName = name.toLowerCase();
        if (lowerName.includes('basic')) return Layout;
        if (lowerName.includes('pro')) return Zap;
        if (lowerName.includes('enterprise') || lowerName.includes('admin')) return ShieldCheck;
        return Package;
    };

    return (
        <div className="p-6 md:p-10 space-y-6 bg-gray-50/30 min-h-full relative">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                    <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-black">
                        Infrastructure <span className="text-brand-accent">Requests</span>
                    </h2>
                    <p className="text-[var(--color-brand-text-muted)] mt-2 text-base">Monitor the deployment and provisioning status of your restaurant services.</p>
                </div>
                <Button
                    onClick={() => setIsRequesting(true)}
                    className="h-12 px-6 bg-black text-white font-bold rounded-xl hover:scale-105 transition-transform flex gap-2"
                >
                    <Plus size={18} /> New Request
                </Button>
            </div>

            {/* Request Wizard Overlay */}
            {isRequesting && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/40 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-[var(--radius-xl)] shadow-3xl border border-black/5 relative p-8 md:p-12">
                        <button
                            onClick={() => { setIsRequesting(false); setStep(1); }}
                            className="absolute top-8 right-8 p-2 hover:bg-gray-100 rounded-full transition-colors"
                        >
                            <X size={20} />
                        </button>

                        <div className="mb-12">
                            <h3 className="text-3xl font-bold tracking-tight text-black mb-2">
                                Deploy <span className="text-brand-accent">Protocol</span>
                            </h3>
                            <p className="text-sm font-medium text-black/40">Step {step} of 2: {step === 1 ? 'Select Operational Tier' : 'Configure Parameters'}</p>
                        </div>

                        {step === 1 ? (
                            <div className="space-y-8">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    {availablePlans.map((p) => {
                                        const Icon = getPlanIcon(p.name);
                                        return (
                                            <div
                                                key={p.id}
                                                onClick={() => setFormData({ ...formData, planId: p.id, plan: p.name })}
                                                className={`p-8 rounded-3xl border-2 transition-all cursor-pointer group relative overflow-hidden flex flex-col ${formData.planId === p.id
                                                    ? 'border-brand-accent bg-brand-accent/[0.02] shadow-xl'
                                                    : 'border-gray-100 hover:border-gray-200 bg-white'
                                                    }`}
                                            >
                                                {p.isPopular && (
                                                    <div className="absolute top-4 right-4 bg-brand-accent text-white py-1.5 px-3 rounded-full text-[10px] font-bold">Recommended</div>
                                                )}
                                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-6 border transition-all ${formData.planId === p.id ? 'bg-brand-accent text-white border-brand-accent' : 'bg-gray-50 text-black/40 border-gray-100'
                                                    }`}>
                                                    <Icon size={24} />
                                                </div>
                                                <h4 className="font-bold text-xl text-black mb-1">{p.name}</h4>
                                                <div className="text-2xl font-bold tracking-tight text-black mb-4 flex items-baseline gap-1">
                                                    <span>{p.price ? (typeof p.price === 'number' ? `Rs. ${p.price.toLocaleString()}` : p.price) : 'Custom'}</span>
                                                    {p.billingCycle && <span className="text-xs text-black/40 font-medium ml-1">/{p.billingCycle}</span>}
                                                </div>
                                                <p className="text-sm text-black/50 mb-6 leading-relaxed line-clamp-2">{p.description}</p>

                                                <ul className="space-y-3 mb-8 flex-1">
                                                    {p.features?.slice(0, 6).map((f: string) => (
                                                        <li key={f} className="flex items-center gap-2 text-xs font-medium text-black/60">
                                                            <CheckCircle2 size={16} className="text-brand-accent shrink-0" />
                                                            <span className="truncate">{f}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        );
                                    })}
                                </div>
                                <div className="flex justify-end pt-6 border-t border-gray-100">
                                    <Button
                                        disabled={!formData.planId}
                                        onClick={() => setStep(2)}
                                        className="h-12 px-10 bg-black text-white font-bold rounded-xl flex gap-3 hover:scale-105 transition-transform disabled:opacity-50"
                                    >
                                        Next Component <ArrowRight size={18} />
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-8">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div className="space-y-2">
                                        <label className="text-sm font-semibold ml-2 text-black/60">Restaurant Name</label>
                                        <input
                                            autoFocus
                                            type="text"
                                            placeholder="e.g. Grand Hafiz Sons"
                                            value={formData.restaurantName}
                                            onChange={e => setFormData({ ...formData, restaurantName: e.target.value })}
                                            className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-6 py-4 text-black text-base focus:border-brand-accent focus:bg-white outline-none transition-all shadow-sm"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-sm font-semibold ml-2 text-black/60">Desired Subdomain</label>
                                        <div className="relative">
                                            <input
                                                type="text"
                                                placeholder="my-restaurant"
                                                value={formData.subdomain}
                                                onChange={e => setFormData({ ...formData, subdomain: e.target.value })}
                                                className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-6 py-4 text-black text-base focus:border-brand-accent focus:bg-white outline-none transition-all pr-40 shadow-sm"
                                            />
                                            <span className="absolute right-6 top-1/2 -translate-y-1/2 text-sm font-medium text-black/30">.hafizsons.com</span>
                                        </div>
                                    </div>
                                    <div className="md:col-span-2 space-y-2">
                                        <label className="text-sm font-semibold ml-2 text-black/60">Special Requirements</label>
                                        <textarea
                                            rows={4}
                                            placeholder="Tell us about any custom integrations or specific needs..."
                                            value={formData.notes}
                                            onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                            className="w-full bg-gray-50 border border-gray-100 rounded-2xl px-6 py-4 text-black text-base focus:border-brand-accent focus:bg-white outline-none transition-all resize-none shadow-sm"
                                        />
                                    </div>
                                </div>
                                <div className="flex items-center justify-between pt-8 border-t border-gray-100">
                                    <button
                                        onClick={() => setStep(1)}
                                        className="text-sm font-bold text-black/40 hover:text-black transition-colors"
                                    >
                                        ← Back to Plans
                                    </button>
                                    <Button
                                        disabled={submitting || !formData.restaurantName}
                                        onClick={handleCreateRequest}
                                        className="h-12 px-10 bg-brand-accent text-white font-bold rounded-xl flex gap-3 hover:scale-105 transition-transform disabled:opacity-50"
                                    >
                                        {submitting ? (
                                            <>
                                                <Loader2 size={18} className="animate-spin" />
                                                Sending...
                                            </>
                                        ) : (
                                            <>
                                                Confirm Deployment <Zap size={18} />
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {requests.length === 0 ? (
                <div className="p-12 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] text-center space-y-4 shadow-sm">
                    <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto border border-[var(--border)]">
                        <Cloud className="text-black/10" size={32} />
                    </div>
                    <div className="space-y-2">
                        <h4 className="text-2xl font-bold tracking-tight text-black">No Active Requests</h4>
                        <p className="text-[var(--color-brand-text-muted)] max-w-sm mx-auto text-sm font-medium">You haven't submitted any deployment or upgrade requests yet.</p>
                        <Button
                            variant="ghost"
                            onClick={() => setIsRequesting(true)}
                            className="mt-4 font-bold text-brand-accent hover:bg-brand-accent/5"
                        >
                            Initiate Deployment Now
                        </Button>
                    </div>
                </div>
            ) : (
                <div className="space-y-6">
                    {requests.map((request) => (
                        <div key={request.id} className="p-8 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex flex-col lg:flex-row justify-between gap-8">
                                <div className="space-y-6 flex-1">
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center border border-[var(--border)]">
                                            <Server className="text-brand-accent" size={20} />
                                        </div>
                                        <div>
                                            <h4 className="text-xl font-bold tracking-tight text-black">{request.restaurantName || "Ecosystem"} Deployment</h4>
                                            <p className="text-xs font-medium text-black/30">Ref ID: {request.id}</p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                        <div className="space-y-1">
                                            <p className="text-xs font-semibold text-black/40">Tier</p>
                                            <p className="font-bold text-sm text-black">{request.plan || "Professional Suite"}</p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-xs font-semibold text-black/40">Date</p>
                                            <p className="font-bold text-sm text-black">
                                                {request.createdAt?.toDate().toLocaleDateString('en-GB') || "Recent"}
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-xs font-semibold text-black/40">Cloud Node</p>
                                            <p className="font-bold text-sm text-black">Singapore (SGP-01)</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="lg:w-80 space-y-6 flex flex-col justify-center border-l border-[var(--border)] pl-0 lg:pl-10 lg:border-l lg:border-t-0 border-t pt-10 lg:pt-0">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-black/40 uppercase tracking-wider">Status</span>
                                        <span className={`px-4 py-1.5 rounded-full text-xs font-bold border ${getStatusStyles(request.status)}`}>
                                            {request.status || "Provisioning"}
                                        </span>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-brand-accent transition-all duration-1000"
                                                style={{ width: request.status === 'completed' ? '100%' : request.status === 'pending' ? '15%' : '65%' }}
                                            />
                                        </div>
                                        <p className="text-[10px] font-bold text-[var(--color-brand-text-muted)] text-center">
                                            {request.status === 'completed' ? "Protocol Finalized" : request.status === 'pending' ? 'Queued for Handover' : "Syncing Core Components..."}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Support / Help */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 p-8 bg-brand-accent text-white rounded-[var(--radius-xl)] flex flex-col md:flex-row items-center justify-between gap-8 relative overflow-hidden group">
                    <div className="space-y-4 relative z-10">
                        <h4 className="text-2xl font-bold tracking-tight">Stuck in Provisioning?</h4>
                        <p className="text-sm font-medium opacity-80 max-w-sm">Average deployment time is 2-4 hours. Our engineers are working to finalize your infrastructure assets.</p>
                        <Button className="h-10 px-6 bg-white text-brand-accent hover:scale-105 transition-transform font-bold rounded-xl border-0 shadow-xl">Contact Support</Button>
                    </div>
                    <div className="absolute -bottom-10 -right-10 opacity-10 group-hover:rotate-12 transition-transform">
                        <HelpCircle size={200} />
                    </div>
                </div>

                <div className="p-10 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] shadow-sm space-y-6">
                    <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center border border-[var(--border)] text-black/40">
                        <Database size={20} />
                    </div>
                    <div className="space-y-2">
                        <h4 className="font-bold text-lg text-black text-center">Cloud Sync</h4>
                        <p className="text-xs text-[var(--color-brand-text-muted)] font-medium text-center">Global real-time data redundancy across all services.</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
