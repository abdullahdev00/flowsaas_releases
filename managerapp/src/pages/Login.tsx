import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';
import { KeyRound, Mail, AlertCircle, RefreshCw, Terminal, Eye, EyeOff } from 'lucide-react';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        const cleanEmail = email.trim().toLowerCase();

        try {
            // First, authenticate user
            await signInWithEmailAndPassword(auth, cleanEmail, password);
            
            // Next, verify that user has administrative or developer clearance in the `admins` collection
            const adminDoc = await getDoc(doc(db, 'admins', cleanEmail));
            if (!adminDoc.exists()) {
                // If not found in admin collection, log out and throw access denied
                await auth.signOut();
                throw new Error("Access Denied. You do not have manager or developer privileges.");
            }
            
            const data = adminDoc.data();
            if (data.role !== 'superadmin' && !data.isDeveloper && !data.isdeveloper) {
                await auth.signOut();
                throw new Error("Access Denied. Elevated privileges required.");
            }
        } catch (err: any) {
            console.error("Login failed:", err);
            let userMessage = err.message || "An unexpected error occurred.";
            if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
                userMessage = "Invalid credentials. Please verify your email and password.";
            }
            setError(userMessage);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center bg-dark relative overflow-hidden px-4">
            {/* Glowing background shapes */}
            <div className="absolute top-[-20%] left-[-10%] size-96 rounded-full bg-primary/10 blur-[120px] animate-pulse" />
            <div className="absolute bottom-[-20%] right-[-10%] size-96 rounded-full bg-indigo-500/5 blur-[120px]" />

            <div className="w-full max-w-md relative z-10 animate-in fade-in slide-in-from-bottom-8 duration-500">
                {/* Logo and Brand Title */}
                <div className="flex flex-col items-center mb-8 text-center">
                    <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-[0_0_20px_rgba(var(--primary),0.1)] mb-4">
                        <Terminal size={24} />
                    </div>
                    <h1 className="text-xl font-black text-text-main tracking-tight uppercase">TechDine Manager</h1>
                    <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest opacity-60 mt-1">Multi-Tenant Console Gateway</p>
                </div>

                {/* Login Card */}
                <div className="bg-surface/80 backdrop-blur-xl border border-border-subtle/50 rounded-3xl p-6 md:p-8 shadow-2xl shadow-black/40">
                    <h2 className="text-sm font-black uppercase text-text-main tracking-widest mb-6 border-b border-border-subtle/30 pb-3 flex items-center gap-2">
                        <KeyRound size={16} className="text-primary" /> Sign In To Console
                    </h2>

                    {error && (
                        <div className="p-4 mb-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold flex items-center gap-3 animate-in shake duration-300">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-5">
                        {/* Email input field */}
                        <div className="space-y-1.5">
                            <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Developer Email</label>
                            <div className="relative">
                                <span className="absolute left-4 top-3.5 text-text-muted/65">
                                    <Mail size={16} />
                                </span>
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    className="w-full h-11 pl-11 pr-4 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/30"
                                    placeholder="your-name@flowsaas.com"
                                />
                            </div>
                        </div>

                        {/* Password input field */}
                        <div className="space-y-1.5">
                            <label className="text-[9px] font-black uppercase text-text-muted tracking-widest">Access Passcode</label>
                            <div className="relative">
                                <span className="absolute left-4 top-3.5 text-text-muted/65">
                                    <KeyRound size={16} />
                                </span>
                                <input
                                    type={showPassword ? "text" : "password"}
                                    required
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    className="w-full h-11 pl-11 pr-12 bg-surface-light border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:border-primary/50 outline-none transition-all placeholder:text-text-muted/30"
                                    placeholder="••••••••"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-3.5 text-text-muted/65 hover:text-primary transition-colors cursor-pointer"
                                >
                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>

                        {/* Sign In Button */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full h-12 rounded-xl bg-primary text-black font-black uppercase text-[10px] tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all shadow-lg shadow-primary/10 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed mt-8"
                        >
                            {loading ? (
                                <>
                                    <RefreshCw size={14} className="animate-spin" />
                                    <span>Verifying Clearance...</span>
                                </>
                            ) : (
                                <span>Gain Access</span>
                            )}
                        </button>
                    </form>
                </div>

                <div className="mt-8 text-center text-[9px] text-text-muted font-bold uppercase tracking-widest opacity-40">
                    Alhumdullilah, protecting scale-ready systems
                </div>
            </div>
        </div>
    );
}
