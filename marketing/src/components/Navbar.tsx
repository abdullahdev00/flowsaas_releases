"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
import { Menu, X } from "lucide-react";
import { motion, useScroll, useMotionValueEvent } from "framer-motion";

export const Navbar = () => {
    const [isScrolled, setIsScrolled] = useState(false);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isVisible, setIsVisible] = useState(true);
    const { scrollY } = useScroll();

    useMotionValueEvent(scrollY, "change", (latest) => {
        const previous = scrollY.getPrevious() ?? 0;
        if (latest > previous && latest > 150) {
            setIsVisible(false);
        } else {
            setIsVisible(true);
        }

        setIsScrolled(latest > 20);
    });

    const navLinks = [
        { name: "Solution", href: "/#solution" },
        { name: "Infrastructure", href: "/#infrastructure" },
        { name: "Downloads", href: "/downloads" },
        { name: "Book Demo", href: "/#demo" },
    ];

    return (
        <motion.nav
            initial={{ y: 0 }}
            animate={{ y: isVisible ? 0 : -100 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className={cn(
                "fixed top-0 left-0 right-0 z-50 transition-all duration-300 px-6",
                isScrolled ? "bg-[var(--surface)]/90 backdrop-blur-xl border-b border-[var(--border)] py-3" : "bg-transparent py-8"
            )}
        >
            <div className="max-w-7xl mx-auto flex items-center justify-between">
                <Link href="/" className="flex items-center gap-2 group cursor-pointer">
                    <div className="w-10 h-10 bg-brand-accent rounded-xl flex items-center justify-center rotate-3 group-hover:rotate-0 transition-transform shadow-lg shadow-brand-accent/20">
                        <span className="text-white font-black text-xl">H</span>
                    </div>
                    <span className="text-black font-black text-2xl tracking-tighter uppercase">
                        Hafizsons<span className="text-brand-accent">.</span>
                    </span>
                </Link>

                {/* Desktop Links */}
                <div className="hidden md:flex items-center gap-12">
                    {navLinks.map((link) => (
                        <Link
                            key={link.name}
                            href={link.href}
                            className="text-black/40 hover:text-brand-accent text-[10px] font-black uppercase tracking-[0.2em] transition-all cursor-pointer relative group/nav"
                        >
                            {link.name}
                            <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-brand-accent transition-all group-hover/nav:w-full" />
                        </Link>
                    ))}
                </div>

                <div className="hidden md:flex items-center gap-4">
                    <Link href="/login">
                        <Button variant="ghost" className="font-black uppercase tracking-widest text-[10px] text-black/60 hover:text-black hover:bg-black/5">Login</Button>
                    </Link>
                    <Link href="#demo">
                        <Button className="bg-brand-accent text-white font-black uppercase tracking-widest text-[10px] px-8 h-12 rounded-xl shadow-lg shadow-brand-accent/20 border-0 hover:scale-105 transition-transform">Get a Demo</Button>
                    </Link>
                </div>

                {/* Mobile Toggle */}
                <button
                    className="md:hidden text-[var(--foreground)] cursor-pointer"
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                >
                    {isMenuOpen ? <X size={28} /> : <Menu size={28} />}
                </button>
            </div>

            {/* Mobile Menu */}
            {isMenuOpen && (
                <div className="absolute top-full left-0 right-0 bg-[var(--surface)] border-b border-[var(--border)] p-10 md:hidden animate-in slide-in-from-top duration-300 shadow-2xl rounded-b-[3rem]">
                    <div className="flex flex-col gap-8">
                        {navLinks.map((link) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                onClick={() => setIsMenuOpen(false)}
                                className="text-2xl text-[var(--foreground)] font-black uppercase tracking-tighter cursor-pointer"
                            >
                                {link.name}
                            </Link>
                        ))}
                        <hr className="border-[var(--border)]" />
                        <div className="grid grid-cols-2 gap-4">
                            <Link href="/login" onClick={() => setIsMenuOpen(false)}>
                                <Button variant="ghost" className="w-full text-black/60 font-black uppercase tracking-widest text-[10px] bg-black/5">Login</Button>
                            </Link>
                            <Link href="#demo" onClick={() => setIsMenuOpen(false)}>
                                <Button className="w-full bg-brand-accent text-white font-black uppercase tracking-widest text-[10px] shadow-lg shadow-brand-accent/20 border-0">Get a Demo</Button>
                            </Link>
                        </div>
                    </div>
                </div>
            )}
        </motion.nav>
    );
};
