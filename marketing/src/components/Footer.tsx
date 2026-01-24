"use client";

import React from "react";
import Link from "next/link";
import { Button } from "./Button";

export const Footer = () => {
    return (
        <footer className="py-20 border-t border-brand-border bg-brand-dark overflow-hidden">
            <div className="max-w-7xl mx-auto px-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-16">
                    <div className="md:col-span-1">
                        <Link href="/" className="flex items-center gap-2 mb-6">
                            <div className="w-8 h-8 bg-brand-accent rounded-lg flex items-center justify-center">
                                <span className="text-brand-dark font-bold">H</span>
                            </div>
                            <span className="text-white font-bold text-xl">Hafizsons.</span>
                        </Link>
                        <p className="text-brand-text-muted">
                            Precision-engineered software for the next generation of restaurant owners.
                        </p>
                    </div>

                    <div>
                        <h4 className="text-white font-bold mb-6">Product</h4>
                        <ul className="space-y-4 text-brand-text-muted">
                            <li><Link href="#solution" className="hover:text-brand-accent transition-colors">Admin Hub</Link></li>
                            <li><Link href="#solution" className="hover:text-brand-accent transition-colors">Customer App</Link></li>
                            <li><Link href="#solution" className="hover:text-brand-accent transition-colors">Kitchen Display</Link></li>
                            <li><Link href="#solution" className="hover:text-brand-accent transition-colors">Dispatch</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h4 className="text-white font-bold mb-6">Company</h4>
                        <ul className="space-y-4 text-brand-text-muted">
                            <li><Link href="#about" className="hover:text-brand-accent transition-colors">About Us</Link></li>
                            <li><Link href="#pricing" className="hover:text-brand-accent transition-colors">Pricing</Link></li>
                            <li><Link href="#" className="hover:text-brand-accent transition-colors">Privacy Policy</Link></li>
                            <li><Link href="#" className="hover:text-brand-accent transition-colors">Terms of Service</Link></li>
                        </ul>
                    </div>

                    <div className="bg-brand-surface p-8 rounded-[2rem] border border-brand-border">
                        <h4 className="text-white font-bold mb-4">Ready to scale?</h4>
                        <p className="text-brand-text-muted text-sm mb-6">Book a demo today and experience the future of restaurant management.</p>
                        <Button className="w-full">Get Started</Button>
                    </div>
                </div>

                <div className="flex flex-col md:flex-row justify-between items-center gap-8 pt-8 border-t border-brand-border/30 text-brand-text-muted text-sm">
                    <p>© {new Date().getFullYear()} Hafizsons. All rights reserved.</p>
                    <div className="flex gap-8">
                        <Link href="#" className="hover:text-brand-accent transition-colors text-xs uppercase tracking-widest">Twitter</Link>
                        <Link href="#" className="hover:text-brand-accent transition-colors text-xs uppercase tracking-widest">LinkedIn</Link>
                        <Link href="#" className="hover:text-brand-accent transition-colors text-xs uppercase tracking-widest">Youtube</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
};
