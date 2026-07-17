import React, { useState, useEffect } from 'react';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth, db, dynamicEnv } from '../firebase';
import { doc, getDoc, getDocFromServer } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { localVault } from '../utils/encryption';
import { ShieldCheck, AlertCircle, CheckCircle, Mail, Lock, Eye, EyeOff, XCircle } from 'lucide-react';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [emailError, setEmailError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [formError, setFormError] = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [restaurantName, setRestaurantName] = useState(dynamicEnv.appTitle || 'Management');
    const navigate = useNavigate();

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const docSnap = await getDoc(doc(db, 'settings', 'restaurant'));
                if (docSnap.exists()) {
                    setRestaurantName(docSnap.data().restaurantName || dynamicEnv.appTitle || 'Management');
                }
            } catch (err) {
                console.error("Failed to fetch settings:", err);
            }
        };
        fetchSettings();
    }, []);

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
                return { field: 'email', message: 'Invalid email format. Please check again.' };
            case 'auth/user-not-found':
                return { field: 'email', message: 'No account found with this email.' };
            case 'auth/wrong-password':
                return { field: 'password', message: 'Incorrect password. Please try again.' };
            case 'auth/too-many-requests':
                return { field: 'form', message: 'Too many failed attempts. Access temporarily blocked for security.' };
            case 'auth/user-disabled':
                return { field: 'email', message: 'This account has been disabled. Please contact support.' };
            case 'auth/invalid-credential':
                // Keeping it general for security but in English
                return { field: 'form', message: 'Invalid email or password. Please check your credentials.' };
            case 'auth/internal-error':
                return { field: 'form', message: 'Server error. Please try again later.' };
            case 'auth/network-request-failed':
                return { field: 'form', message: 'Network error. Please check your internet connection.' };
            default:
                return { field: 'form', message: error.message || 'Login failed. Please try again.' };
        }
    };

    const handleForgotPassword = async () => {
        if (!email) {
            setEmailError('Please enter your email address first.');
            return;
        }

        setEmailError('');
        setPasswordError('');
        setFormError('');
        setSuccess('');
        setLoading(true);

        try {
            await sendPasswordResetEmail(auth, email);
            setSuccess('Security reset link sent to your email.');
        } catch (err: any) {
            console.error(err);
            const { message } = getFriendlyErrorMessage(err);
            setFormError(message);
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setEmailError('');
        setPasswordError('');
        setFormError('');
        setSuccess('');
        setLoading(true);

        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            // Force refresh token to get latest claims
            const idTokenResult = await user.getIdTokenResult(true);

            let adminDoc;
            try {
                adminDoc = await getDocFromServer(doc(db, 'admins', user.email!));
            } catch (e) {
                console.warn('[Login] Failed to fetch admin doc from server, trying cache:', e);
                adminDoc = await getDoc(doc(db, 'admins', user.email!));
            }

            if (!adminDoc.exists()) {
                try {
                    adminDoc = await getDocFromServer(doc(db, 'admins', user.email!.toLowerCase()));
                } catch (e) {
                    console.warn('[Login] Failed to fetch lowercase admin doc from server, trying cache:', e);
                    adminDoc = await getDoc(doc(db, 'admins', user.email!.toLowerCase()));
                }
            }

            if (!idTokenResult.claims.admin && !adminDoc.exists()) {
                await auth.signOut();
                setFormError('Access Denied: You are not authorized as an admin.');
                setLoading(false);
                return;
            }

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
            const { field, message } = getFriendlyErrorMessage(err);
            if (field === 'email') setEmailError(message);
            else if (field === 'password') setPasswordError(message);
            else setFormError(message);
        } finally {
            setLoading(false);
        }
    };

    const handleDeactivate = async () => {
        if (window.confirm('Are you sure you want to DEACTIVATE this device? This will remove all restaurant settings and require new activation.')) {
            const success = await (window as any).electronAPI.clearClientConfig();
            if (success) {
                window.location.reload();
            } else {
                alert('Failed to clear device configuration.');
            }
        }
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center bg-dark relative overflow-hidden">
            <div className="absolute top-[-10%] left-[-10%] size-[500px] bg-primary/10 rounded-full blur-[120px]"></div>
            <div className="absolute bottom-[-10%] right-[-10%] size-[500px] bg-primary/5 rounded-full blur-[100px]"></div>

            <div className="w-full max-w-md p-8 relative z-10">
                <div className="bg-surface/80 backdrop-blur-xl border border-border-subtle rounded-3xl p-8 shadow-2xl">
                    <div className="text-center mb-10">
                        <div className="size-16 bg-primary rounded-2xl mx-auto flex items-center justify-center shadow-[0_0_30px_rgba(var(--primary),0.3)] mb-6">
                            <ShieldCheck className="text-black text-3xl font-bold" size={32} />
                        </div>
                        <h1 className="text-3xl font-black text-text-main uppercase tracking-widest mb-2">Login</h1>
                        <p className="text-primary font-bold text-xs uppercase tracking-[0.2em]">Authorized Access Only</p>
                    </div>

                    {formError && (
                        <div className="bg-red-500/10 border border-red-500/20 text-red-500 text-[10px] font-bold p-4 rounded-xl mb-6 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                            <AlertCircle size={16} />
                            {formError}
                        </div>
                    )}

                    {success && (
                        <div className="bg-green-500/10 border border-green-500/20 text-green-500 text-[10px] font-bold p-4 rounded-xl mb-6 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                            <CheckCircle size={16} />
                            {success}
                        </div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Email Address</label>
                            <div className="relative group">
                                <Mail className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${emailError ? 'text-red-500' : 'text-text-muted group-focus-within:text-primary'}`} size={20} />
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        setEmailError('');
                                        setFormError('');
                                    }}
                                    className={`w-full bg-dark/50 border rounded-2xl py-4 pl-12 pr-4 text-text-main placeholder-text-muted/60 focus:ring-1 outline-none transition-all ${emailError ? 'border-red-500/50 focus:ring-red-500 focus:border-red-500' : 'border-border-subtle focus:ring-primary focus:border-primary'}`}
                                    placeholder="admin@example.com"
                                />
                            </div>
                            {emailError && (
                                <p className="text-[10px] text-red-500 font-bold mt-1 ml-1 animate-in slide-in-from-top-1">
                                    {emailError}
                                </p>
                            )}
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-text-muted uppercase tracking-widest ml-1">Password</label>
                            <div className="relative group">
                                <Lock className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${passwordError ? 'text-red-500' : 'text-text-muted group-focus-within:text-primary'}`} size={20} />
                                <input
                                    type={showPassword ? "text" : "password"}
                                    required
                                    value={password}
                                    onChange={(e) => {
                                        setPassword(e.target.value);
                                        setPasswordError('');
                                        setFormError('');
                                    }}
                                    className={`w-full bg-dark/50 border rounded-2xl py-4 pl-12 pr-12 text-text-main placeholder-text-muted/60 focus:ring-1 outline-none transition-all ${passwordError ? 'border-red-500/50 focus:ring-red-500 focus:border-red-500' : 'border-border-subtle focus:ring-primary focus:border-primary'}`}
                                    placeholder="••••••••"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted hover:text-primary transition-colors cursor-pointer"
                                >
                                    {showPassword ? <Eye size={20} /> : <EyeOff size={20} />}
                                </button>
                            </div>
                            {passwordError && (
                                <p className="text-[10px] text-red-500 font-bold mt-1 ml-1 animate-in slide-in-from-top-1">
                                    {passwordError}
                                </p>
                            )}
                        </div>

                        <div className="flex items-center justify-between px-1">
                            <label className="flex items-center gap-2 cursor-pointer group text-white">
                                <input
                                    type="checkbox"
                                    checked={rememberMe}
                                    onChange={(e) => setRememberMe(e.target.checked)}
                                    className="size-4 rounded border-border-subtle bg-dark/50 text-primary focus:ring-offset-dark focus:ring-primary cursor-pointer shrink-0"
                                />
                                <span className="text-xs text-text-muted group-hover:text-text-main transition-colors">Remember Me</span>
                            </label>
                            <button
                                type="button"
                                onClick={handleForgotPassword}
                                className="text-xs text-primary font-bold hover:text-text-main transition-colors cursor-pointer"
                            >
                                Forgot Password?
                            </button>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-primary hover:bg-primary-dark text-black font-black py-4 rounded-2xl shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-1 disabled:opacity-50 disabled:translate-y-0 disabled:shadow-none uppercase tracking-widest text-sm cursor-pointer mt-4"
                        >
                            {loading ? (
                                <div className="flex items-center justify-center gap-2">
                                    <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>
                                    Processing...
                                </div>
                            ) : 'Sign In'}
                        </button>

                        {(window as any).isElectron && (
                            <button
                                type="button"
                                onClick={handleDeactivate}
                                className="w-full mt-2 py-3 text-[9px] font-black text-red-500/50 hover:text-red-500 uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 group cursor-pointer border border-transparent hover:border-red-500/10 rounded-xl"
                            >
                                <XCircle size={12} className="opacity-50 group-hover:opacity-100" />
                                Deactivate This Device
                            </button>
                        )}
                    </form>

                    <div className="mt-8 pt-8 border-t border-border-subtle text-center">
                        <p className="text-[10px] text-text-muted uppercase tracking-widest">
                            © {new Date().getFullYear()} {restaurantName} Management
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
