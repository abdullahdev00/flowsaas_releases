"use client";

import React from "react";
import { CreditCard, FileText, Download, TrendingUp } from "lucide-react";
import { Button } from "@/components/Button";

export default function BillingPage() {
    return (
        <div className="p-6 md:p-10 space-y-6 bg-gray-50/30 min-h-full">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h2 className="text-2xl md:text-3xl font-black tracking-tighter uppercase leading-[0.9] text-black">
                        Financial <span className="text-brand-accent">Protocol</span>
                    </h2>
                    <p className="text-[var(--color-brand-text-muted)] font-medium mt-4 text-lg">Manage your subscription, invoices, and payment history.</p>
                </div>
                <div className="flex gap-4">
                    <Button variant="ghost" className="h-14 px-8 border-[var(--border)] font-black uppercase tracking-widest text-[10px] hover:bg-brand-accent/5 hover:text-brand-accent transition-colors rounded-xl">Download All</Button>
                    <Button className="h-14 px-10 bg-brand-accent text-white font-black uppercase tracking-widest text-[10px] rounded-xl hover:scale-105 transition-transform shadow-lg shadow-brand-accent/30 border-0">Update Method</Button>
                </div>
            </div>

            {/* Overview Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                    { label: "Active Services", value: "3", icon: FileText },
                    { label: "Next Invoice", value: "March 12", icon: CreditCard },
                    { label: "Cycle Status", value: "Healthy", icon: TrendingUp },
                ].map((stat, i) => (
                    <div key={i} className="p-6 bg-white border border-[var(--border)] rounded-[var(--radius-xl)] flex items-center justify-between shadow-sm hover:shadow-xl transition-all hover:border-brand-accent/20">
                        <div className="space-y-1">
                            <p className="text-[10px] font-black text-black/40 uppercase tracking-[0.2em]">{stat.label}</p>
                            <p className="text-3xl font-black tracking-tighter uppercase text-black">{stat.value}</p>
                        </div>
                        <div className="p-4 bg-brand-accent/10 text-brand-accent rounded-lg border border-brand-accent/20 shadow-sm">
                            <stat.icon size={20} />
                        </div>
                    </div>
                ))}
            </div>

            {/* Invoices List */}
            <div className="space-y-6">
                <div className="flex items-center gap-3 border-b border-[var(--border)] pb-6">
                    <div className="p-2 bg-brand-accent/10 text-brand-accent rounded-xl border border-brand-accent/20">
                        <FileText size={18} />
                    </div>
                    <h3 className="font-black text-[10px] uppercase tracking-[0.3em] text-[var(--color-brand-text-muted)]">Billing History</h3>
                </div>

                <div className="bg-white border border-[var(--border)] rounded-[var(--radius-xl)] overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[var(--border)] bg-gray-50/50">
                                    <th className="px-10 py-6 text-[10px] font-black uppercase tracking-widest text-black/40">Invoice ID</th>
                                    <th className="px-10 py-6 text-[10px] font-black uppercase tracking-widest text-black/40">Project Name</th>
                                    <th className="px-10 py-6 text-[10px] font-black uppercase tracking-widest text-black/40">Date</th>
                                    <th className="px-10 py-6 text-[10px] font-black uppercase tracking-widest text-black/40">Amount</th>
                                    <th className="px-10 py-6 text-[10px] font-black uppercase tracking-widest text-black/40">Status</th>
                                    <th className="px-10 py-6 text-right"></th>
                                </tr>
                            </thead>
                            <tbody className="font-black text-[10px] uppercase tracking-widest text-black">
                                {[1, 2, 3].map((item) => (
                                    <tr key={item} className="border-b border-[var(--border)] last:border-0 hover:bg-brand-accent/[0.02] transition-colors group">
                                        <td className="px-10 py-8 font-mono opacity-40 group-hover:opacity-100 group-hover:text-brand-accent transition-all">INV-012{item}</td>
                                        <td className="px-10 py-8">Hafizsons Main Kitchen</td>
                                        <td className="px-10 py-8 text-[var(--color-brand-text-muted)]">12 Feb 2026</td>
                                        <td className="px-10 py-8 font-black text-xs">$49.00</td>
                                        <td className="px-10 py-8">
                                            <span className="px-4 py-2 bg-brand-accent/5 border border-brand-accent/10 rounded-full text-[9px] font-black uppercase tracking-widest text-brand-accent">Paid</span>
                                        </td>
                                        <td className="px-10 py-8 text-right">
                                            <button className="p-3 bg-brand-accent text-white rounded-xl transition-all opacity-0 group-hover:opacity-100 hover:scale-110 shadow-lg shadow-brand-accent/20">
                                                <Download size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}
