import React, { useState, useEffect } from 'react';
import {
    Plus,
    Trash2,
    XCircle,
    Loader2,
    Upload,
    LayoutDashboard,
    Monitor,
    ChefHat,
    Globe,
    Truck,
    Target,
    Zap,
    Youtube,
    Link as LinkIcon
} from 'lucide-react';
import { softwareService, Software } from '../services/softwareService';
import { Button } from '../components/shared/Button';
import { Badge } from '../components/shared/Badge';

const ICON_OPTIONS = [
    { name: 'Admin Dashboard', icon: LayoutDashboard, value: 'LayoutDashboard' },
    { name: 'POS Terminal', icon: Monitor, value: 'Monitor' },
    { name: 'Kitchen Display', icon: ChefHat, value: 'ChefHat' },
    { name: 'Website', icon: Globe, value: 'Globe' },
    { name: 'Logistics', icon: Truck, value: 'Truck' },
    { name: 'Inventory', icon: Target, value: 'Target' },
    { name: 'Automation', icon: Zap, value: 'Zap' },
];

const Softwares: React.FC = () => {
    const [softwares, setSoftwares] = useState<Software[]>([]);
    const [loading, setLoading] = useState(true);
    const [isAdding, setIsAdding] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);
    const [uploading, setUploading] = useState(false);

    // Form State
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        usdPrice: 0,
        pkrPrice: 0,
        features: '',
        icon: 'LayoutDashboard',
        imageUrl: '',
        externalLink: '',
        youtubeUrl: '',
        metaTitle: '',
        metaDescription: '',
        order: 0,
        isActive: true
    });

    useEffect(() => {
        loadSoftwares();
    }, []);

    const loadSoftwares = async () => {
        setLoading(true);
        try {
            const data = await softwareService.getAllSoftwares();
            setSoftwares(data);
        } catch (err) {
            console.error('Error loading softwares:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        try {
            const tempId = formData.name.toLowerCase().replace(/\s+/g, '-') || 'temp';
            const url = await softwareService.uploadSoftwareImage(tempId, file);
            setFormData(prev => ({ ...prev, imageUrl: url }));
        } catch (err) {
            console.error('Upload failed:', err);
            alert('Image upload failed');
        } finally {
            setUploading(false);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        setActionLoading(true);
        try {
            await softwareService.createSoftware({
                name: formData.name,
                description: formData.description,
                prices: {
                    USD: formData.usdPrice,
                    PKR: formData.pkrPrice
                },
                features: formData.features.split(',').map(f => f.trim()).filter(Boolean),
                icon: formData.icon,
                imageUrl: formData.imageUrl,
                externalLink: formData.externalLink,
                youtubeUrl: formData.youtubeUrl,
                metaTitle: formData.metaTitle,
                metaDescription: formData.metaDescription,
                order: formData.order,
                isActive: formData.isActive
            });
            await loadSoftwares();
            setIsAdding(false);
            resetForm();
        } catch (err) {
            console.error('Error creating software:', err);
            alert('Failed to create software');
        } finally {
            setActionLoading(false);
        }
    };

    const resetForm = () => {
        setFormData({
            name: '',
            description: '',
            usdPrice: 0,
            pkrPrice: 0,
            features: '',
            icon: 'LayoutDashboard',
            imageUrl: '',
            externalLink: '',
            youtubeUrl: '',
            metaTitle: '',
            metaDescription: '',
            order: 0,
            isActive: true
        });
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this software from marketplace?')) return;
        try {
            await softwareService.deleteSoftware(id);
            await loadSoftwares();
        } catch (err) {
            console.error('Delete failed:', err);
        }
    };

    const toggleStatus = async (id: string, current: boolean) => {
        try {
            await softwareService.updateSoftware(id, { isActive: !current });
            await loadSoftwares();
        } catch (err) {
            console.error('Update failed:', err);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Marketplace Softwares</h1>
                    <p className="text-gray-500 mt-1">Manage software modules available for purchase in the customer portal.</p>
                </div>
                <Button
                    onClick={() => setIsAdding(!isAdding)}
                    variant={isAdding ? 'outline' : 'primary'}
                    leftIcon={isAdding ? <XCircle size={18} /> : <Plus size={18} />}
                >
                    {isAdding ? 'Cancel' : 'Add Software'}
                </Button>
            </div>

            {isAdding && (
                <div className="bg-surface border border-white/5 rounded-3xl p-8 max-w-5xl animate-in fade-in slide-in-from-top-4 duration-300">
                    <form onSubmit={handleCreate} className="space-y-8">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                            {/* Column 1: Core Info */}
                            <div className="space-y-6">
                                <h3 className="text-sm font-black uppercase tracking-[0.2em] text-primary">Core Configuration</h3>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Software Name</label>
                                    <input
                                        required
                                        value={formData.name}
                                        onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                        placeholder="e.g. AI Kitchen Display"
                                        className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Price (USD)</label>
                                        <input
                                            type="number"
                                            required
                                            value={formData.usdPrice}
                                            onChange={e => setFormData(prev => ({ ...prev, usdPrice: Number(e.target.value) }))}
                                            className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Price (PKR)</label>
                                        <input
                                            type="number"
                                            required
                                            value={formData.pkrPrice}
                                            onChange={e => setFormData(prev => ({ ...prev, pkrPrice: Number(e.target.value) }))}
                                            className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Marketplace Icon</label>
                                    <div className="flex flex-wrap gap-2">
                                        {ICON_OPTIONS.map(opt => (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => setFormData(prev => ({ ...prev, icon: opt.value }))}
                                                className={`p-3 rounded-xl border transition-all ${formData.icon === opt.value
                                                    ? 'bg-primary text-black border-primary'
                                                    : 'bg-dark border-white/5 text-gray-500 hover:text-white'
                                                    }`}
                                            >
                                                <opt.icon size={20} />
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Column 2: Media & Links */}
                            <div className="space-y-6">
                                <h3 className="text-sm font-black uppercase tracking-[0.2em] text-primary">Media & Connectivity</h3>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Landing Page URL</label>
                                    <input
                                        value={formData.externalLink}
                                        onChange={e => setFormData(prev => ({ ...prev, externalLink: e.target.value }))}
                                        placeholder="https://techdine.io/pos-demo"
                                        className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">YouTube Demo Link</label>
                                    <input
                                        value={formData.youtubeUrl}
                                        onChange={e => setFormData(prev => ({ ...prev, youtubeUrl: e.target.value }))}
                                        placeholder="https://youtube.com/watch?v=..."
                                        className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Banner Image</label>
                                    <div className="relative group/upload h-24 bg-dark border-2 border-dashed border-white/5 rounded-2xl flex flex-col items-center justify-center p-4 transition-all hover:border-primary/30">
                                        {formData.imageUrl ? (
                                            <div className="relative w-full h-full">
                                                <img src={formData.imageUrl} alt="preview" className="w-full h-full object-contain rounded-lg" />
                                                <button
                                                    type="button"
                                                    onClick={() => setFormData(prev => ({ ...prev, imageUrl: '' }))}
                                                    className="absolute -top-2 -right-2 p-1 bg-red-500 rounded-full"
                                                >
                                                    <XCircle size={14} />
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                {uploading ? (
                                                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                                ) : (
                                                    <>
                                                        <Upload className="text-gray-500 mb-2" size={20} />
                                                        <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Upload Banner</span>
                                                    </>
                                                )}
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleImageUpload}
                                                    className="absolute inset-0 opacity-0 cursor-pointer"
                                                />
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Column 3: SEO Optimization */}
                            <div className="space-y-6">
                                <h3 className="text-sm font-black uppercase tracking-[0.2em] text-primary">SEO Optimization</h3>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Meta Title</label>
                                    <input
                                        value={formData.metaTitle}
                                        onChange={e => setFormData(prev => ({ ...prev, metaTitle: e.target.value }))}
                                        placeholder="Max 60 characters..."
                                        className="w-full h-12 bg-dark border border-white/5 rounded-xl px-4 outline-none focus:border-primary/30"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Meta Description</label>
                                    <textarea
                                        value={formData.metaDescription}
                                        onChange={e => setFormData(prev => ({ ...prev, metaDescription: e.target.value }))}
                                        placeholder="Max 160 characters for search rankings..."
                                        className="w-full h-24 bg-dark border border-white/5 rounded-xl p-4 outline-none focus:border-primary/30 resize-none text-xs"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4 border-t border-white/5">
                            <div className="space-y-2">
                                <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Marketing Description</label>
                                <textarea
                                    required
                                    value={formData.description}
                                    onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                    placeholder="The main pitch for the customer marketplace..."
                                    className="w-full h-24 bg-dark border border-white/5 rounded-xl p-4 outline-none focus:border-primary/30 resize-none text-sm"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-bold uppercase tracking-widest text-gray-500 ml-1">Bullet Features (comma separated)</label>
                                <textarea
                                    value={formData.features}
                                    onChange={e => setFormData(prev => ({ ...prev, features: e.target.value }))}
                                    placeholder="Cloud Sync, Real-time Alerts, Multi-branch Support, Thermal Engine..."
                                    className="w-full h-24 bg-dark border border-white/5 rounded-xl p-4 outline-none focus:border-primary/30 resize-none text-sm"
                                />
                            </div>
                        </div>

                        <Button type="submit" className="w-full h-14" disabled={actionLoading || uploading}>
                            {actionLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Launch Module to Marketplace'}
                        </Button>
                    </form>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {softwares.map((sw) => {
                    const IconComp = ICON_OPTIONS.find(o => o.value === sw.icon)?.icon || LayoutDashboard;
                    return (
                        <div key={sw.id} className="bg-surface border border-white/5 rounded-[2.5rem] overflow-hidden flex flex-col group hover:border-primary/20 transition-all">
                            {sw.imageUrl && (
                                <div className="h-40 w-full overflow-hidden bg-dark">
                                    <img src={sw.imageUrl} alt={sw.name} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" />
                                </div>
                            )}
                            <div className="p-8 space-y-6 flex-1 flex flex-col">
                                <div className="flex justify-between items-start">
                                    <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary border border-primary/20">
                                        <IconComp size={24} />
                                    </div>
                                    <Badge variant={sw.isActive ? 'success' : 'neutral'}>
                                        {sw.isActive ? 'Published' : 'Draft'}
                                    </Badge>
                                </div>

                                <div>
                                    <h3 className="text-2xl font-bold tracking-tight">{sw.name}</h3>
                                    <div className="mt-2 flex items-center gap-3">
                                        <div className="text-xl font-bold tracking-tight text-white">$ {sw.prices.USD}</div>
                                        <div className="text-sm font-bold text-gray-500">₨ {sw.prices.PKR.toLocaleString()}</div>
                                        <div className="flex items-center gap-2 ml-auto">
                                            {sw.youtubeUrl && (
                                                <div className="p-1.5 bg-red-500/10 text-red-500 rounded-lg">
                                                    <Youtube size={14} />
                                                </div>
                                            )}
                                            {sw.externalLink && (
                                                <div className="p-1.5 bg-blue-500/10 text-blue-500 rounded-lg">
                                                    <LinkIcon size={14} />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <p className="text-sm text-gray-400 leading-relaxed line-clamp-2">{sw.description}</p>

                                <div className="flex flex-wrap gap-2">
                                    {sw.features.slice(0, 3).map((f, i) => (
                                        <span key={i} className="text-[10px] font-bold uppercase tracking-widest px-2 py-1 bg-white/5 rounded-lg text-gray-500 border border-white/5">
                                            {f}
                                        </span>
                                    ))}
                                </div>

                                <div className="pt-6 border-t border-white/5 mt-auto flex items-center justify-between">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="text-gray-500 hover:text-white"
                                        onClick={() => toggleStatus(sw.id, sw.isActive)}
                                    >
                                        {sw.isActive ? 'Unpublish' : 'Publish'}
                                    </Button>
                                    <button
                                        onClick={() => handleDelete(sw.id)}
                                        className="p-2 text-red-500/40 hover:text-red-500 transition-colors"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default Softwares;
