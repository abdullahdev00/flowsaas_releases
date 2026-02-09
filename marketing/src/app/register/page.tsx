"use client";

import React, { useState } from "react";
import { auth, googleProvider } from "@/lib/firebase";
import { createUserWithEmailAndPassword, signInWithPopup, updateProfile } from "firebase/auth";
import { syncUserProfile } from "@/lib/userService";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import Link from "next/link";
import { Chrome, ArrowRight, CheckCircle2 } from "lucide-react";

export default function RegisterPage() {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const router = useRouter();

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            // Set display name in Auth
            await updateProfile(user, { displayName: name });

            // Sync with Firestore
            await syncUserProfile(user, name);

            router.push("/dashboard");
        } catch (error: any) {
            console.error("Registration error:", error);
            alert("Registration failed: " + error.message);
        }
        setLoading(false);
    };

    const handleGoogleSignUp = async () => {
        setLoading(true);
        try {
            const userCredential = await signInWithPopup(auth, googleProvider);
            const user = userCredential.user;

            // Sync with Firestore
            await syncUserProfile(user);

            router.push("/dashboard");
        } catch (error: any) {
            console.error("Google sign up error:", error);
            alert("External authentication failed: " + error.message);
        }
        setLoading(false);
    };

    return (
        <main className="min-h-screen flex items-center justify-center bg-[var(--background)] px-6 py-20 relative overflow-hidden">
            {/* Background Glows */}
            <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
                <div className="absolute top-1/2 left-0 w-[600px] h-[600px] bg-brand-accent/5 blur-[120px] rounded-full -translate-x-1/2" />
                <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-brand-purple/5 blur-[100px] rounded-full translate-x-1/2" />
            </div>

            <div className="max-w-xl w-full p-12 bg-white rounded-[var(--radius-xl)] border border-brand-accent/10 shadow-3xl relative z-10 transition-all hover:border-brand-accent/20">
                <div className="text-center mb-10">
                    <Link href="/" className="inline-flex items-center gap-2 mb-8">
                        <div className="w-12 h-12 bg-brand-accent rounded-2xl flex items-center justify-center shadow-lg shadow-brand-accent/20 transition-transform hover:rotate-6">
                            <span className="text-white font-black text-2xl">H</span>
                        </div>
                    </Link>
                    <h1 className="text-4xl md:text-5xl font-black mb-3 text-black uppercase tracking-tighter italic leading-none">
                        Initialize <span className="text-brand-accent">Growth</span>
                    </h1>
                    <p className="text-[var(--color-brand-text-muted)] font-black uppercase tracking-[0.2em] text-[10px] opacity-60">Join the elite ecosystem of profitable restaurants.</p>
                </div>

                <div className="grid grid-cols-1 gap-4 mb-8">
                    <Button
                        onClick={handleGoogleSignUp}
                        variant="outline"
                        className="w-full h-14 flex items-center justify-center gap-4 border-brand-accent/10 bg-gray-50/50 hover:bg-white hover:border-brand-accent/30 text-black font-black uppercase tracking-widest text-[10px] rounded-2xl transition-all hover:scale-[1.01]"
                        disabled={loading}
                    >
                        <Chrome className="w-5 h-5 text-brand-accent" />
                        Quick start with Google
                    </Button>
                    <div className="relative py-2">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-[var(--border)]"></div>
                        </div>
                        <div className="relative flex justify-center text-[9px] uppercase font-black tracking-widest">
                            <span className="bg-white px-6 text-[var(--color-brand-text-muted)]">Standard Protocol Registry</span>
                        </div>
                    </div>
                </div>

                <form onSubmit={handleRegister} className="space-y-6">
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-black/40 uppercase tracking-widest ml-1">Full Identity</label>
                        <input
                            required
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. ABDULLAH DEV"
                            className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 focus:bg-white outline-none transition-all placeholder:opacity-10"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-black/40 uppercase tracking-widest ml-1">Digital Address</label>
                        <input
                            required
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="MAIL@EXAMPLE.COM"
                            className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 focus:bg-white outline-none transition-all placeholder:opacity-10"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-black/40 uppercase tracking-widest ml-1">Secure Keyphrase</label>
                        <input
                            required
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="MINIMUM 8 CHARACTERS"
                            className="w-full bg-gray-50/50 border border-[var(--border)] rounded-2xl px-6 py-4 text-black font-black uppercase tracking-widest text-[10px] focus:border-brand-accent/30 focus:bg-white outline-none transition-all placeholder:opacity-10"
                        />
                    </div>

                    <div className="py-2">
                        <div className="flex items-start gap-4 p-5 bg-brand-accent/5 rounded-3xl border border-brand-accent/10">
                            <CheckCircle2 size={20} className="text-brand-accent mt-0.5 shrink-0" />
                            <p className="text-[10px] text-black/40 leading-relaxed font-black uppercase tracking-widest">
                                By proceeding, you agree to the TechDine Ecosystem Governance and Privacy Protocols. Data sync will be initiated upon successful registry.
                            </p>
                        </div>
                    </div>

                    <Button
                        type="submit"
                        size="lg"
                        className="w-full h-18 bg-brand-accent text-white font-black uppercase tracking-[0.3em] text-xs rounded-2xl hover:scale-[1.01] transition-all shadow-xl shadow-brand-accent/30 border-0"
                        disabled={loading}
                    >
                        {loading ? "Decrypting Protocols..." : "Begin Orchestration"}
                    </Button>
                </form>

                <div className="mt-10 text-center">
                    <p className="text-[var(--color-brand-text-muted)] text-[10px] font-black uppercase tracking-widest opacity-60">
                        Already have access?
                        <Link href="/login" className="text-brand-accent hover:underline ml-2 inline-flex items-center gap-1 group font-black">
                            Secure Login <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </p>
                </div>
            </div>
        </main>
    );
}
