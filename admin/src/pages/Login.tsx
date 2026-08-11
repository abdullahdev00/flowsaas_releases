import React, { useState, useEffect, useRef } from 'react';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth, db, dynamicEnv } from '../firebase';
import { doc, getDoc, getDocFromServer } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { localVault } from '../utils/encryption';
import { ShieldCheck, AlertCircle, CheckCircle, Mail, Lock, Eye, EyeOff, FolderKey, Database, X, Upload, Code, Trash2 } from 'lucide-react';
import { saveCustomConfigPayload, getStoredCustomConfig, clearStoredCustomConfig, type FirebaseCustomConfig } from '../utils/customDbVault';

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
    const [activeCustomDb, setActiveCustomDb] = useState<FirebaseCustomConfig | null>(() => getStoredCustomConfig());
    const [showConfigModal, setShowConfigModal] = useState(false);
    const [pastedText, setPastedText] = useState('');
    const fileInputRef = React.useRef<HTMLInputElement | null>(null);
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

    const handleConfigFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setFormError('');
        setSuccess('');

        const reader = new FileReader();
        reader.onload = (evt) => {
            const content = evt.target?.result as string;
            if (!content) return;

            const res = saveCustomConfigPayload(content);
            if (res.success && res.config) {
                setActiveCustomDb(res.config);
                setShowConfigModal(false);
                setSuccess(`Custom Database loaded (${res.config.projectId})! Reloading application...`);
                setTimeout(() => {
                    window.location.reload();
                }, 1200);
            } else {
                setFormError(`Config Upload Failed: ${res.message}`);
            }
        };
        reader.onerror = () => {
            setFormError('Failed to read selected config file.');
        };
        reader.readAsText(file);
    };

    const handleApplyPastedConfig = () => {
        if (!pastedText.trim()) {
            setFormError('Please enter or paste your encrypted DB config text.');
            return;
        }

        setFormError('');
        setSuccess('');

        const res = saveCustomConfigPayload(pastedText);
        if (res.success && res.config) {
            setActiveCustomDb(res.config);
            setShowConfigModal(false);
            setSuccess(`Custom Database loaded (${res.config.projectId})! Reloading application...`);
            setTimeout(() => {
                window.location.reload();
            }, 1200);
        } else {
            setFormError(`Config Application Failed: ${res.message}`);
        }
    };

    const secretClickCount = useRef(0);
    const secretClickTimer = useRef<any>(null);

    const handleCopyrightClick = () => {
        secretClickCount.current += 1;
        if (secretClickTimer.current) {
            clearTimeout(secretClickTimer.current);
        }

        if (secretClickCount.current >= 3) {
            secretClickCount.current = 0;
            setShowConfigModal(true);
        } else {
            secretClickTimer.current = setTimeout(() => {
                secretClickCount.current = 0;
            }, 1500);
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
                    </form>

                    {/* Hidden file input for Option A */}
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,.techdine,.txt"
                        onChange={handleConfigFileSelect}
                        className="hidden"
                    />

                    {/* Secret Trigger Footer (3-Click on Copyright or Discrete ? Icon) */}
                    <div className="mt-8 pt-6 border-t border-border-subtle flex items-center justify-between text-center select-none">
                        <p
                            onClick={handleCopyrightClick}
                            className="flex-1 text-[10px] text-text-muted/60 hover:text-text-muted uppercase tracking-widest cursor-pointer transition-colors"
                            title="Triple-click for Database Setup"
                        >
                            © {new Date().getFullYear()} {restaurantName} Management
                            {activeCustomDb && (
                                <span className="inline-block size-1.5 rounded-full bg-amber-400 ml-2 animate-pulse" title={`Custom DB Active (${activeCustomDb.projectId})`}></span>
                            )}
                        </p>
                        <button
                            type="button"
                            onClick={() => setShowConfigModal(true)}
                            className="p-1 text-text-muted/30 hover:text-primary transition-colors cursor-pointer text-[10px] font-bold"
                            title="DB Config"
                        >
                            ?
                        </button>
                    </div>
                </div>
            </div>

            {/* Custom Database Config Modal (Dual Option: File Upload + Paste Text) */}
            {showConfigModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-dark/80 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="relative w-full max-w-md bg-surface-dark border border-border-subtle/80 rounded-3xl overflow-hidden shadow-2xl p-6 space-y-6">
                        {/* Header */}
                        <div className="flex items-center justify-between border-b border-border-subtle/40 pb-4">
                            <div className="flex items-center gap-3">
                                <div className="size-10 bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-center text-primary">
                                    <FolderKey className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase text-white tracking-wider">Custom Database Setup</h3>
                                    <p className="text-[10px] text-text-muted font-mono">Legacy Dedicated Firebase Config</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowConfigModal(false)}
                                className="size-8 rounded-full bg-surface-lighter hover:bg-surface flex items-center justify-center text-text-muted hover:text-white transition-colors cursor-pointer border border-border-subtle"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Active DB Status */}
                        {activeCustomDb && (
                            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-between">
                                <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
                                    <Database size={14} />
                                    <span>Active: {activeCustomDb.projectId}</span>
                                </div>
                                <button
                                    onClick={() => {
                                        clearStoredCustomConfig();
                                        setActiveCustomDb(null);
                                        setShowConfigModal(false);
                                        setSuccess('Custom DB removed. Reset to Default Multi-Tenant DB. Reloading...');
                                        setTimeout(() => window.location.reload(), 1200);
                                    }}
                                    className="px-2.5 py-1 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg text-[9px] font-black uppercase tracking-wider border border-red-500/30 flex items-center gap-1 transition-all cursor-pointer"
                                >
                                    <Trash2 size={10} />
                                    <span>Remove</span>
                                </button>
                            </div>
                        )}

                        {/* Option A: Upload File */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase text-text-muted tracking-widest flex items-center gap-1.5">
                                <Upload size={12} className="text-primary" />
                                <span>Option A: Upload Config File (.techdine / .json)</span>
                            </label>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full py-3.5 px-4 bg-surface-lighter hover:bg-surface border border-border-subtle hover:border-primary/50 rounded-2xl transition-all flex items-center justify-center gap-3 cursor-pointer group"
                            >
                                <FolderKey size={18} className="text-primary group-hover:scale-110 transition-transform" />
                                <span className="text-xs font-bold uppercase tracking-wider text-text-main">
                                    Choose Config File
                                </span>
                            </button>
                        </div>

                        {/* Divider */}
                        <div className="flex items-center gap-3">
                            <div className="flex-1 h-px bg-border-subtle/50"></div>
                            <span className="text-[9px] font-black uppercase text-text-muted tracking-widest">OR</span>
                            <div className="flex-1 h-px bg-border-subtle/50"></div>
                        </div>

                        {/* Option B: Paste Encrypted Key / Text */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase text-text-muted tracking-widest flex items-center gap-1.5">
                                <Code size={12} className="text-primary" />
                                <span>Option B: Paste Encrypted Key / Text</span>
                            </label>
                            <textarea
                                value={pastedText}
                                onChange={(e) => setPastedText(e.target.value)}
                                rows={3}
                                placeholder="Paste encrypted AES text string (e.g. U2FsdGVkX1...)"
                                className="w-full bg-dark/60 border border-border-subtle rounded-2xl p-3 text-xs font-mono text-text-main placeholder-text-muted/40 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all resize-none"
                            />
                            <button
                                type="button"
                                onClick={handleApplyPastedConfig}
                                disabled={!pastedText.trim()}
                                className="w-full py-3 bg-primary text-black font-black text-xs uppercase tracking-widest rounded-2xl hover:bg-primary/90 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-primary/10"
                            >
                                <Database size={14} />
                                <span>Apply Key & Connect DB</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
