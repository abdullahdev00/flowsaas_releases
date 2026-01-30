import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
    signInWithPopup,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendEmailVerification
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, collection, query, where, getDocs, limit, deleteDoc, writeBatch } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { useAuthStore } from '../store/useAuthStore';
import {
    Mail,
    Lock,
    Eye,
    EyeOff,
    ChevronRight,
    AlertCircle,
    CheckCircle2
} from 'lucide-react';

export default function SignIn() {
    const navigate = useNavigate();
    const { setLoading, loading } = useAuthStore();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [verificationSent, setVerificationSent] = useState(false);

    const syncUserToFirestore = async (user: any) => {
        try {
            const userRef = doc(db, 'users', user.uid);
            const userSnap = await getDoc(userRef);

            if (user.email) {
                const emailNormalized = user.email.toLowerCase();

                if (!userSnap.exists()) {
                    const usersRef = collection(db, 'users');
                    const emailQuery = query(usersRef, where('email', '==', emailNormalized), limit(1));
                    const emailSnap = await getDocs(emailQuery);

                    if (!emailSnap.empty) {
                        const existingDoc = emailSnap.docs[0];
                        const existingData = existingDoc.data();
                        const oldUid = existingDoc.id;

                        await setDoc(userRef, {
                            ...existingData,
                            uid: user.uid,
                            email: emailNormalized,
                            displayName: user.displayName || existingData.displayName,
                            photoURL: user.photoURL || existingData.photoURL,
                            updatedAt: serverTimestamp(),
                        });

                        try {
                            const ordersRef = collection(db, 'orders');
                            const ordersQuery = query(ordersRef, where('uid', '==', oldUid));
                            const ordersSnap = await getDocs(ordersQuery);

                            if (!ordersSnap.empty) {
                                const batch = writeBatch(db);
                                ordersSnap.docs.forEach((orderDoc) => {
                                    batch.update(orderDoc.ref, { uid: user.uid });
                                });
                                await batch.commit();
                            }
                        } catch (err) {
                            console.error("Migration error:", err);
                        }

                        await deleteDoc(existingDoc.ref);
                    } else {
                        await setDoc(userRef, {
                            uid: user.uid,
                            email: emailNormalized,
                            displayName: user.displayName || emailNormalized.split('@')[0],
                            photoURL: user.photoURL || null,
                            createdAt: serverTimestamp(),
                            favorites: [],
                            addresses: []
                        });
                    }
                } else {
                    // Document exists but might be missing email or createdAt
                    const data = userSnap.data();
                    if (!data.email || !data.createdAt) {
                        await setDoc(userRef, {
                            email: emailNormalized,
                            createdAt: data.createdAt || serverTimestamp(),
                            updatedAt: serverTimestamp()
                        }, { merge: true });
                    }
                }
            }
        } catch (error) {
            console.error("Firestore sync error:", error);
        }
    };

    const handleGoogleLogin = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await signInWithPopup(auth, googleProvider);
            if (result.user) {
                await syncUserToFirestore(result.user);
                navigate(-1); // Go back
            }
        } catch (err: any) {
            console.error(err);
            setError("Google login failed. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const handleEmailAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email || !password) return;

        setLoading(true);
        setError(null);

        try {
            // Try to sign in first
            try {
                const result = await signInWithEmailAndPassword(auth, email, password);
                await syncUserToFirestore(result.user);

                if (!result.user.emailVerified) {
                    await sendEmailVerification(result.user);
                    setVerificationSent(true);
                } else {
                    navigate(-1);
                }
            } catch (signInErr: any) {
                if (signInErr.code === 'auth/user-not-found' || signInErr.code === 'auth/invalid-credential') {
                    const result = await createUserWithEmailAndPassword(auth, email, password);
                    await syncUserToFirestore(result.user);
                    await sendEmailVerification(result.user);
                    setVerificationSent(true);
                } else {
                    throw signInErr;
                }
            }
        } catch (err: any) {
            console.error(err);
            if (err.code === 'auth/wrong-password') {
                setError("Incorrect password.");
            } else if (err.code === 'auth/weak-password') {
                setError("Password should be at least 6 characters.");
            } else if (err.code === 'auth/email-already-in-use') {
                setError("This email is already linked with another account.");
            } else {
                setError("Authentication failed. Please check your details.");
            }
        } finally {
            setLoading(false);
        }
    };

    if (verificationSent) {
        return (
            <div className="min-h-[80vh] w-full flex items-center justify-center p-6">
                <div className="w-full max-w-md bg-surface border border-white/5 rounded-[3rem] p-10 text-center space-y-8 animate-in zoom-in-95 duration-500 shadow-2xl">
                    <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary mx-auto">
                        <CheckCircle2 size={40} />
                    </div>

                    <div className="space-y-3">
                        <h2 className="text-3xl font-black text-white uppercase tracking-tighter italic">Verify Email</h2>
                        <p className="text-muted font-light leading-relaxed">
                            We've sent a link to <span className="text-white font-bold">{email}</span>.
                            Please verify to access your account.
                        </p>
                    </div>

                    <button
                        onClick={() => window.location.reload()}
                        className="w-full py-5 bg-primary text-black font-black uppercase tracking-widest text-xs rounded-full hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/20 cursor-pointer"
                    >
                        I've Verified
                    </button>

                    <p className="text-[10px] text-muted uppercase tracking-[0.2em] font-bold">
                        Check your inbox and refresh this page.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-[80vh] w-full flex items-center justify-center p-6 lg:p-12">
            <div className="w-full max-w-md animate-in slide-in-from-bottom-8 duration-700">
                <div className="bg-surface border border-white/5 rounded-[3rem] p-10 pb-12 shadow-2xl space-y-10 relative overflow-hidden group/card shadow-primary/5">
                    {/* Decorative Background */}
                    <div className="absolute top-0 right-0 size-64 bg-primary/5 rounded-full blur-[100px] -mr-32 -mt-32 transition-all duration-700 group-hover/card:bg-primary/10" />

                    {error && (
                        <div className="bg-danger/10 border border-danger/20 text-danger p-4 rounded-3xl flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
                            <AlertCircle size={18} className="shrink-0 mt-0.5" />
                            <p className="text-[11px] font-bold uppercase tracking-wider leading-relaxed">{error}</p>
                        </div>
                    )}

                    <div className="space-y-6 pt-4">
                        {/* Google Login */}
                        <button
                            onClick={handleGoogleLogin}
                            disabled={loading}
                            className="w-full h-14 flex items-center justify-between p-1 pl-6 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full transition-all group/btn cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <span className="flex items-center gap-4">
                                <svg className="size-5" viewBox="0 0 24 24">
                                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                                </svg>
                                <span className="text-white text-[10px] font-black uppercase tracking-widest leading-none">Continue with Google</span>
                            </span>
                            <div className="size-12 bg-white/10 rounded-full flex items-center justify-center group-hover/btn:bg-primary group-hover/btn:text-black transition-all">
                                <ChevronRight size={18} />
                            </div>
                        </button>

                        <div className="flex items-center gap-4">
                            <div className="h-px flex-1 bg-white/5" />
                            <span className="text-[9px] font-black text-muted uppercase tracking-[0.3em]">OR LOGIN WITH EMAIL</span>
                            <div className="h-px flex-1 bg-white/5" />
                        </div>

                        {/* Email Form */}
                        <form onSubmit={handleEmailAuth} className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-muted uppercase tracking-[0.2em] ml-2">Email Address</label>
                                <div className="relative group/input">
                                    <Mail className="absolute left-6 top-1/2 -translate-y-1/2 size-4 text-muted group-focus-within/input:text-primary transition-colors" />
                                    <input
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="your@email.com"
                                        className="w-full bg-white/5 border border-white/10 rounded-full py-5 pl-14 pr-6 text-white text-sm outline-none focus:border-primary/50 focus:bg-white/10 transition-all placeholder:text-muted/30 font-bold"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-muted uppercase tracking-[0.2em] ml-2">Password</label>
                                <div className="relative group/input">
                                    <Lock className="absolute left-6 top-1/2 -translate-y-1/2 size-4 text-muted group-focus-within/input:text-primary transition-colors" />
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="••••••••"
                                        className="w-full bg-white/5 border border-white/10 rounded-full py-5 pl-14 pr-14 text-white text-sm outline-none focus:border-primary/50 focus:bg-white/10 transition-all placeholder:text-muted/30"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-6 top-1/2 -translate-y-1/2 text-muted hover:text-primary transition-colors cursor-pointer"
                                    >
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full py-5 bg-primary text-black font-black uppercase tracking-widest text-xs rounded-full hover:shadow-[0_0_20px_-5px_var(--primary)] hover:scale-[1.01] active:scale-[0.99] transition-all disabled:opacity-50 mt-4 cursor-pointer"
                            >
                                {loading ? 'Checking...' : 'Sign In / Register'}
                            </button>
                        </form>
                    </div>

                    <div className="text-center space-y-2">
                        <p className="text-[9px] text-muted uppercase tracking-widest font-bold">New here?</p>
                        <Link
                            to="/menu"
                            className="inline-block text-[10px] font-black uppercase tracking-widest text-primary hover:scale-105 transition-transform"
                        >
                            Check Our Menu First
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
