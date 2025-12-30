import React, { useState, useEffect } from 'react';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { localVault } from '../utils/encryption';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [restaurantName, setRestaurantName] = useState(import.meta.env.VITE_APP_TITLE || 'Management');
    const navigate = useNavigate();

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const docSnap = await getDoc(doc(db, 'settings', 'restaurant'));
                if (docSnap.exists()) {
                    setRestaurantName(docSnap.data().restaurantName || import.meta.env.VITE_APP_TITLE || 'Management');
                }
            } catch (err) {
                console.error("Failed to fetch settings:", err);
            }
        };
        fetchSettings();
    }, []);

    const handleForgotPassword = async () => {
        if (!email) {
            setError('Please enter your email address first.');
            return;
        }

        setError('');
        setSuccess('');
        setLoading(true);

        try {
            await sendPasswordResetEmail(auth, email);
            setSuccess('Security reset link sent to your email.');
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Failed to send reset email.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // Load cached credentials if they exist
        const cached = localVault.get('remembered_admin');
        if (cached) {
            setEmail(cached.email || '');
            setPassword(cached.password || '');
            setRememberMe(true);
        }
    }, []);

    const getFriendlyErrorMessage = (error: any) => {
        const code = error?.code || '';

        switch (code) {
            case 'auth/invalid-email':
                return 'Arre bhai, email ka format sahi nahi hai. Check karain.';
            case 'auth/user-not-found':
                return 'Is email se koi account nahi mila. Register kiya hai?';
            case 'auth/wrong-password':
                return 'Password ghalat hai ustad! Dubara try karain.';
            case 'auth/too-many-requests':
                return 'Bohat zyada galtiyan! Thoray dair baad try karain, security block hai.';
            case 'auth/user-disabled':
                return 'Aap ka account band (disabled) hai. Admin se rabta karain.';
            case 'auth/invalid-credential':
                return 'Email ya Password mein koi aik cheez ghalat hai. Check karain.';
            case 'auth/network-request-failed':
                return 'Internet ka masla lag raha hai. Apna connection check karain.';
            default:
                return error.message || 'Login nahi ho saka. Apne credentials check karain.';
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;
            console.log("Logged in as:", user.email);

            // Force refresh token to get latest claims
            const idTokenResult = await user.getIdTokenResult(true);
            console.log("Admin Claim:", idTokenResult.claims.admin);

            const adminDoc = await getDoc(doc(db, 'admins', user.email!));
            console.log("Firestore Admin Doc exists:", adminDoc.exists());

            if (!idTokenResult.claims.admin && !adminDoc.exists()) {
                console.error("Authorization failed: No claim and no Firestore doc.");
                await auth.signOut();
                setError('Access Denied: You are not authorized as an admin.');
                setLoading(false);
                return;
            }

            console.log("Auth success, checking permissions for redirect...");

            // Determine redirect path based on permissions
            let redirectPath = '/';

            if (adminDoc.exists()) {
                const adminData = adminDoc.data();
                const role = adminData.role;
                const permissions = adminData.permissions || [];

                if (role !== 'superadmin' && !permissions.includes('dashboard')) {
                    const pageMap: { [key: string]: string } = {
                        'orders': '/orders',
                        'kitchen': '/kitchen',
                        'dispatch': '/dispatch',
                        'order-taker': '/order-taker',
                        'tables': '/tables',
                        'menu-managment': '/menu-managment',
                        'inventory': '/inventory',
                        'expenses': '/expenses',
                        'deals': '/deals',
                        'coupons': '/coupons',
                        'customers': '/customers',
                        'staff': '/staff',
                        'analytics': '/analytics',
                        'settings': '/settings'
                    };

                    const firstRoute = permissions.find((p: string) => pageMap[p]);
                    redirectPath = firstRoute ? pageMap[firstRoute] : '/';
                }
            }

            if (rememberMe) {
                localVault.save('remembered_admin', { email, password });
            } else {
                localVault.remove('remembered_admin');
            }

            navigate(redirectPath);
        } catch (err: any) {
            console.error(err);
            setError(getFriendlyErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center bg-dark relative overflow-hidden">
            {/* Background Decorative Elements */}
            <div className="absolute top-[-10%] left-[-10%] size-[500px] bg-primary/10 rounded-full blur-[120px]"></div>
            <div className="absolute bottom-[-10%] right-[-10%] size-[500px] bg-primary/5 rounded-full blur-[100px]"></div>

            <div className="w-full max-w-md p-8 relative z-10">
                <div className="bg-surface/80 backdrop-blur-xl border border-white/5 rounded-3xl p-8 shadow-2xl shadow-black/80">
                    {/* Header */}
                    <div className="text-center mb-10">
                        <div className="size-16 bg-primary rounded-2xl mx-auto flex items-center justify-center shadow-[0_0_30px_rgba(212,175,55,0.3)] mb-6">
                            <span className="material-symbols-outlined text-black text-3xl font-bold">admin_panel_settings</span>
                        </div>
                        <h1 className="text-3xl font-black text-white uppercase tracking-widest mb-2">Login</h1>
                        <p className="text-primary font-bold text-xs uppercase tracking-[0.2em]">Authorized Access Only</p>
                    </div>

                    {error && (
                        <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold p-4 rounded-xl mb-6 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                            <span className="material-symbols-outlined text-sm">error</span>
                            {error}
                        </div>
                    )}

                    {success && (
                        <div className="bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-bold p-4 rounded-xl mb-6 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                            <span className="material-symbols-outlined text-sm">check_circle</span>
                            {success}
                        </div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest ml-1">Email Address</label>
                            <div className="relative group">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 group-focus-within:text-primary transition-colors">mail</span>
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        if (error) setError('');
                                        if (success) setSuccess('');
                                    }}
                                    className="w-full bg-black/50 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white placeholder-gray-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
                                    placeholder="admin@bistromoderne.com"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest ml-1">Password</label>
                            <div className="relative group">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-gray-500 group-focus-within:text-primary transition-colors">lock</span>
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    value={password}
                                    onChange={(e) => {
                                        setPassword(e.target.value);
                                        if (error) setError('');
                                    }}
                                    className="w-full bg-black/50 border border-white/10 rounded-2xl py-4 pl-12 pr-12 text-white placeholder-gray-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
                                    placeholder="••••••••"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-primary transition-colors cursor-pointer flex items-center justify-center p-1"
                                >
                                    <span className="material-symbols-outlined text-xl">
                                        {showPassword ? 'visibility' : 'visibility_off'}
                                    </span>
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between px-1">
                            <label className="flex items-center gap-2 cursor-pointer group">
                                <input
                                    type="checkbox"
                                    checked={rememberMe}
                                    onChange={(e) => setRememberMe(e.target.checked)}
                                    className="size-4 rounded border-white/10 bg-black/50 text-primary focus:ring-offset-dark focus:ring-primary cursor-pointer shrink-0"
                                />
                                <span className="text-xs text-gray-400 group-hover:text-white transition-colors">Remember Me</span>
                            </label>
                            <button
                                type="button"
                                onClick={handleForgotPassword}
                                className="text-xs text-primary font-bold hover:text-white transition-colors cursor-pointer"
                            >
                                Forgot Password?
                            </button>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-primary hover:bg-primary-light text-black font-black py-4 rounded-2xl shadow-[0_0_20px_rgba(212,175,55,0.2)] hover:shadow-[0_0_30px_rgba(212,175,55,0.4)] transition-all transform hover:-translate-y-1 disabled:opacity-50 disabled:translate-y-0 disabled:shadow-none uppercase tracking-widest text-sm cursor-pointer mt-4"
                        >
                            {loading ? (
                                <div className="flex items-center justify-center gap-2">
                                    <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>
                                    Processing...
                                </div>
                            ) : 'Sign In'}
                        </button>
                    </form>

                    <div className="mt-8 pt-8 border-t border-white/5 text-center">
                        <p className="text-[10px] text-gray-500 uppercase tracking-widest">
                            © {new Date().getFullYear()} {restaurantName} Management
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
