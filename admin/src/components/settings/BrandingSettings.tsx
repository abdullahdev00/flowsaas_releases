import React, { useState } from 'react';
import { Palette, Check, Upload, Image as ImageIcon, Trash2, RefreshCw } from 'lucide-react';

export interface BrandingConfig {
    primaryColor: string;
    logoUrl?: string;
    logoBase64?: string;
    socials?: {
        facebook?: string;
        instagram?: string;
        tiktok?: string;
        youtube?: string;
    };
    googleMapUrl?: string;
}

interface BrandingSettingsProps {
    branding: BrandingConfig;
    onChange: (branding: BrandingConfig) => void;
}

const PRESET_COLORS = [
    { name: 'Royal Gold', color: '#D4AF37' },
    { name: 'Sky Blue', color: '#0ea5e9' },
    { name: 'Emerald', color: '#10b981' },
    { name: 'Violet', color: '#8b5cf6' },
    { name: 'Crimson', color: '#ef4444' },
    { name: 'Sunset', color: '#f59e0b' },
    { name: 'Modern Dark', color: '#334155' },
    { name: 'Soft Rose', color: '#fb7185' },
    { name: 'Indigo', color: '#6366f1' },
    { name: 'Mint', color: '#4ade80' },
];

export default function BrandingSettings({ branding, onChange }: BrandingSettingsProps) {
    const [isUploading, setIsUploading] = useState(false);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            alert('Please select a valid image file (PNG, JPG, WEBP)');
            return;
        }

        setIsUploading(true);

        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const maxWidth = 300; // Optimal size for 80mm thermal printers & clear rendering
                let width = img.width;
                let height = img.height;

                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }

                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(img, 0, 0, width, height);
                    const resizedBase64 = canvas.toDataURL('image/png', 0.9);
                    onChange({ ...branding, logoBase64: resizedBase64 });
                } else {
                    onChange({ ...branding, logoBase64: event.target?.result as string });
                }
                setIsUploading(false);
            };
            img.onerror = () => {
                setIsUploading(false);
                alert('Failed to process image file');
            };
            img.src = event.target?.result as string;
        };
        reader.onerror = () => setIsUploading(false);
        reader.readAsDataURL(file);
    };

    const handleRemoveLogo = () => {
        const updated = { ...branding };
        delete updated.logoBase64;
        onChange(updated);
    };

    return (
        <div className="space-y-10">
            {/* Header */}
            <div className="flex items-center justify-between mb-8 pb-4 border-b border-border-subtle">
                <div className="flex items-center gap-3">
                    <Palette className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">System Theme & Branding</h2>
                </div>
                <div
                    className="px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest border border-primary/20 bg-primary/5 text-primary"
                >
                    Real-time Preview
                </div>
            </div>

            {/* Restaurant Receipt & App Logo Upload */}
            <div className="space-y-4">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Restaurant Logo (For Thermal Receipts & App)</label>
                <div className="p-6 bg-surface-light border border-border-subtle rounded-[2rem] flex flex-col md:flex-row items-center gap-6">
                    {/* Logo Preview Box */}
                    <div className="relative size-32 rounded-2xl border-2 border-dashed border-border-subtle bg-surface flex flex-col items-center justify-center overflow-hidden shrink-0 group">
                        {branding.logoBase64 ? (
                            <>
                                <img
                                    src={branding.logoBase64}
                                    alt="Restaurant Logo"
                                    className="w-full h-full object-contain p-2"
                                />
                                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                    <button
                                        onClick={handleRemoveLogo}
                                        type="button"
                                        className="p-2 bg-red-500 text-white rounded-xl hover:bg-red-600 transition-all cursor-pointer shadow-lg"
                                        title="Remove Logo"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div className="flex flex-col items-center gap-2 text-text-muted">
                                <ImageIcon size={28} className="opacity-40" />
                                <span className="text-[9px] font-black uppercase tracking-wider">No Logo Set</span>
                            </div>
                        )}
                    </div>

                    {/* Upload Controls */}
                    <div className="flex-1 space-y-3">
                        <div>
                            <h4 className="text-xs font-black text-text-main uppercase tracking-tight">Upload Receipt Logo (Base64)</h4>
                            <p className="text-[9px] text-text-muted font-medium leading-relaxed mt-0.5">
                                Upload your logo for thermal receipts. Images are automatically optimized (300px max width) for crisp black & white printing and instant offline performance without cloud storage.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <label className={`px-5 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer active:scale-95 shadow-md ${
                                isUploading ? 'bg-primary/20 text-primary cursor-wait' : 'bg-primary text-black hover:bg-primary-light shadow-primary/20'
                            }`}>
                                {isUploading ? <RefreshCw className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                                {isUploading ? 'Processing...' : (branding.logoBase64 ? 'Change Logo' : 'Upload Logo')}
                                <input
                                    type="file"
                                    accept="image/png, image/jpeg, image/webp"
                                    onChange={handleFileChange}
                                    disabled={isUploading}
                                    className="hidden"
                                />
                            </label>

                            {branding.logoBase64 && (
                                <button
                                    onClick={handleRemoveLogo}
                                    type="button"
                                    className="px-4 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-wider text-red-500 hover:bg-red-500/10 border border-red-500/20 transition-all cursor-pointer flex items-center gap-1.5"
                                >
                                    <Trash2 size={13} />
                                    Remove Logo
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                {/* Left: Presets & Custom Picker */}
                <div className="lg:col-span-12 xl:col-span-7 space-y-8">
                    <div className="space-y-4">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Theme Presets</label>
                        <div className="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-10 xl:grid-cols-5 gap-3">
                            {PRESET_COLORS.map((preset) => (
                                <button
                                    key={preset.color}
                                    onClick={() => onChange({ ...branding, primaryColor: preset.color })}
                                    title={preset.name}
                                    className={`group relative size-11 rounded-2xl transition-all hover:scale-110 cursor-pointer overflow-hidden border-2 ${branding.primaryColor.toLowerCase() === preset.color.toLowerCase() ? 'border-text-main shadow-xl scale-110 z-10' : 'border-transparent'
                                        }`}
                                    style={{ backgroundColor: preset.color }}
                                >
                                    {branding.primaryColor.toLowerCase() === preset.color.toLowerCase() && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-black/10">
                                            <Check className="size-5 text-white stroke-[4px]" />
                                        </div>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Custom Picker Box */}
                    <div className="space-y-4 p-6 bg-surface-light border border-border-subtle rounded-[2rem]">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Custom Brand Color</label>
                        <div className="flex items-center gap-6">
                            <div className="relative group">
                                <div
                                    className="size-20 rounded-[2rem] shadow-2xl shadow-black/10 transition-transform group-hover:scale-105 border-4 border-surface overflow-hidden"
                                    style={{ backgroundColor: branding.primaryColor }}
                                >
                                    <input
                                        type="color"
                                        value={branding.primaryColor}
                                        onChange={(e) => onChange({ ...branding, primaryColor: e.target.value })}
                                        className="absolute inset-0 w-[200%] h-[200%] -translate-x-1/4 -translate-y-1/4 cursor-pointer opacity-0"
                                    />
                                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Palette className="text-white size-8" />
                                    </div>
                                </div>
                                <span className="absolute -bottom-2 -right-2 size-8 bg-surface border border-border-subtle rounded-xl flex items-center justify-center shadow-lg pointer-events-none">
                                    <Palette className="size-4 text-primary" />
                                </span>
                            </div>

                            <div className="flex-1 space-y-3">
                                <div className="space-y-1">
                                    <h4 className="text-xs font-black text-text-main uppercase tracking-tight">HEX Configuration</h4>
                                    <p className="text-[9px] text-text-muted font-medium">Fine-tune your brand color for the entire dashboard.</p>
                                </div>
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={branding.primaryColor.toUpperCase()}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (/^#[0-9A-F]{0,7}$/i.test(val)) {
                                                onChange({ ...branding, primaryColor: val });
                                            }
                                        }}
                                        className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 pl-4 pr-12 text-sm font-black text-text-main uppercase tracking-[0.2em] outline-none focus:border-primary transition-all"
                                    />
                                    <div className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-1 bg-surface rounded-lg border border-border-subtle text-[8px] font-black text-text-muted">HEX</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right: Preview engine */}
                <div className="lg:col-span-12 xl:col-span-5 space-y-6">
                    <div className="bg-surface border border-border-subtle rounded-[2rem] p-6 shadow-2xl relative overflow-hidden group h-full flex flex-col justify-between">
                        <div className="absolute top-0 right-0 p-24 bg-primary/5 rounded-full blur-3xl opacity-50 pointer-events-none"></div>

                        <div className="space-y-6 relative z-10">
                            <div className="flex items-center justify-between">
                                <h4 className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em]">Visual Mockup</h4>
                                <div className="flex gap-1.5">
                                    <div className="size-2 rounded-full bg-red-500/20" />
                                    <div className="size-2 rounded-full bg-yellow-500/20" />
                                    <div className="size-2 rounded-full bg-green-500/20" />
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="h-12 w-full bg-surface-light border border-border-subtle rounded-2xl flex items-center px-4 gap-3">
                                    <div className="size-3 rounded-full" style={{ backgroundColor: branding.primaryColor }} />
                                    <div className="h-2 w-24 bg-border-subtle rounded-full" />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div
                                        className="h-24 rounded-2xl flex flex-col justify-end p-3 transition-colors"
                                        style={{ backgroundColor: `${branding.primaryColor}15`, border: `1px solid ${branding.primaryColor}30` }}
                                    >
                                        <div className="h-1.5 w-10 bg-text-muted opacity-30 rounded-full mb-2" />
                                        <div className="h-3 w-16 rounded-full" style={{ backgroundColor: branding.primaryColor }} />
                                    </div>
                                    <div className="h-24 bg-surface-light border border-border-subtle rounded-2xl p-3 flex flex-col justify-end">
                                        <div className="h-1.5 w-12 bg-border-subtle rounded-full mb-2" />
                                        <div className="h-3 w-10 bg-border-subtle rounded-full" />
                                    </div>
                                </div>
                            </div>

                            <div
                                className="w-full py-4 rounded-2xl flex items-center justify-center gap-2 text-white font-black uppercase text-[10px] tracking-widest shadow-xl opacity-80 cursor-default"
                                style={{
                                    backgroundColor: branding.primaryColor,
                                    boxShadow: `0 10px 30px -10px ${branding.primaryColor}80`
                                }}
                            >
                                <Check className="size-4" />
                                Theme Identity
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            {/* Social Links & Maps */}
            <div className="space-y-4">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Online Presence</label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4 p-6 bg-surface-light border border-border-subtle rounded-[2rem]">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1 tracking-widest">Social Media Links</label>
                        <div className="space-y-4">
                            <div className="space-y-1">
                                <label className="text-[9px] font-black text-text-muted uppercase tracking-tight pl-1">Facebook</label>
                                <input
                                    type="text"
                                    value={branding.socials?.facebook || ''}
                                    onChange={(e) => onChange({ ...branding, socials: { ...branding.socials, facebook: e.target.value } })}
                                    placeholder="https://facebook.com/yourpage"
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-xs font-bold text-text-main outline-none focus:border-primary transition-all"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[9px] font-black text-text-muted uppercase tracking-tight pl-1">Instagram</label>
                                <input
                                    type="text"
                                    value={branding.socials?.instagram || ''}
                                    onChange={(e) => onChange({ ...branding, socials: { ...branding.socials, instagram: e.target.value } })}
                                    placeholder="https://instagram.com/yourprofile"
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-xs font-bold text-text-main outline-none focus:border-primary transition-all"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[9px] font-black text-text-muted uppercase tracking-tight pl-1">TikTok</label>
                                <input
                                    type="text"
                                    value={branding.socials?.tiktok || ''}
                                    onChange={(e) => onChange({ ...branding, socials: { ...branding.socials, tiktok: e.target.value } })}
                                    placeholder="https://tiktok.com/@yourprofile"
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-xs font-bold text-text-main outline-none focus:border-primary transition-all"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[9px] font-black text-text-muted uppercase tracking-tight pl-1">YouTube</label>
                                <input
                                    type="text"
                                    value={branding.socials?.youtube || ''}
                                    onChange={(e) => onChange({ ...branding, socials: { ...branding.socials, youtube: e.target.value } })}
                                    placeholder="https://youtube.com/@yourchannel"
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-xs font-bold text-text-main outline-none focus:border-primary transition-all"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4 p-6 bg-surface-light border border-border-subtle rounded-[2rem]">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Google Maps Location</label>
                        <div className="space-y-4">
                            <div className="space-y-1">
                                <label className="text-[9px] font-black text-text-muted uppercase tracking-tight pl-1">Share Link (Shortened)</label>
                                <input
                                    type="text"
                                    value={branding.googleMapUrl || ''}
                                    onChange={(e) => onChange({ ...branding, googleMapUrl: e.target.value })}
                                    placeholder="https://maps.app.goo.gl/..."
                                    className="w-full bg-surface-lighter border border-border-subtle rounded-xl py-3 px-4 text-xs font-bold text-text-main outline-none focus:border-primary transition-all"
                                />
                            </div>
                            <div className="p-4 bg-primary/5 rounded-2xl border border-primary/10">
                                <p className="text-[10px] text-primary leading-relaxed font-medium"> This link will be used for "Visit Us" buttons and your restaurant's location on the customer menu website.</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

