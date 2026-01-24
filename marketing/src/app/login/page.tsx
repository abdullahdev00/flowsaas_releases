"use client";

import React, { useState } from "react";
import { auth } from "@/lib/firebase";
import { signInWithEmailAndPassword } from "firebase/auth";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import Link from "next/link";

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const router = useRouter();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await signInWithEmailAndPassword(auth, email, password);
            router.push("/admin");
        } catch (error: any) {
            alert("Login failed: " + error.message);
        }
        setLoading(false);
    };

    return (
        <main className="min-h-screen flex items-center justify-center bg-brand-dark px-6">
            <div className="max-w-md w-full p-12 bg-brand-surface rounded-[3rem] border border-brand-border">
                <div className="text-center mb-10">
                    <Link href="/" className="inline-flex items-center gap-2 mb-8">
                        <div className="w-10 h-10 bg-brand-accent rounded-xl flex items-center justify-center">
                            <span className="text-brand-dark font-black">H</span>
                        </div>
                    </Link>
                    <h1 className="text-3xl font-bold mb-2">Welcome Back</h1>
                    <p className="text-brand-text-muted">Sign in to manage your leads.</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-6">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-brand-text-muted ml-1">Email</label>
                        <input
                            required
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full bg-brand-dark border border-brand-border rounded-2xl px-6 py-4 text-white focus:border-brand-accent outline-none transition-colors"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-brand-text-muted ml-1">Password</label>
                        <input
                            required
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-brand-dark border border-brand-border rounded-2xl px-6 py-4 text-white focus:border-brand-accent outline-none transition-colors"
                        />
                    </div>
                    <Button type="submit" className="w-full" size="lg" disabled={loading}>
                        {loading ? "Signing in..." : "Sign In"}
                    </Button>
                </form>
            </div>
        </main>
    );
}
