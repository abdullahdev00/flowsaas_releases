import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { verifyPasswordResetCode, confirmPasswordReset, getAuth } from 'firebase/auth';
import { initializeApp, getApps } from 'firebase/app';
import { auth, firebaseConfig } from '../firebase';
import { Lock, Eye, EyeOff, CheckCircle2, AlertTriangle, ArrowLeft, ShieldCheck } from 'lucide-react';

export default function ResetPassword() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const mode = searchParams.get('mode');
    const oobCode = searchParams.get('oobCode');
    const urlApiKey = searchParams.get('apiKey');

    // Helper to get the correct auth instance
    const getTargetAuth = () => {
        if (urlApiKey && urlApiKey !== firebaseConfig.apiKey) {
            console.log("🛠️ Using URL API Key for verification...");
            const tempAppName = `temp-reset-${urlApiKey}`;
            const existingApp = getApps().find(a => a.name === tempAppName);
            const app = existingApp || initializeApp({ ...firebaseConfig, apiKey: urlApiKey }, tempAppName);
            return getAuth(app);
        }
        return auth;
    };

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [status, setStatus] = useState<'verifying' | 'input' | 'success' | 'error'>('verifying');
    const [error, setError] = useState('');
    const [email, setEmail] = useState('');
    const [isUpdating, setIsUpdating] = useState(false);

    const hasVerified = useRef(false);

    useEffect(() => {
        if (hasVerified.current) return;

        if (mode === 'resetPassword' && oobCode) {
            hasVerified.current = true;
            const targetAuth = getTargetAuth();
            verifyPasswordResetCode(targetAuth, oobCode)
                .then((userEmail) => {
                    setEmail(userEmail);
                    setStatus('input');
                })
                .catch((err) => {
                    setStatus('error');
                    if (err.code === 'auth/invalid-action-code') {
                        setError('The reset link is invalid, expired, or has already been used.');
                    } else if (err.code === 'auth/expired-action-code') {
                        setError('The reset link has expired. Please request a new one.');
                    } else {
                        setError(`Security Error: ${err.code}`);
                    }
                });
        } else if (!mode || !oobCode) {
            setStatus('error');
            setError('Missing security token. Please request a new link.');
        }
    }, [mode, oobCode]);

    const handleReset = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (newPassword.length < 6) {
            setError('Password must be at least 6 characters long.');
            return;
        }

        if (newPassword !== confirmPassword) {
            setError('Passwords do not match. Please verify.');
            return;
        }

        setIsUpdating(true);
        try {
            if (oobCode) {
                const targetAuth = getTargetAuth();
                await confirmPasswordReset(targetAuth, oobCode, newPassword);
                setStatus('success');
            }
        } catch (err: any) {
            if (err.code === 'auth/weak-password') {
                setError('The password is too weak.');
            } else if (err.code === 'auth/expired-action-code') {
                setError('Session expired. Please request a new link.');
                setStatus('error');
            } else {
                setError(err.message || 'Failed to update password.');
            }
        } finally {
            setIsUpdating(false);
        }
    };

    return (
        <div className="min-h-screen bg-surface flex items-center justify-center p-6 relative overflow-hidden font-display selection:bg-primary/20">
            {/* Ambient Background Effects */}
            <div className="absolute top-0 right-0 size-[500px] bg-primary/10 blur-[130px] -mr-48 -mt-48 rounded-full"></div>
            <div className="absolute bottom-0 left-0 size-[500px] bg-primary/10 blur-[130px] -ml-48 -mb-48 rounded-full"></div>

            <div className="relative z-10 w-full max-w-[460px] bg-surface-light rounded-[3.5rem] shadow-2xl p-12 md:p-14">
                <div className="flex flex-col items-center w-full">
                    {/* Brand Header */}
                    <div className="mb-12 text-center">
                        <span className="text-[10px] font-black tracking-[0.5em] text-text-muted uppercase mb-4 block leading-none opacity-50">Techdine Security</span>
                        <h1 className="text-4xl font-black text-text-main tracking-tighter uppercase leading-none">Access Console</h1>
                        <div className="h-1.5 w-12 bg-primary rounded-full mx-auto mt-5 shadow-sm shadow-primary/40"></div>
                    </div>

                    {/* Dynamic Status Icon */}
                    <div className={`size-28 rounded-[2.75rem] flex items-center justify-center mb-12 shadow-inner transition-all duration-1000 ${status === 'success' ? 'bg-success/10 text-success' :
                            status === 'error' ? 'bg-danger/10 text-danger' :
                                'bg-primary/10 text-primary animate-pulse'
                        }`}>
                        {status === 'success' ? <CheckCircle2 size={56} strokeWidth={2} /> :
                            status === 'error' ? <AlertTriangle size={56} strokeWidth={2} /> :
                                <Lock size={56} strokeWidth={2} />}
                    </div>

                    {status === 'verifying' && (
                        <div className="flex flex-col items-center gap-6">
                            <div className="size-10 border-[3px] border-primary/20 border-t-primary rounded-full animate-spin"></div>
                            <p className="text-[11px] font-black text-text-muted uppercase tracking-[0.25em] opacity-80">Synchronizing Vault...</p>
                        </div>
                    )}

                    {status === 'input' && (
                        <div className="w-full animate-in fade-in slide-in-from-bottom-6 duration-700">
                            <p className="text-text-body text-sm mb-12 font-medium leading-relaxed text-center">
                                Identity confirmed for <br />
                                <span className="text-primary font-black font-mono break-all text-[15px] underline decoration-primary/20 underline-offset-4">{email}</span>
                            </p>

                            <form onSubmit={handleReset} className="w-full space-y-7">
                                <div className="space-y-2.5">
                                    <label className="text-[11px] font-black text-text-muted uppercase tracking-widest ml-5 leading-none">New Entry Key</label>
                                    <div className="relative">
                                        <input
                                            type={showPassword ? 'text' : 'password'}
                                            value={newPassword}
                                            onChange={(e) => setNewPassword(e.target.value)}
                                            placeholder="Min 6 characters"
                                            className="w-full bg-surface-lighter border-none px-7 py-5 rounded-[2rem] text-text-main font-bold text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all placeholder:text-text-muted/30 shadow-sm"
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-7 top-1/2 -translate-y-1/2 text-text-muted hover:text-primary transition-colors cursor-pointer p-1"
                                        >
                                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2.5">
                                    <label className="text-[11px] font-black text-text-muted uppercase tracking-widest ml-5 leading-none">Verify Key</label>
                                    <div className="relative">
                                        <input
                                            type={showConfirmPassword ? 'text' : 'password'}
                                            value={confirmPassword}
                                            onChange={(e) => setConfirmPassword(e.target.value)}
                                            placeholder="Confirm password"
                                            className="w-full bg-surface-lighter border-none px-7 py-5 rounded-[2rem] text-text-main font-bold text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all placeholder:text-text-muted/30 shadow-sm"
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                            className="absolute right-7 top-1/2 -translate-y-1/2 text-text-muted hover:text-primary transition-colors cursor-pointer p-1"
                                        >
                                            {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>
                                </div>

                                {error && (
                                    <div className="px-6 py-4 bg-danger/5 border border-danger/10 rounded-3xl animate-in shake duration-500">
                                        <p className="text-[11px] text-danger font-black uppercase tracking-widest text-center leading-normal">{error}</p>
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    disabled={isUpdating}
                                    className="w-full py-6 bg-primary hover:primary-light text-dark font-black uppercase text-xs tracking-[0.3em] rounded-[2rem] transition-all shadow-lg shadow-primary/25 active:scale-[0.97] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-3 mt-4"
                                >
                                    {isUpdating ? (
                                        <div className="size-5 border-[3px] border-dark/10 border-t-dark rounded-full animate-spin"></div>
                                    ) : (
                                        'Update Credentials'
                                    )}
                                </button>
                            </form>
                        </div>
                    )}

                    {status === 'success' && (
                        <div className="w-full animate-in fade-in zoom-in-95 duration-700 text-center">
                            <h2 className="text-3xl font-black text-text-main tracking-tighter uppercase mb-4">Access Granted</h2>
                            <p className="text-text-body text-sm mb-14 leading-relaxed font-medium">Your account security has been synchronized. Access to the terminal is now authorized.</p>
                            <button
                                onClick={() => navigate('/login')}
                                className="w-full py-6 bg-primary text-dark font-black uppercase text-xs tracking-[0.3em] rounded-[2.2rem] hover:opacity-90 transition-all shadow-xl shadow-primary/20 active:scale-95 flex items-center justify-center gap-3 cursor-pointer"
                            >
                                <ArrowLeft size={20} strokeWidth={2.5} />
                                Back to Console
                            </button>
                        </div>
                    )}

                    {status === 'error' && (
                        <div className="w-full animate-in fade-in slide-in-from-bottom-8 duration-700 text-center">
                            <h2 className="text-3xl font-black text-danger tracking-tighter uppercase mb-4 leading-none">Link Invalid</h2>
                            <p className="text-text-muted text-sm mb-14 leading-relaxed font-medium uppercase tracking-tight opacity-70 px-4">{error}</p>
                            <button
                                onClick={() => navigate('/login')}
                                className="w-full py-6 bg-primary text-dark font-black uppercase text-xs tracking-[0.3em] rounded-[2.2rem] hover:opacity-90 transition-all shadow-xl shadow-primary/20 active:scale-95 cursor-pointer"
                            >
                                Request New Protocol
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Footer Authentication Shield */}
            <div className="absolute bottom-12 left-1/2 -translate-x-1/2 flex items-center gap-4 text-text-muted/30 select-none">
                <ShieldCheck size={20} strokeWidth={1.5} />
                <span className="text-[10px] font-black uppercase tracking-[0.6em]">End-to-End Encrypted Verification</span>
            </div>
        </div>
    );
}
