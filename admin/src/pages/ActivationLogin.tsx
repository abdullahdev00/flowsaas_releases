import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { KeyRound, Mail, Lock, Loader2, MonitorSmartphone, Eye, EyeOff } from 'lucide-react';

const ActivationLogin = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [step, setStep] = useState<'login' | 'select'>('login');
    const [availableClients, setAvailableClients] = useState<any[]>([]);
    const [selectedClientId, setSelectedClientId] = useState<string>('');
    const [showPassword, setShowPassword] = useState(false);

    const handleActivation = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email || !password) {
            setError('Please enter both email and password.');
            return;
        }

        setLoading(true);
        setError('');

        try {
            // 1. Login to Central Techdine Server
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            // 2. Fetch the client's configuration from the database
            const q = query(collection(db, 'clients'), where('userId', '==', user.uid));
            const querySnapshot = await getDocs(q);

            if (querySnapshot.empty) {
                throw new Error("No client profile found for your account. Please contact support.");
            }

            const clients = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setAvailableClients(clients);

            if (clients.length === 1) {
                setSelectedClientId(clients[0].id);
                // We'll still go to selection step for clarity or just auto-activate
                // Let's go to step 'select' so they can see what they are activating
                setStep('select');
            } else {
                setStep('select');
            }
        } catch (err: any) {
            console.error("Activation Error:", err);
            setError(err.message || 'Activation failed. Please check your credentials.');
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmActivation = async () => {
        const clientData = availableClients.find(c => c.id === selectedClientId);
        if (!clientData) {
            setError('Please select a store to activate.');
            return;
        }

        setLoading(true);
        try {
            const fullConfig = {
                firebaseConfig: clientData.firebaseConfig,
                ...(clientData.appConfig || {})
            };

            const success = await (window as any).electronAPI.setClientConfig(fullConfig);
            if (success) {
                window.location.reload();
            } else {
                throw new Error("Failed to save configuration.");
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-950 p-4 font-sans selection:bg-primary/30">
            {/* Background abstract blobs for premium feel */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/20 blur-[120px] rounded-full mix-blend-screen" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-blue-500/20 blur-[100px] rounded-full mix-blend-screen" />
            </div>

            <div className="w-full max-w-md relative z-10">
                <div className="bg-gray-900 border border-gray-800 rounded-3xl p-8 shadow-2xl backdrop-blur-xl">
                    <div className="flex flex-col items-center mb-8">
                        <div className="w-16 h-16 bg-primary/10 text-primary flex items-center justify-center rounded-2xl mb-4 border border-primary/20">
                            <KeyRound size={32} />
                        </div>
                        <h1 className="text-2xl font-bold text-white tracking-wide">Machine Activation</h1>
                        <p className="text-gray-400 text-sm mt-2 text-center">
                            Enter your credentials to link this POS machine to your restaurant.
                        </p>
                    </div>

                    {error && (
                        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-2xl">
                            <p className="text-red-400 text-sm text-center font-medium">{error}</p>
                        </div>
                    )}

                    {step === 'login' ? (
                        <form onSubmit={handleActivation} className="space-y-4">
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider pl-1">Email</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                        <Mail size={18} className="text-gray-500" />
                                    </div>
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="w-full bg-gray-950/50 border border-gray-800 text-white text-sm rounded-2xl focus:ring-2 focus:ring-primary/50 focus:border-primary block w-full pl-11 p-3.5 transition-all outline-none"
                                        placeholder="admin@restaurant.com"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider pl-1">Password</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                        <Lock size={18} className="text-gray-500" />
                                    </div>
                                    <input
                                        type={showPassword ? "text" : "password"}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="w-full bg-gray-950/50 border border-gray-800 text-white text-sm rounded-2xl focus:ring-2 focus:ring-primary/50 focus:border-primary block w-full pl-11 pr-12 p-3.5 transition-all outline-none"
                                        placeholder="••••••••"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-500 hover:text-primary transition-colors cursor-pointer"
                                    >
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full mt-6 bg-primary text-primary-foreground font-semibold rounded-2xl px-4 py-4 transition-all hover:bg-primary/90 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="animate-spin" size={20} />
                                        <span>Signing in...</span>
                                    </>
                                ) : (
                                    <>
                                        <KeyRound size={20} />
                                        <span>Verify Account</span>
                                    </>
                                )}
                            </button>
                        </form>
                    ) : (
                        <div className="space-y-6">
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider pl-1 font-mono">Select store to link</label>
                                <div className="space-y-2 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                                    {availableClients.map((client) => (
                                        <div
                                            key={client.id}
                                            onClick={() => setSelectedClientId(client.id)}
                                            className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-center justify-between group ${selectedClientId === client.id
                                                ? 'bg-primary/10 border-primary shadow-[0_0_20px_rgba(var(--primary-rgb),0.1)]'
                                                : 'bg-gray-950/50 border-gray-800 hover:border-gray-700'
                                                }`}
                                        >
                                            <div>
                                                <p className={`text-sm font-bold ${selectedClientId === client.id ? 'text-primary' : 'text-white'}`}>
                                                    {(client.appConfig?.appTitle || client.name).toUpperCase()}
                                                </p>
                                                <p className="text-[10px] text-gray-500 font-mono mt-0.5">{client.id}</p>
                                            </div>
                                            {selectedClientId === client.id && (
                                                <div className="w-5 h-5 bg-primary rounded-full flex items-center justify-center text-primary-foreground">
                                                    <Loader2 size={12} className="animate-pulse" />
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="flex flex-col gap-3">
                                <button
                                    onClick={handleConfirmActivation}
                                    disabled={loading || !selectedClientId}
                                    className="w-full bg-primary text-primary-foreground font-semibold rounded-2xl px-4 py-4 transition-all hover:bg-primary/90 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2 shadow-lg shadow-primary/20"
                                >
                                    {loading ? (
                                        <Loader2 className="animate-spin" size={20} />
                                    ) : (
                                        <>
                                            <MonitorSmartphone size={20} />
                                            <span>Activate Project</span>
                                        </>
                                    )}
                                </button>
                                <button
                                    onClick={() => setStep('login')}
                                    className="text-xs text-gray-500 hover:text-gray-300 font-medium uppercase tracking-widest text-center py-2"
                                >
                                    Back to Login
                                </button>
                            </div>
                        </div>
                    )}

                    <p className="text-center text-xs text-gray-500 mt-8">
                        Powered by Techdine Central Ecosystem
                    </p>
                </div>
            </div>
        </div>
    );
};

export default ActivationLogin;
