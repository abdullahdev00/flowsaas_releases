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
        { name: "Solution", href: "#solution" },
        { name: "Infrastructure", href: "#infrastructure" },
        { name: "Book Demo", href: "#demo" },
    ];

    return (
        <motion.nav
            initial={{ y: 0 }}
            animate={{ y: isVisible ? 0 : -100 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className={cn(
                "fixed top-0 left-0 right-0 z-[100] transition-all duration-300 px-6 py-4",
                isScrolled ? "bg-brand-dark/90 backdrop-blur-xl border-b border-brand-border py-3" : "bg-transparent"
            )}
        >
            <div className="max-w-7xl mx-auto flex items-center justify-between">
                <Link href="/" className="flex items-center gap-2 group cursor-pointer">
                    <div className="w-10 h-10 bg-brand-accent rounded-xl flex items-center justify-center rotate-3 group-hover:rotate-0 transition-transform">
                        <span className="text-brand-dark font-black text-xl">H</span>
                    </div>
                    <span className="text-white font-bold text-2xl tracking-tight">
                        Hafizsons<span className="text-brand-accent">.</span>
                    </span>
                </Link>

                {/* Desktop Links */}
                <div className="hidden md:flex items-center gap-8">
                    {navLinks.map((link) => (
                        <Link
                            key={link.name}
                            href={link.href}
                            className="text-brand-text-muted hover:text-brand-accent transition-colors font-medium cursor-pointer"
                        >
                            {link.name}
                        </Link>
                    ))}
                </div>

                <div className="hidden md:flex items-center gap-4">
                    <Link href="/login">
                        <Button variant="ghost">Login</Button>
                    </Link>
                    <Link href="#demo">
                        <Button variant="primary" size="sm">Get a Demo</Button>
                    </Link>
                </div>

                {/* Mobile Toggle */}
                <button
                    className="md:hidden text-white cursor-pointer"
                    onClick={() => setIsMenuOpen(!isMenuOpen)}
                >
                    {isMenuOpen ? <X size={28} /> : <Menu size={28} />}
                </button>
            </div>

            {/* Mobile Menu */}
            {isMenuOpen && (
                <div className="absolute top-full left-0 right-0 bg-brand-surface border-b border-brand-border p-6 md:hidden animate-in slide-in-from-top duration-300">
                    <div className="flex flex-col gap-6">
                        {navLinks.map((link) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                onClick={() => setIsMenuOpen(false)}
                                className="text-xl text-white font-medium cursor-pointer"
                            >
                                {link.name}
                            </Link>
                        ))}
                        <hr className="border-brand-border" />
                        <Link href="/login" onClick={() => setIsMenuOpen(false)}>
                            <Button variant="outline" className="w-full">Login</Button>
                        </Link>
                        <Link href="#demo" onClick={() => setIsMenuOpen(false)}>
                            <Button variant="primary" className="w-full">Get a Demo</Button>
                        </Link>
                    </div>
                </div>
            )}
        </motion.nav>
    );
};
