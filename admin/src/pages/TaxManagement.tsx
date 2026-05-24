import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { doc, getDoc, setDoc, serverTimestamp, collection, getDocs, query, where, limit } from 'firebase/firestore';
import { Save, ShieldCheck, Info, AlertCircle, CheckCircle2, ChevronRight, Store, Percent, CheckSquare } from 'lucide-react';
import { useConfig } from '../context/ConfigContext';
import TaxComplianceSettings, { type TaxConfig } from '../components/settings/TaxComplianceSettings';
import type { Branch } from '../types/branch';
import { useNotificationStore } from '../store/useNotificationStore';
import { useAuth } from '../context/AuthContext';
import { useLocalServerStore } from '../store/useLocalServerStore';

const INITIAL_TAX_CONFIG: TaxConfig = {
    authority: 'NONE',
    posId: '',
    licenseKey: '',
    sandboxUrl: 'https://ims.pral.com.pk/ims/sandbox/api/Live/PostData',
    productionUrl: 'https://ims.pral.com.pk/ims/production/api/Live/PostData',
    environment: 'sandbox',
    ntn: '',
    strn: '',
    autoSync: false,
    applyGlobally: true,
    applicableBranches: [],
    taxEnabled: true,
    taxPercentage: 5
};

export default function TaxManagement() {
    const { features: globalFeatures } = useConfig();
    const { businessId, isFirebaseLegacy } = useAuth();
    const [features, setFeatures] = useState(globalFeatures);
    const [config, setConfig] = useState<TaxConfig>(INITIAL_TAX_CONFIG);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' | '' }>({ text: '', type: '' });

    useEffect(() => {
        setFeatures(globalFeatures);
    }, [globalFeatures]);



    useEffect(() => {
        const fetchInitialData = async () => {
            try {
                // Fetch config based on multi-tenant or legacy settings
                let taxConfigData = null;
                if (businessId && !isFirebaseLegacy) {
                    const q = query(
                        collection(db, 'restaurantSettings'),
                        where('businessId', '==', businessId),
                        limit(1)
                    );
                    const snap = await getDocs(q);
                    if (!snap.empty) {
                        taxConfigData = snap.docs[0].data().taxConfig;
                    }
                }
                
                if (!taxConfigData) {
                    const docSnap = await getDoc(doc(db, 'settings', 'restaurant'));
                    if (docSnap.exists()) {
                        taxConfigData = docSnap.data().taxConfig;
                    }
                }
                
                // Fetch branches
                const bSnap = await getDocs(collection(db, 'branches'));
                const branchesList = bSnap.docs.map(d => ({ id: d.id, ...d.data() } as Branch));
                setBranches(branchesList);

                if (taxConfigData) {
                    setConfig({
                        ...INITIAL_TAX_CONFIG,
                        ...taxConfigData
                    });
                }
            } catch (err: any) {
                useNotificationStore.getState().addNotification({
                    title: 'Error',
                    message: err.message || 'Failed to fetch tax settings',
                    type: 'error'
                });
            } finally {
                setLoading(false);
            }
        };
        fetchInitialData();
    }, [businessId, isFirebaseLegacy]);

    const handleSave = async () => {
        setSaving(true);
        setMessage({ text: '', type: '' });
        try {
            const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore.getState();

            // ⚡ LOCAL-FIRST: When Mongo mode is ON, write ONLY to local MongoDB
            if (isMongoLocalEnabled) {
                const docId = businessId || 'default';
                const now = new Date().toISOString();

                // 1. Tax Config → local restaurant_settings
                await fetch(`${localServerUrl}/api/restaurant_settings/${docId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: docId, businessId, taxConfig: config, updatedAt: now }),
                });

                // 2. Feature Toggle → local client_configs
                await fetch(`${localServerUrl}/api/client_configs/${docId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: docId, businessId, features: { ...features, taxIntegration: features.taxIntegration }, updatedAt: now }),
                });

                setMessage({ text: 'Tax settings saved to local server. Will sync to cloud automatically.', type: 'success' });
                setTimeout(() => setMessage({ text: '', type: '' }), 4000);
                return;
            }

            // ☁️ FIREBASE PATH
            // Resolve businessId using fallback businesses collection if context businessId is falsy
            let resolvedBusinessId = businessId;
            if (!resolvedBusinessId) {
                try {
                    const busSnap = await getDocs(collection(db, 'businesses'));
                    if (!busSnap.empty) {
                        resolvedBusinessId = busSnap.docs[0].id;
                    }
                } catch (err) {
                    console.error("Error querying businesses collection fallback:", err);
                }
            }

            const restaurantTaxData = {
                taxConfig: config,
                updatedAt: serverTimestamp()
            };

            if (resolvedBusinessId) {
                const q = query(
                    collection(db, 'restaurantSettings'),
                    where('businessId', '==', resolvedBusinessId),
                    limit(1)
                );
                const snap = await getDocs(q);
                let restaurantRef;
                if (!snap.empty) {
                    restaurantRef = doc(db, 'restaurantSettings', snap.docs[0].id);
                } else {
                    restaurantRef = doc(collection(db, 'restaurantSettings'));
                    await setDoc(restaurantRef, { businessId: resolvedBusinessId });
                }
                await setDoc(restaurantRef, restaurantTaxData, { merge: true });
            }
            // Always update legacy settings/restaurant
            await setDoc(doc(db, 'settings', 'restaurant'), restaurantTaxData, { merge: true });

            const clientConfigData = {
                features: {
                    ...features,
                    taxIntegration: features.taxIntegration
                },
                updatedAt: serverTimestamp()
            };

            if (resolvedBusinessId) {
                const q = query(
                    collection(db, 'clientConfigs'),
                    where('businessId', '==', resolvedBusinessId),
                    limit(1)
                );
                const snap = await getDocs(q);
                let configRef;
                if (!snap.empty) {
                    configRef = doc(db, 'clientConfigs', snap.docs[0].id);
                } else {
                    configRef = doc(collection(db, 'clientConfigs'));
                    await setDoc(configRef, { businessId: resolvedBusinessId });
                }
                await setDoc(configRef, clientConfigData, { merge: true });
            }
            // Always update legacy settings/config
            await setDoc(doc(db, 'settings', 'config'), clientConfigData, { merge: true });

            setMessage({ text: 'Tax compliance configuration and feature settings saved!', type: 'success' });
            setTimeout(() => setMessage({ text: '', type: '' }), 4000);
        } catch (err) {
            setMessage({ text: 'Failed to save configuration. Please check your connection.', type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="max-w-full mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500 pb-10">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-surface/30 p-4 rounded-2xl border border-white/5 shadow-sm">
                <div>
                    <h1 className="text-xl md:text-2xl font-black text-text-main tracking-tighter uppercase flex items-center gap-2">
                        <ShieldCheck className="text-primary size-6 md:size-7" />
                        Tax Compliance Portal
                    </h1>
                    <p className="text-[10px] text-text-muted mt-0.5 font-bold uppercase tracking-[0.15em] opacity-40">Federal & Provincial Authority Sync</p>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto">
                    {message.text && (
                        <div className={`px-4 py-2 rounded-xl border flex items-center gap-2 animate-in slide-in-from-right-4 duration-500 ${message.type === 'success'
                            ? 'bg-green-500/10 border-green-500/20 text-green-500'
                            : 'bg-red-500/10 border-red-500/20 text-red-500'
                            }`}>
                            {message.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                            <span className="text-[9px] font-black uppercase tracking-widest">{message.text}</span>
                        </div>
                    )}
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex-1 md:flex-none px-6 py-2.5 bg-primary text-black font-black uppercase text-[10px] tracking-widest rounded-xl hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-primary/10 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                    >
                        {saving ? (
                            <div className="size-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                        ) : (
                            <Save size={16} />
                        )}
                        {saving ? 'Syncing...' : 'Save Settings'}
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Status Column */}
                <div className="lg:col-span-4 space-y-6">
                    <div className="bg-surface border border-border-subtle rounded-2xl p-6 shadow-sm relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-[0.03] pointer-events-none">
                            <ShieldCheck size={120} />
                        </div>
                        <div className="space-y-5 relative z-10">
                            <div className="flex items-center justify-between pb-3 border-b border-white/5">
                                <div className="space-y-0.5">
                                    <h3 className="text-[10px] font-black text-text-main uppercase tracking-widest">Portal Access</h3>
                                    <p className="text-[8px] text-text-muted font-bold uppercase tracking-widest opacity-40">System Integration</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={features.taxIntegration}
                                        onChange={(e) => setFeatures({ ...features, taxIntegration: e.target.checked })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-10 h-5 bg-surface-light border border-border-subtle rounded-full peer peer-checked:after:translate-x-[20px] peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary peer-checked:border-primary shadow-inner"></div>
                                </label>
                            </div>

                            <div className={`p-3.5 rounded-xl border transition-all duration-500 ${features.taxIntegration
                                ? 'bg-green-500/5 border-green-500/10'
                                : 'bg-red-500/5 border-red-500/10 grayscale'
                                }`}>
                                <div className="flex items-center gap-2.5 mb-2">
                                    <div className={`size-6 rounded-lg flex items-center justify-center ${features.taxIntegration ? 'bg-green-500/20 text-green-500' : 'bg-red-500/20 text-red-500'}`}>
                                        <ShieldCheck size={14} />
                                    </div>
                                    <span className="text-[9px] font-black uppercase tracking-widest">
                                        {features.taxIntegration ? 'Compliance Active' : 'Portal Offline'}
                                    </span>
                                </div>
                                <p className="text-[9px] text-text-muted font-medium leading-relaxed uppercase tracking-wider opacity-70">
                                    {features.taxIntegration
                                        ? 'Orders are reporting in real-time to Authority servers.'
                                        : 'Master toggle is OFF. No data will be reported.'}
                                </p>
                            </div>

                            {features.taxIntegration && (
                                <div className="p-3 bg-primary/5 rounded-xl border border-primary/10 border-dashed animate-in fade-in zoom-in duration-500">
                                    <div className="flex items-center gap-2 mb-1">
                                        <div className="size-1 bg-primary rounded-full animate-pulse"></div>
                                        <span className="text-[8px] font-black text-primary uppercase tracking-[0.2em]">Authority: {config.authority}</span>
                                    </div>
                                    <p className="text-[8px] text-primary/60 font-medium uppercase tracking-widest leading-normal">Compliance Protocol Active</p>
                                </div>
                            )}

                            {features.taxIntegration && (
                                <div className="flex items-center justify-between pt-4 border-t border-white/5">
                                    <div className="space-y-0.5">
                                        <h3 className="text-[10px] font-black text-text-main uppercase tracking-tight">Auto-Sync</h3>
                                        <p className="text-[8px] text-text-muted font-bold uppercase tracking-widest opacity-40 italic">Submit on Completion</p>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={config.autoSync}
                                            onChange={(e) => setConfig({ ...config, autoSync: e.target.checked })}
                                            className="sr-only peer"
                                        />
                                        <div className="w-8 h-4 bg-surface-light border border-border-subtle rounded-full peer peer-checked:after:translate-x-[16px] peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary/80 peer-checked:border-primary/50 shadow-inner"></div>
                                    </label>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="p-6 rounded-2xl bg-dark/30 border border-border-subtle flex flex-col gap-4">
                        <div className="flex items-center gap-2.5">
                            <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                                <Info size={16} />
                            </div>
                            <h3 className="font-black text-text-main uppercase tracking-widest text-[10px]">Portal Links</h3>
                        </div>
                        <div className="grid grid-cols-1 gap-1.5">
                            <a href="https://e.fbr.gov.pk" target="_blank" className="p-2.5 bg-surface-light hover:bg-surface-lighter border border-border-subtle rounded-xl text-[8px] font-black uppercase text-text-muted hover:text-primary transition-all flex items-center justify-between group">
                                FBR Iris Portal <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform" />
                            </a>
                            <a href="https://e.pra.punjab.gov.pk" target="_blank" className="p-2.5 bg-surface-light hover:bg-surface-lighter border border-border-subtle rounded-xl text-[8px] font-black uppercase text-text-muted hover:text-primary transition-all flex items-center justify-between group">
                                PRA e-Portal <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform" />
                            </a>
                        </div>
                    </div>
                </div>

                {/* Configuration Column */}
                <div className="lg:col-span-8 flex flex-col">
                    <div className={`relative group overflow-hidden rounded-2xl border border-border-subtle bg-surface p-6 md:p-8 shadow-sm transition-all duration-700 ${!features.taxIntegration ? 'opacity-30 pointer-events-none grayscale' : ''}`}>
                        <div className="relative z-10">
                            <div className="mb-6 pb-4 border-b border-white/5">
                                <h2 className="text-sm md:text-base font-black text-text-main uppercase tracking-tight">Basic Tax Setup</h2>
                                <p className="text-[10px] text-text-muted font-medium mt-1 leading-relaxed opacity-50 uppercase tracking-widest">
                                    Configure invoice tax percentages and features.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 bg-surface-light/30 p-5 rounded-2xl border border-border-subtle">
                                <div className="space-y-4">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Primary Tax (%)</label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                                            <Percent className="text-primary size-4" />
                                        </div>
                                        <input
                                            type="number"
                                            value={config.taxPercentage ?? 0}
                                            onChange={(e) => setConfig({ ...config, taxPercentage: parseFloat(e.target.value) || 0 })}
                                            className="w-full bg-surface border border-border-subtle rounded-xl py-3 pl-11 pr-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                        />
                                    </div>
                                    <label className="flex items-center gap-3 cursor-pointer pt-2">
                                        <div className="relative inline-flex items-center">
                                            <input
                                                type="checkbox"
                                                checked={config.taxEnabled}
                                                onChange={(e) => setConfig({ ...config, taxEnabled: e.target.checked })}
                                                className="sr-only peer"
                                            />
                                            <div className="w-9 h-5 bg-surface border border-border-subtle rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary shadow-inner"></div>
                                        </div>
                                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Apply Tax on Orders</span>
                                    </label>
                                </div>

                                <div className="space-y-4">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 border-b border-border-subtle pb-2 block mb-3">Branch Application Strategy</label>
                                    
                                    <div className="flex bg-surface rounded-xl p-1 border border-border-subtle">
                                        <button
                                            autoFocus={false}
                                            type="button"
                                            onClick={() => setConfig({ ...config, applyGlobally: true })}
                                            className={`flex-1 py-2 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all ${
                                                config.applyGlobally ? 'bg-primary text-black shadow-sm' : 'text-text-muted hover:text-text-main'
                                            }`}
                                        >
                                            All Branches
                                        </button>
                                        <button
                                            autoFocus={false}
                                            type="button"
                                            onClick={() => setConfig({ ...config, applyGlobally: false })}
                                            className={`flex-1 py-2 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all ${
                                                !config.applyGlobally ? 'bg-primary text-black shadow-sm' : 'text-text-muted hover:text-text-main'
                                            }`}
                                        >
                                            Specific Branches
                                        </button>
                                    </div>

                                    {!config.applyGlobally && (
                                        <div className="mt-4 space-y-2 max-h-40 overflow-y-auto pr-2 custom-scrollbar">
                                            {branches.map(branch => {
                                                const isSelected = config.applicableBranches?.includes(branch.id);
                                                return (
                                                    <label key={branch.id} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${isSelected ? 'bg-primary/5 border-primary/30' : 'bg-surface hover:bg-surface-lighter border-border-subtle'}`}>
                                                        <div className={`size-4 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-primary border-primary text-black' : 'border-text-muted/30'}`}>
                                                            {isSelected && <CheckSquare size={12} />}
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <Store size={12} className={isSelected ? 'text-primary' : 'text-text-muted'} />
                                                            <span className={`text-[10px] font-bold uppercase tracking-widest ${isSelected ? 'text-text-main' : 'text-text-muted'}`}>
                                                                {branch.name}
                                                            </span>
                                                        </div>
                                                        <input
                                                            type="checkbox"
                                                            checked={isSelected}
                                                            onChange={(e) => {
                                                                const newBranches = e.target.checked 
                                                                    ? [...(config.applicableBranches || []), branch.id]
                                                                    : (config.applicableBranches || []).filter(id => id !== branch.id);
                                                                setConfig({ ...config, applicableBranches: newBranches });
                                                            }}
                                                            className="sr-only"
                                                        />
                                                    </label>
                                                );
                                            })}
                                            {branches.length === 0 && (
                                                <p className="text-[10px] text-text-muted italic">No branches found.</p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="mb-6 pb-4 border-b border-white/5 pt-4">
                                <h2 className="text-sm md:text-base font-black text-text-main uppercase tracking-tight">Authority Integration</h2>
                                <p className="text-[10px] text-text-muted font-medium mt-1 leading-relaxed opacity-50 uppercase tracking-widest">
                                    Configure REST APIs, tokens and reporting logic for the selected branches.
                                </p>
                            </div>

                            <TaxComplianceSettings
                                config={config}
                                onChange={(newVal) => setConfig(newVal)}
                            />
                        </div>
                    </div>

                    {/* Support Grid - More compact */}
                    <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 transition-opacity duration-700 ${!features.taxIntegration ? 'opacity-30 pointer-events-none' : ''}`}>
                        <div className="p-5 rounded-2xl bg-dark/20 border border-border-subtle flex flex-col gap-3">
                            <div className="flex items-center gap-2">
                                <div className="size-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                                    <Info size={14} />
                                </div>
                                <h3 className="font-black text-text-main uppercase tracking-widest text-[9px]">Prerequisites</h3>
                            </div>
                            <ul className="space-y-2">
                                {[
                                    'Registered POS ID from Authority',
                                    'Valid NTN and STRN certificates',
                                    'API Security Bearer Token'
                                ].map((item, i) => (
                                    <li key={i} className="flex items-center gap-2 text-[8px] text-text-muted font-bold uppercase tracking-widest">
                                        <div className="size-1 bg-primary/50 rounded-full"></div>
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="p-5 rounded-2xl bg-dark/20 border border-border-subtle flex flex-col gap-3">
                            <div className="flex items-center gap-2">
                                <div className="size-7 rounded-lg bg-yellow-500/10 flex items-center justify-center text-yellow-500">
                                    <AlertCircle size={14} />
                                </div>
                                <h3 className="font-black text-text-main uppercase tracking-widest text-[9px]">Security</h3>
                            </div>
                            <p className="text-[8px] text-text-muted font-bold uppercase tracking-widest leading-relaxed opacity-60">
                                Tokens are encrypted. Techdine does not modify reported data.
                            </p>
                            <div className="mt-auto border-t border-white/5 pt-2">
                                <span className="text-[7px] font-black text-primary/40 uppercase tracking-[0.2em]">Compliance v2.4</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
