"use client";

import React, { useState, useEffect, useRef } from "react";
import { auth, googleProvider } from "@/lib/firebase";
import { signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { syncUserProfile } from "@/lib/userService";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import Link from "next/link";
import {
    Chrome,
    ArrowRight
} from 'lucide-react';

declare global {
    interface Window {
        google: any;
    }
}

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const router = useRouter();
    const initialized = useRef(false);


    const handleGoogleOneTapResponse = async (response: any) => {
        try {
            const credential = GoogleAuthProvider.credential(response.credential);
            const userCredential = await signInWithCredential(auth, credential);
            await syncUserProfile(userCredential.user);
            router.push("/dashboard");
        } catch (error: any) {
            console.error("One Tap error:", error);
        }
    };

    useEffect(() => {
        if (initialized.current) return;

        const initOneTap = () => {
            if (typeof window !== "undefined" && window.google) {
                try {
                    window.google.accounts.id.initialize({
                        client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
                        callback: handleGoogleOneTapResponse,
                        use_fedcm_for_prompt: true,
                    });
                    window.google.accounts.id.prompt((notification: any) => {
                        if (notification.isNotDisplayed()) {
                            console.log("One Tap not displayed:", notification.getNotDisplayedReason());
                        }
                    });
                    initialized.current = true;
                } catch (error) {
                    console.error("GSI Init error:", error);
                }
            }
        };

        const timer = setTimeout(initOneTap, 1000);

        return () => {
            clearTimeout(timer);
            if (window.google) {
                window.google.accounts.id.cancel();
            }
        };
    }, []);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            await syncUserProfile(user);

            router.push("/dashboard");
        } catch (error: any) {
            alert("Login failed: " + error.message);
        }
        setLoading(false);
    };

    const handleGoogleLogin = async () => {
        setLoading(true);
        try {
            const userCredential = await signInWithPopup(auth, googleProvider);
            const user = userCredential.user;

            await syncUserProfile(user);

            router.push("/dashboard");
        } catch (error: any) {
            console.error("Google login error:", error);
            alert("Google login failed: " + error.message);
        }
        setLoading(false);
    };

    return (
        <main className="min-h-screen flex items-center justify-center bg-[var(--background)] px-6 relative overflow-hidden">
            {/* Background Glows */}
            <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
                <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] bg-brand-accent/5 blur-[120px] rounded-full" />
                <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-brand-purple/5 blur-[100px] rounded-full" />
            </div>

            <div className="max-w-md w-full p-12 bg-white rounded-[var(--radius-xl)] border border-brand-accent/10 shadow-3xl relative z-10 transition-all hover:border-brand-accent/20">
                <div className="text-center mb-10">
                    <Link href="/" className="inline-flex items-center gap-2 mb-8">
                        <div className="w-10 h-10 bg-brand-accent rounded-xl flex items-center justify-center transition-transform hover:rotate-6 shadow-lg shadow-brand-accent/20">
                            <span className="text-white font-black text-xl">H</span>
                        </div>
                    </Link>
                    <h1 className="text-4xl font-black uppercase tracking-tighter text-black italic">
                        Partner <span className="text-brand-accent">Portal</span>
                    </h1>
                    <p className="text-[var(--color-brand-text-muted)] font-black uppercase tracking-widest text-[10px] mt-4 opacity-60 leading-relaxed">
                        Access the Hafizsons ecosystem <br /> and manage your infrastructure.
                    </p>
                </div>

                <div className="space-y-4 mb-10">
                    <Button
                        onClick={handleGoogleLogin}
                        variant="outline"
                        className="w-full flex items-center justify-center gap-4 h-14 border border-brand-accent/10 bg-gray-50/50 hover:bg-white hover:border-brand-accent/30 text-black font-black uppercase tracking-widest text-[10px] rounded-2xl transition-all hover:scale-[1.01]"
                        disabled={loading}
                    >
                        <Chrome className="w-5 h-5 text-brand-accent" />
                        Continue with Google
                    </Button>
                    <div className="relative py-4">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-[var(--border)]"></div>
                        </div>
                        <div className="relative flex justify-center text-[9px] uppercase font-black tracking-widest">
                            <span className="bg-white px-6 text-[var(--color-brand-text-muted)]">Manual Authentication</span>
                        </div>
                    </div>
                </div>

                <form onSubmit={handleLogin} className="space-y-6">
                    <div className="space-y-3">
                        <label className="text-[10px] font-black text-black/40 uppercase tracking-widest ml-2">Email Credentials</label>
                        <input
                            required
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="OPERATOR@HAFIZSONS.COM"
                            className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 focus:bg-white outline-none transition-all placeholder:opacity-10"
                        />
                    </div>
                    <div className="space-y-3">
                        <label className="text-[10px] font-black text-black/40 uppercase tracking-widest ml-2">Secure Password</label>
                        <input
                            required
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 focus:bg-white outline-none transition-all placeholder:opacity-10"
                        />
                    </div>
                    <Button
                        type="submit"
                        size="lg"
                        className="w-full h-16 bg-brand-accent text-white font-black uppercase tracking-widest text-xs rounded-2xl hover:scale-[1.01] transition-all shadow-xl shadow-brand-accent/20 border-0"
                        disabled={loading}
                    >
                        {loading ? "Security Check..." : "Access Ecosystem"}
                    </Button>
                </form>

                <div className="mt-10 text-center">
                    <p className="text-[var(--color-brand-text-muted)] text-[10px] font-black uppercase tracking-widest opacity-60">
                        Interested in partnering?
                        <Link href="/register" className="text-brand-accent hover:underline ml-2 inline-flex items-center gap-1 group font-black">
                            Register Branch <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </p>
                </div>
            </div>
        </main>
    );
}
