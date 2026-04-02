import { ShieldCheck, Info, Link2, Globe, Cpu } from 'lucide-react';

export interface TaxConfig {
    authority: 'FBR' | 'PRA' | 'NONE';
    posId: string;
    licenseKey: string;
    sandboxUrl: string;
    productionUrl: string;
    environment: 'sandbox' | 'production';
    ntn: string;
    strn: string;
    autoSync: boolean;
    applyGlobally?: boolean;
    applicableBranches?: string[];
    taxEnabled?: boolean;
    taxPercentage?: number;
}

interface Props {
    config: TaxConfig;
    onChange: (config: TaxConfig) => void;
}

export default function TaxComplianceSettings({ config, onChange }: Props) {
    const updateField = (field: keyof TaxConfig, value: any) => {
        onChange({ ...config, [field]: value });
    };

    return (
        <div className="space-y-8">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-subtle">
                <ShieldCheck className="text-primary size-6" />
                <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Compliance & Taxation (FBR/PRA)</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Authority Selection */}
                <div className="space-y-4">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Target Authority</label>
                    <div className="grid grid-cols-3 gap-3">
                        {(['NONE', 'FBR', 'PRA'] as const).map((auth) => (
                            <button
                                key={auth}
                                type="button"
                                onClick={() => updateField('authority', auth)}
                                className={`px-4 py-3 rounded-xl border font-black text-xs transition-all cursor-pointer ${config.authority === auth
                                    ? 'bg-primary text-black border-primary'
                                    : 'bg-surface-light text-text-muted border-border-subtle hover:border-primary/50'
                                    }`}
                            >
                                {auth === 'NONE' ? 'Disabled' : auth}
                            </button>
                        ))}
                    </div>
                    <p className="text-[9px] text-text-muted italic flex items-center gap-1">
                        <Info className="size-3" />
                        Select which tax authority to sync your orders with.
                    </p>
                </div>

                {/* Environment Mode */}
                <div className="space-y-4">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Environment Mode</label>
                    <div className="grid grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() => updateField('environment', 'sandbox')}
                            className={`px-4 py-3 rounded-xl border font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-2 ${config.environment === 'sandbox'
                                ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/50'
                                : 'bg-surface-light text-text-muted border-border-subtle hover:border-yellow-500/30'
                                }`}
                        >
                            <Cpu className="size-4" />
                            Sandbox (Test)
                        </button>
                        <button
                            type="button"
                            onClick={() => updateField('environment', 'production')}
                            className={`px-4 py-3 rounded-xl border font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-2 ${config.environment === 'production'
                                ? 'bg-green-500/10 text-green-500 border-green-500/50'
                                : 'bg-surface-light text-text-muted border-border-subtle hover:border-green-500/30'
                                }`}
                        >
                            <ShieldCheck className="size-4" />
                            Production (Live)
                        </button>
                    </div>
                </div>
            </div>

            {config.authority !== 'NONE' && (
                <div className="animate-in fade-in slide-in-from-top-4 duration-500 space-y-6 bg-surface-light/50 p-6 rounded-3xl border border-border-subtle border-dashed">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* POS ID */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">POS ID</label>
                            <input
                                type="text"
                                placeholder="Enter POS Registration ID"
                                value={config.posId || ''}
                                onChange={(e) => updateField('posId', e.target.value)}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>

                        {/* License Key */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">License Key / Bearer Token</label>
                            <input
                                type="password"
                                placeholder="Enter Authentication Secret"
                                value={config.licenseKey || ''}
                                onChange={(e) => updateField('licenseKey', e.target.value)}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>

                        {/* NTN */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Business NTN</label>
                            <input
                                type="text"
                                placeholder="e.g. 1234567-8"
                                value={config.ntn || ''}
                                onChange={(e) => updateField('ntn', e.target.value)}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>

                        {/* STRN */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Business STRN</label>
                            <input
                                type="text"
                                placeholder="Sales Tax Reg Number"
                                value={config.strn || ''}
                                onChange={(e) => updateField('strn', e.target.value)}
                                className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                            />
                        </div>
                    </div>

                    {/* URL Overrides */}
                    <div className="space-y-4 pt-4 border-t border-border-subtle">
                        <h3 className="text-xs font-black text-text-main uppercase tracking-widest flex items-center gap-2">
                            <Globe className="size-4 text-primary" />
                            API Endpoint Overrides
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 flex items-center gap-2">
                                    <Link2 className="size-3" /> Sandbox URL
                                </label>
                                <input
                                    type="text"
                                    value={config.sandboxUrl || ''}
                                    onChange={(e) => updateField('sandboxUrl', e.target.value)}
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-muted focus:text-text-main focus:border-primary outline-none transition-all font-medium text-xs"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 flex items-center gap-2">
                                    <Link2 className="size-3" /> Production URL
                                </label>
                                <input
                                    type="text"
                                    value={config.productionUrl || ''}
                                    onChange={(e) => updateField('productionUrl', e.target.value)}
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-muted focus:text-text-main focus:border-primary outline-none transition-all font-medium text-xs"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Test Button */}
                    <div className="pt-6 border-t border-border-subtle flex flex-col md:flex-row items-center gap-4">
                        <button
                            type="button"
                            onClick={async () => {
                                const url = config.environment === 'sandbox' ? config.sandboxUrl : config.productionUrl;
                                if (!url) {
                                    alert('Please provide a URL first.');
                                    return;
                                }
                                alert(`Testing connection to: ${url}\n\nNote: If this fails with a CORS error, you must use a proxy or Cloud Function to contact Authority servers from a browser.`);

                                try {
                                    const response = await fetch(url, {
                                        method: 'POST',
                                        headers: {
                                            'Content-Type': 'application/json',
                                            'Authorization': `Bearer ${config.licenseKey}`
                                        },
                                        body: JSON.stringify({ ping: true })
                                    });
                                    console.log('Test Response:', response);
                                    alert('Request sent. Check console for response details.');
                                } catch (err: any) {
                                    console.error('Test Error:', err);
                                    alert(`Connection Failed: ${err.message}\n\nSee browser console for details.`);
                                }
                            }}
                            className="w-full md:w-auto px-8 py-3 bg-primary text-black font-black uppercase tracking-widest rounded-2xl hover:scale-105 transition-all shadow-lg cursor-pointer shadow-primary/20"
                        >
                            Test Connection
                        </button>
                        <p className="text-[9px] text-text-muted max-w-md">
                            Verify if the authority server is reachable. **Sandbox** tests do not affect legality. <b>Production</b> tests should be avoided with dummy data.
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}
