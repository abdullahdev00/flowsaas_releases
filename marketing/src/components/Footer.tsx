"use client";

import React from "react";
import Link from "next/link";
import { Button } from "./Button";

export const Footer = () => {
    return (
        <footer className="py-20 border-t border-[var(--border)] bg-white overflow-hidden">
            <div className="max-w-7xl mx-auto px-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-16">
                    <div className="md:col-span-1 space-y-6">
                        <Link href="/" className="flex items-center gap-2 group">
                            <div className="w-10 h-10 bg-brand-accent rounded-xl flex items-center justify-center transition-transform group-hover:rotate-6 shadow-lg shadow-brand-accent/20">
                                <span className="text-white font-black text-xl">H</span>
                            </div>
                            <span className="text-black font-black text-2xl tracking-tighter uppercase">Hafizsons<span className="text-brand-accent">.</span></span>
                        </Link>
                        <p className="text-[var(--color-brand-text-muted)] font-medium leading-relaxed">
                            Precision-engineered software for the next generation of restaurant owners.
                        </p>
                    </div>

                    <div>
                        <h4 className="text-black font-black text-[10px] uppercase tracking-[0.3em] mb-8">Ecosystem</h4>
                        <ul className="space-y-4 text-[var(--color-brand-text-muted)] font-bold text-xs uppercase tracking-widest">
                            <li><Link href="/#solution" className="hover:text-brand-accent transition-colors">Admin Hub</Link></li>
                            <li><Link href="/#solution" className="hover:text-brand-accent transition-colors">Customer App</Link></li>
                            <li><Link href="/#solution" className="hover:text-brand-accent transition-colors">Kitchen Display</Link></li>
                            <li><Link href="/downloads" className="hover:text-brand-accent transition-colors text-brand-accent font-black">Downloads</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h4 className="text-black font-black text-[10px] uppercase tracking-[0.3em] mb-8">Node Governance</h4>
                        <ul className="space-y-4 text-[var(--color-brand-text-muted)] font-bold text-xs uppercase tracking-widest">
                            <li><Link href="/#about" className="hover:text-brand-accent transition-colors">About Registry</Link></li>
                            <li><Link href="/#pricing" className="hover:text-brand-accent transition-colors">Pricing Protocol</Link></li>
                            <li><Link href="#" className="hover:text-brand-accent transition-colors">Privacy Shield</Link></li>
                            <li><Link href="#" className="hover:text-brand-accent transition-colors">Terms of Ops</Link></li>
                        </ul>
                    </div>

                    <div className="p-10 bg-brand-accent/5 border border-brand-accent/10 rounded-[var(--radius-xl)] shadow-sm relative overflow-hidden group/f">
                        <div className="absolute -right-8 -top-8 w-24 h-24 bg-brand-accent/10 rounded-full blur-2xl group-hover/f:scale-150 transition-transform" />
                        <h4 className="text-black font-black text-xl uppercase tracking-tighter mb-4 leading-none relative z-10">Ready to <br /> deploy?</h4>
                        <p className="text-[var(--color-brand-text-muted)] text-[10px] font-black uppercase tracking-widest mb-8 opacity-60 relative z-10">Experience the future of restaurant management.</p>
                        <Button className="w-full bg-brand-accent text-white font-black uppercase tracking-widest text-[10px] h-12 rounded-xl hover:scale-105 transition-transform shadow-lg shadow-brand-accent/20 border-0 relative z-10">Initialize Demo</Button>
                    </div>
                </div>

                <div className="flex flex-col md:flex-row justify-between items-center gap-8 pt-12 border-t border-[var(--border)] text-[var(--color-brand-text-muted)] text-[10px] font-black uppercase tracking-[0.2em] opacity-60">
                    <p>© {new Date().getFullYear()} Hafizsons Technology Group. All rights reserved.</p>
                    <div className="flex gap-8">
                        <Link href="#" className="hover:text-brand-accent transition-colors">Twitter</Link>
                        <Link href="#" className="hover:text-brand-accent transition-colors">LinkedIn</Link>
                        <Link href="#" className="hover:text-brand-accent transition-colors">Youtube</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
};
