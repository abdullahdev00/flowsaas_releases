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
    Link as LinkIcon,
    Smartphone,
    Server,
    Check,
    AlertCircle,
    RefreshCw,
    UploadCloud,
    FileText
} from 'lucide-react';
import { ref, getMetadata, uploadBytesResumable } from 'firebase/storage';
import { db, storage } from '../firebase/config';
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore';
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

    // Build Upload States
    const [apkMeta, setApkMeta] = useState<{ size: string; updatedAt: string; exists: boolean }>({ size: 'Loading...', updatedAt: 'Loading...', exists: false });
    const [exeMeta, setExeMeta] = useState<{ size: string; updatedAt: string; exists: boolean }>({ size: 'Loading...', updatedAt: 'Loading...', exists: false });
    const [metaLoading, setMetaLoading] = useState(true);

    const [apkFile, setApkFile] = useState<File | null>(null);
    const [exeFile, setExeFile] = useState<File | null>(null);

    const [apkProgress, setApkProgress] = useState(0);
    const [exeProgress, setExeProgress] = useState(0);

    const [apkUploadState, setApkUploadState] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
    const [exeUploadState, setExeUploadState] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');

    const [apkError, setApkError] = useState<string | null>(null);
    const [exeError, setExeError] = useState<string | null>(null);

    // Drag and Drop States
    const [apkDragActive, setApkDragActive] = useState(false);
    const [exeDragActive, setExeDragActive] = useState(false);

    // Custom Cloud Links (Google Drive / GitHub Releases)
    const [apkUrl, setApkUrl] = useState('');
    const [apkSizeVal, setApkSizeVal] = useState('');
    const [exeUrl, setExeUrl] = useState('');
    const [exeSizeVal, setExeSizeVal] = useState('');
    const [savingLinks, setSavingLinks] = useState(false);

    // Drag and Drop Handlers
    const handleDrag = (e: React.DragEvent, type: 'apk' | 'exe') => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "dragenter" || e.type === "dragover") {
            if (type === 'apk') setApkDragActive(true);
            else setExeDragActive(true);
        } else if (e.type === "dragleave") {
            if (type === 'apk') setApkDragActive(false);
            else setExeDragActive(false);
        }
    };

    const handleDrop = (e: React.DragEvent, type: 'apk' | 'exe') => {
        e.preventDefault();
        e.stopPropagation();
        if (type === 'apk') setApkDragActive(false);
        else setExeDragActive(false);

        const file = e.dataTransfer.files?.[0];
        if (file) {
            if (type === 'apk') {
                if (file.name.toLowerCase().endsWith('.apk')) {
                    setApkFile(file);
                    setApkError(null);
                    setApkUploadState('idle');
                } else {
                    setApkError('Invalid file type. Please upload a .apk file.');
                }
            } else {
                if (file.name.toLowerCase().endsWith('.exe')) {
                    setExeFile(file);
                    setExeError(null);
                    setExeUploadState('idle');
                } else {
                    setExeError('Invalid file type. Please upload a .exe file.');
                }
            }
        }
    };

    const handleApkFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.name.toLowerCase().endsWith('.apk')) {
                setApkFile(file);
                setApkError(null);
                setApkUploadState('idle');
            } else {
                setApkError('Invalid file type. Please upload a .apk file.');
            }
        }
    };

    const handleExeFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.name.toLowerCase().endsWith('.exe')) {
                setExeFile(file);
                setExeError(null);
                setExeUploadState('idle');
            } else {
                setExeError('Invalid file type. Please upload a .exe file.');
            }
        }
    };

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

    const fetchBuildsMetadata = async () => {
        setMetaLoading(true);
        try {
            // Fetch Firestore custom cloud links first
            const docRef = doc(db, 'system_config', 'downloads');
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                const data = docSnap.data();
                setApkUrl(data.apkUrl || '');
                setApkSizeVal(data.apkSize || '');
                setExeUrl(data.exeUrl || '');
                setExeSizeVal(data.exeSize || '');
            }

            const apkRef = ref(storage, 'downloads/flowSaas.apk');
            const exeRef = ref(storage, 'downloads/tecdineserver.exe');

            try {
                const meta = await getMetadata(apkRef);
                setApkMeta({
                    size: (meta.size / (1024 * 1024)).toFixed(2) + ' MB',
                    updatedAt: new Date(meta.updated).toLocaleDateString() + ' ' + new Date(meta.updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    exists: true
                });
            } catch {
                setApkMeta({ size: 'Not uploaded', updatedAt: 'Never', exists: false });
            }

            try {
                const meta = await getMetadata(exeRef);
                setExeMeta({
                    size: (meta.size / (1024 * 1024)).toFixed(2) + ' MB',
                    updatedAt: new Date(meta.updated).toLocaleDateString() + ' ' + new Date(meta.updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    exists: true
                });
            } catch {
                setExeMeta({ size: 'Not uploaded', updatedAt: 'Never', exists: false });
            }
        } catch (e) {
            console.error('Error loading builds metadata:', e);
        } finally {
            setMetaLoading(false);
        }
    };

    const handleSaveLinks = async () => {
        setSavingLinks(true);
        try {
            const docRef = doc(db, 'system_config', 'downloads');
            await setDoc(docRef, {
                apkUrl,
                apkSize: apkSizeVal,
                exeUrl,
                exeSize: exeSizeVal,
                updatedAt: Timestamp.now()
            }, { merge: true });
            alert('Custom download links saved successfully!');
            await fetchBuildsMetadata();
        } catch (e: any) {
            console.error('Error saving download links:', e);
            alert('Failed to save links: ' + e.message);
        } finally {
            setSavingLinks(false);
        }
    };

    const handleBuildUpload = (type: 'apk' | 'exe', file: File) => {
        const path = type === 'apk' ? 'downloads/flowSaas.apk' : 'downloads/tecdineserver.exe';
        const fileRef = ref(storage, path);
        const setProgress = type === 'apk' ? setApkProgress : setExeProgress;
        const setState = type === 'apk' ? setApkUploadState : setExeUploadState;
        const setError = type === 'apk' ? setApkError : setExeError;
        const setFile = type === 'apk' ? setApkFile : setExeFile;

        setState('uploading');
        setProgress(0);
        setError(null);

        const uploadTask = uploadBytesResumable(fileRef, file);

        uploadTask.on(
            'state_changed',
            (snapshot) => {
                const pct = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                setProgress(Math.round(pct));
            },
            (err) => {
                console.error(err);
                setState('error');
                setError(err.message || 'Upload failed');
            },
            async () => {
                setState('success');
                setFile(null);
                await fetchBuildsMetadata();
                setTimeout(() => setState('idle'), 5000);
            }
        );
    };

    useEffect(() => {
        loadSoftwares();
        fetchBuildsMetadata();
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

            {/* Build Distribution Center */}
            <div className="bg-surface border border-white/5 rounded-3xl p-8 space-y-6">
                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
                            <UploadCloud className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-white">Downloadable Builds Distribution</h2>
                            <p className="text-xs text-gray-500">Upload current release binaries for customers to download from the portal.</p>
                        </div>
                    </div>
                    <button
                        onClick={fetchBuildsMetadata}
                        disabled={metaLoading}
                        className="flex items-center gap-2 px-3 py-1.5 bg-dark border border-white/5 rounded-xl text-xs font-bold uppercase tracking-widest text-gray-400 hover:text-white transition-all cursor-pointer disabled:opacity-50"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${metaLoading ? 'animate-spin' : ''}`} />
                        Refresh Status
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* APK Card */}
                    <div className="bg-dark/50 border border-white/5 rounded-2xl p-6 flex flex-col space-y-4">
                        <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-green-500/10 rounded-xl flex items-center justify-center text-green-500 border border-green-500/20">
                                    <Smartphone size={20} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-white text-sm">flowSaas Android App (APK)</h3>
                                    <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Path: downloads/flowSaas.apk</span>
                                </div>
                            </div>
                            <Badge variant={apkMeta.exists ? 'success' : 'neutral'}>
                                {apkMeta.exists ? 'Live' : 'Not Uploaded'}
                            </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-4 py-2 border-y border-white/5 text-xs">
                            <div>
                                <span className="text-gray-500 block">File Size</span>
                                <span className="font-semibold text-gray-300">{metaLoading ? 'Loading...' : apkMeta.size}</span>
                            </div>
                            <div>
                                <span className="text-gray-500 block">Last Updated</span>
                                <span className="font-semibold text-gray-300">{metaLoading ? 'Loading...' : apkMeta.updatedAt}</span>
                            </div>
                        </div>

                        {/* Upload States UI */}
                        <div className="flex-1 flex flex-col justify-center min-h-[110px]">
                            {apkUploadState === 'uploading' && (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="text-primary font-bold">Uploading to Firebase...</span>
                                        <span className="text-gray-400 font-bold">{apkProgress}%</span>
                                    </div>
                                    <div className="w-full bg-dark h-2 rounded-full overflow-hidden border border-white/5">
                                        <div 
                                            className="bg-primary h-full transition-all duration-300 rounded-full" 
                                            style={{ width: `${apkProgress}%` }}
                                        />
                                    </div>
                                </div>
                            )}

                            {apkUploadState === 'success' && (
                                <div className="flex items-center gap-3 p-4 bg-green-500/10 border border-green-500/20 rounded-xl text-green-400 text-xs">
                                    <Check className="w-4 h-4 shrink-0" />
                                    <span>APK upload completed successfully!</span>
                                </div>
                            )}

                            {apkUploadState === 'error' && (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs">
                                        <AlertCircle className="w-4 h-4 shrink-0" />
                                        <span className="break-all">{apkError || 'Upload failed'}</span>
                                    </div>
                                    <div className="flex justify-end gap-2">
                                        <button 
                                            onClick={() => setApkUploadState('idle')}
                                            className="px-3 py-1 bg-white/5 border border-white/5 rounded-lg text-xs font-bold text-gray-400 hover:text-white cursor-pointer"
                                        >
                                            Dismiss
                                        </button>
                                    </div>
                                </div>
                            )}

                            {apkUploadState === 'idle' && (
                                <>
                                    {apkFile ? (
                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5">
                                                <div className="flex items-center gap-2 overflow-hidden">
                                                    <FileText className="w-4 h-4 text-primary shrink-0" />
                                                    <span className="text-xs text-white truncate font-medium">{apkFile.name}</span>
                                                </div>
                                                <span className="text-[10px] text-gray-500 font-bold uppercase shrink-0 ml-2">
                                                    {(apkFile.size / (1024 * 1024)).toFixed(2)} MB
                                                </span>
                                            </div>
                                            <div className="flex gap-2">
                                                <Button 
                                                    onClick={() => handleBuildUpload('apk', apkFile)}
                                                    className="flex-1 h-10 text-xs cursor-pointer"
                                                    variant="primary"
                                                >
                                                    Start Upload
                                                </Button>
                                                <Button 
                                                    onClick={() => setApkFile(null)}
                                                    className="h-10 text-xs text-gray-400 hover:text-white cursor-pointer"
                                                    variant="outline"
                                                >
                                                    Cancel
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div
                                            onDragEnter={(e) => handleDrag(e, 'apk')}
                                            onDragOver={(e) => handleDrag(e, 'apk')}
                                            onDragLeave={(e) => handleDrag(e, 'apk')}
                                            onDrop={(e) => handleDrop(e, 'apk')}
                                            className={`relative group/drop h-24 border border-dashed rounded-xl flex flex-col items-center justify-center p-3 transition-all cursor-pointer ${
                                                apkDragActive 
                                                    ? 'border-primary bg-primary/5' 
                                                    : 'border-white/5 hover:border-primary/20 hover:bg-white/5'
                                            }`}
                                        >
                                            <Upload className="text-gray-500 mb-1 group-hover/drop:text-primary transition-colors" size={18} />
                                            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 group-hover/drop:text-gray-300">
                                                Drag & Drop APK here
                                            </span>
                                            <span className="text-[9px] text-gray-600 mt-0.5">or click to browse local files</span>
                                            <input
                                                type="file"
                                                accept=".apk"
                                                onChange={handleApkFileChange}
                                                className="absolute inset-0 opacity-0 cursor-pointer"
                                            />
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Custom Cloud Link Override */}
                        <div className="border-t border-white/5 pt-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <h4 className="text-[10px] font-black uppercase tracking-wider text-primary">Custom Cloud Link Override</h4>
                                <span className="text-[9px] text-gray-500 font-medium">Bypasses Storage Limits</span>
                            </div>
                            <div className="space-y-2">
                                <input
                                    type="text"
                                    placeholder="Google Drive or GitHub Link"
                                    value={apkUrl}
                                    onChange={(e) => setApkUrl(e.target.value)}
                                    className="w-full h-9 bg-dark border border-white/5 rounded-xl px-3 text-xs outline-none focus:border-primary/30 text-white placeholder-gray-600"
                                />
                                <input
                                    type="text"
                                    placeholder="Display Size (e.g. 15.4 MB)"
                                    value={apkSizeVal}
                                    onChange={(e) => setApkSizeVal(e.target.value)}
                                    className="w-full h-9 bg-dark border border-white/5 rounded-xl px-3 text-xs outline-none focus:border-primary/30 text-white placeholder-gray-600"
                                />
                            </div>
                        </div>
                    </div>

                    {/* EXE Card */}
                    <div className="bg-dark/50 border border-white/5 rounded-2xl p-6 flex flex-col space-y-4">
                        <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center text-blue-500 border border-blue-500/20">
                                    <Server size={20} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-white text-sm">tecDine Server (EXE)</h3>
                                    <span className="text-[10px] text-gray-500 uppercase tracking-wider block">Path: downloads/tecdineserver.exe</span>
                                </div>
                            </div>
                            <Badge variant={exeMeta.exists ? 'success' : 'neutral'}>
                                {exeMeta.exists ? 'Live' : 'Not Uploaded'}
                            </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-4 py-2 border-y border-white/5 text-xs">
                            <div>
                                <span className="text-gray-500 block">File Size</span>
                                <span className="font-semibold text-gray-300">{metaLoading ? 'Loading...' : exeMeta.size}</span>
                            </div>
                            <div>
                                <span className="text-gray-500 block">Last Updated</span>
                                <span className="font-semibold text-gray-300">{metaLoading ? 'Loading...' : exeMeta.updatedAt}</span>
                            </div>
                        </div>

                        {/* Upload States UI */}
                        <div className="flex-1 flex flex-col justify-center min-h-[110px]">
                            {exeUploadState === 'uploading' && (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="text-primary font-bold">Uploading to Firebase...</span>
                                        <span className="text-gray-400 font-bold">{exeProgress}%</span>
                                    </div>
                                    <div className="w-full bg-dark h-2 rounded-full overflow-hidden border border-white/5">
                                        <div 
                                            className="bg-primary h-full transition-all duration-300 rounded-full" 
                                            style={{ width: `${exeProgress}%` }}
                                        />
                                    </div>
                                </div>
                            )}

                            {exeUploadState === 'success' && (
                                <div className="flex items-center gap-3 p-4 bg-green-500/10 border border-green-500/20 rounded-xl text-green-400 text-xs">
                                    <Check className="w-4 h-4 shrink-0" />
                                    <span>EXE upload completed successfully!</span>
                                </div>
                            )}

                            {exeUploadState === 'error' && (
                                <div className="space-y-3">
                                    <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs">
                                        <AlertCircle className="w-4 h-4 shrink-0" />
                                        <span className="break-all">{exeError || 'Upload failed'}</span>
                                    </div>
                                    <div className="flex justify-end gap-2">
                                        <button 
                                            onClick={() => setExeUploadState('idle')}
                                            className="px-3 py-1 bg-white/5 border border-white/5 rounded-lg text-xs font-bold text-gray-400 hover:text-white cursor-pointer"
                                        >
                                            Dismiss
                                        </button>
                                    </div>
                                </div>
                            )}

                            {exeUploadState === 'idle' && (
                                <>
                                    {exeFile ? (
                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5">
                                                <div className="flex items-center gap-2 overflow-hidden">
                                                    <FileText className="w-4 h-4 text-primary shrink-0" />
                                                    <span className="text-xs text-white truncate font-medium">{exeFile.name}</span>
                                                </div>
                                                <span className="text-[10px] text-gray-500 font-bold uppercase shrink-0 ml-2">
                                                    {(exeFile.size / (1024 * 1024)).toFixed(2)} MB
                                                </span>
                                            </div>
                                            <div className="flex gap-2">
                                                <Button 
                                                    onClick={() => handleBuildUpload('exe', exeFile)}
                                                    className="flex-1 h-10 text-xs cursor-pointer"
                                                    variant="primary"
                                                >
                                                    Start Upload
                                                </Button>
                                                <Button 
                                                    onClick={() => setExeFile(null)}
                                                    className="h-10 text-xs text-gray-400 hover:text-white cursor-pointer"
                                                    variant="outline"
                                                >
                                                    Cancel
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div
                                            onDragEnter={(e) => handleDrag(e, 'exe')}
                                            onDragOver={(e) => handleDrag(e, 'exe')}
                                            onDragLeave={(e) => handleDrag(e, 'exe')}
                                            onDrop={(e) => handleDrop(e, 'exe')}
                                            className={`relative group/drop h-24 border border-dashed rounded-xl flex flex-col items-center justify-center p-3 transition-all cursor-pointer ${
                                                exeDragActive 
                                                    ? 'border-primary bg-primary/5' 
                                                    : 'border-white/5 hover:border-primary/20 hover:bg-white/5'
                                            }`}
                                        >
                                            <Upload className="text-gray-500 mb-1 group-hover/drop:text-primary transition-colors" size={18} />
                                            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 group-hover/drop:text-gray-300">
                                                Drag & Drop EXE here
                                            </span>
                                            <span className="text-[9px] text-gray-600 mt-0.5">or click to browse local files</span>
                                            <input
                                                type="file"
                                                accept=".exe"
                                                onChange={handleExeFileChange}
                                                className="absolute inset-0 opacity-0 cursor-pointer"
                                            />
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Custom Cloud Link Override */}
                        <div className="border-t border-white/5 pt-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <h4 className="text-[10px] font-black uppercase tracking-wider text-primary">Custom Cloud Link Override</h4>
                                <span className="text-[9px] text-gray-500 font-medium">Bypasses Storage Limits</span>
                            </div>
                            <div className="space-y-2">
                                <input
                                    type="text"
                                    placeholder="Google Drive or GitHub Link"
                                    value={exeUrl}
                                    onChange={(e) => setExeUrl(e.target.value)}
                                    className="w-full h-9 bg-dark border border-white/5 rounded-xl px-3 text-xs outline-none focus:border-primary/30 text-white placeholder-gray-600"
                                />
                                <input
                                    type="text"
                                    placeholder="Display Size (e.g. 26.3 MB)"
                                    value={exeSizeVal}
                                    onChange={(e) => setExeSizeVal(e.target.value)}
                                    className="w-full h-9 bg-dark border border-white/5 rounded-xl px-3 text-xs outline-none focus:border-primary/30 text-white placeholder-gray-600"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Save Custom Links Button */}
                <div className="flex justify-end pt-4 border-t border-white/5">
                    <Button
                        onClick={handleSaveLinks}
                        disabled={savingLinks}
                        variant="primary"
                        className="h-11 px-6 text-xs font-bold uppercase tracking-wider cursor-pointer"
                    >
                        {savingLinks ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                Saving Custom Links...
                            </>
                        ) : (
                            'Save Download Links & Metadata'
                        )}
                    </Button>
                </div>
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
