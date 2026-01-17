import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { doc, setDoc, onSnapshot, collection, deleteDoc } from 'firebase/firestore';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import {
    Trash2,
    ExternalLink,
    Save,
    Plus,
    PlusCircle,
    Eye,
    Sliders,
    RotateCcw,
    CheckCircle2,
    AlertCircle
} from 'lucide-react';

interface ColumnConfig {
    id: string;
    title: string;
    bgColor: string;
    textColor: string;
    orderTypes: string[];
    statuses: string[];
    enabled: boolean;
    fontSize: number;
    gridColumns: number;
}

interface DisplayConfig {
    id: string;
    name: string;
    columns: ColumnConfig[];
    soundEnabled: boolean;
    showOrderId: boolean;
}

const DEFAULT_COLUMN = (id: string, title: string): ColumnConfig => ({
    id,
    title,
    bgColor: '#ffffff',
    textColor: '#000000',
    orderTypes: ['pickup', 'dine_in'],
    statuses: ['pending', 'cooking'],
    enabled: true,
    fontSize: 80,
    gridColumns: 3
});

const DEFAULT_CONFIG: DisplayConfig = {
    id: 'default',
    name: 'Main Counter Display',
    columns: [
        {
            ...DEFAULT_COLUMN('col_1', 'Being Prepared'),
            bgColor: '#ffffff',
            textColor: '#000000',
            statuses: ['pending', 'cooking'],
            fontSize: 80,
            gridColumns: 2
        },
        {
            ...DEFAULT_COLUMN('col_2', 'Ready for Pickup'),
            bgColor: '#FFD700',
            textColor: '#000000',
            statuses: ['ready'],
            fontSize: 120,
            gridColumns: 3
        }
    ],
    soundEnabled: true,
    showOrderId: true
};

const ORDER_TYPES = [
    { id: 'pickup', label: 'Pickup / Takeaway' },
    { id: 'dine_in', label: 'Dine In (Table)' },
    { id: 'delivery', label: 'Delivery' }
];

const ORDER_STATUSES = [
    { id: 'pending', label: 'Pending' },
    { id: 'cooking', label: 'Cooking / In Progress' },
    { id: 'ready', label: 'Ready / Done' },
    { id: 'out_for_delivery', label: 'Out for Delivery' },
    { id: 'completed', label: 'Completed' }
];

export default function DisplaySettings() {
    const [configs, setConfigs] = useState<DisplayConfig[]>([]);
    const [activeConfigId, setActiveConfigId] = useState<string>('default');
    const [config, setConfig] = useState<DisplayConfig>(DEFAULT_CONFIG);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [showSaveConfirm, setShowSaveConfirm] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [showResetConfirm, setShowResetConfirm] = useState(false);

    useEffect(() => {
        const unsub = onSnapshot(collection(db, 'display_configs'), (snapshot) => {
            const data = snapshot.docs.map(doc => {
                const d = doc.data();
                const mappedCols = (d.columns || []).map((c: any) => ({
                    fontSize: 80,
                    gridColumns: 3,
                    ...c
                }));

                // Old fixed logic migration
                if (d.leftColumn && !d.columns) {
                    return {
                        id: doc.id,
                        name: d.name || 'Screen',
                        soundEnabled: d.soundEnabled ?? true,
                        showOrderId: d.showOrderId ?? true,
                        columns: [
                            { ...d.leftColumn, id: 'col_1', fontSize: 80, gridColumns: 2 },
                            { ...d.rightColumn, id: 'col_2', fontSize: 120, gridColumns: 3 }
                        ]
                    };
                }

                return { id: doc.id, ...d, columns: mappedCols };
            }) as DisplayConfig[];

            if (data.length > 0) {
                setConfigs(data);
                const active = data.find(c => c.id === activeConfigId) || data[0];
                setConfig(active);
                if (activeConfigId !== active.id) {
                    setActiveConfigId(active.id);
                }
            } else {
                setConfigs([DEFAULT_CONFIG]);
                setConfig(DEFAULT_CONFIG);
                setActiveConfigId('default');
            }
            setLoading(false);
        });
        return () => unsub();
    }, [activeConfigId]);

    const handleSave = async () => {
        setSaving(true);
        try {
            await setDoc(doc(db, 'display_configs', config.id), config);
            setMessage('Configuration saved successfully!');
            setTimeout(() => setMessage(''), 3000);
            setShowSaveConfirm(false);
        } catch (error) {
            console.error(error);
            setMessage('Failed to save configuration.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (config.id === 'default') {
            setMessage('Cannot delete default screen.');
            setTimeout(() => setMessage(''), 3000);
            return;
        }
        setSaving(true);
        try {
            await deleteDoc(doc(db, 'display_configs', config.id));
            setMessage('Configuration deleted successfully!');
            setTimeout(() => setMessage(''), 3000);
            setActiveConfigId('default');
            setShowDeleteConfirm(false);
        } catch (error) {
            console.error(error);
            setMessage('Failed to delete.');
        } finally {
            setSaving(false);
        }
    };

    const handleReset = () => {
        setConfig({
            ...DEFAULT_CONFIG,
            id: config.id,
            name: config.name
        });
        setShowResetConfirm(false);
    };

    const addColumn = () => {
        if (config.columns.length >= 4) {
            setMessage('Maximum 4 columns allowed.');
            setTimeout(() => setMessage(''), 3000);
            return;
        }
        const newCols = [...config.columns, DEFAULT_COLUMN(`col_${Date.now()}`, `Column ${config.columns.length + 1}`)];
        setConfig({ ...config, columns: newCols });
    };

    const removeColumn = (id: string) => {
        if (config.columns.length <= 1) return;
        setConfig({ ...config, columns: config.columns.filter(c => c.id !== id) });
    };

    const updateColumn = (id: string, updates: Partial<ColumnConfig>) => {
        setConfig({
            ...config,
            columns: config.columns.map(c => c.id === id ? { ...c, ...updates } : c)
        });
    };

    const toggleArrayItem = (colId: string, field: 'orderTypes' | 'statuses', value: string) => {
        const col = config.columns.find(c => c.id === colId);
        if (!col) return;

        const current = [...col[field]];
        const index = current.indexOf(value);
        if (index > -1) {
            current.splice(index, 1);
        } else {
            current.push(value);
        }
        updateColumn(colId, { [field]: current });
    };

    const createNewConfig = async () => {
        const newId = `screen_${Date.now()}`;
        const newConfig = { ...DEFAULT_CONFIG, id: newId, name: `New Screen ${configs.length + 1}` };
        setSaving(true);
        try {
            await setDoc(doc(db, 'display_configs', newId), newConfig);
            setActiveConfigId(newId);
        } catch (error) {
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    if (loading) return null;

    const enabledColumns = config.columns.filter(c => c.enabled);

    return (
        <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20 md:pb-0">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tight uppercase">TV Display Settings</h1>
                    <p className="text-text-muted text-xs md:text-sm mt-1">Global logic and individual column styles</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    {config.id !== 'default' && (
                        <button
                            onClick={() => setShowDeleteConfirm(true)}
                            className="px-4 py-3 bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500 hover:text-white rounded-2xl transition-all cursor-pointer flex items-center justify-center gap-2"
                        >
                            <span className="material-symbols-outlined text-sm">delete</span>
                            <span className="text-[10px] font-black uppercase tracking-widest">Delete Screen</span>
                        </button>
                    )}
                    <button
                        onClick={() => window.open(`/pickup-status/${config.id}`, '_blank')}
                        className="flex-1 md:flex-none px-6 py-3 bg-surface-light border border-border-subtle text-text-main font-black uppercase text-[10px] tracking-widest rounded-2xl hover:bg-surface-lighter transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                        <ExternalLink className="size-4" />
                        Launch TV
                    </button>
                    <button
                        onClick={() => setShowSaveConfirm(true)}
                        disabled={saving}
                        className="flex-1 md:flex-none px-8 py-3 bg-primary text-black font-black uppercase tracking-widest rounded-2xl hover:scale-105 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                    >
                        <Save className="size-4" />
                        {saving ? 'Saving...' : 'Save'}
                    </button>
                </div>
            </div>

            {/* Screen Selector */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
                {configs.map(c => (
                    <button
                        key={c.id}
                        onClick={() => setActiveConfigId(c.id)}
                        className={`px-5 py-3 rounded-xl border text-[10px] uppercase tracking-widest transition-all whitespace-nowrap cursor-pointer font-black ${activeConfigId === c.id ? 'bg-primary text-black border-primary' : 'border-border-subtle bg-surface-light text-text-muted hover:text-text-main'}`}
                    >
                        {c.name}
                    </button>
                ))}
                <button
                    onClick={createNewConfig}
                    className="px-5 py-3 rounded-xl border border-dashed border-border-subtle/40 text-text-muted hover:text-text-main transition-all text-xs flex items-center gap-2 cursor-pointer"
                >
                    <Plus className="size-4" />
                    New Screen
                </button>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                {/* Customization Options */}
                <div className="space-y-8">
                    {/* Columns Management */}
                    <div className="space-y-6">
                        {config.columns.map((col, index) => (
                            <div key={col.id} className={`bg-surface border border-border-subtle rounded-[2.5rem] p-8 shadow-2xl transition-all duration-500 ${!col.enabled ? 'opacity-50 grayscale scale-[0.98]' : ''}`}>
                                <div className="flex items-center justify-between mb-8">
                                    <div className="flex items-center gap-3">
                                        <div className="size-8 bg-surface-light rounded-lg flex items-center justify-center text-xs font-black text-text-main">
                                            {index + 1}
                                        </div>
                                        <input
                                            value={col.title}
                                            onChange={(e) => updateColumn(col.id, { title: e.target.value })}
                                            className="bg-transparent border-none text-lg font-black text-text-main uppercase tracking-tight outline-none focus:text-primary transition-colors"
                                        />
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={col.enabled}
                                                onChange={(e) => updateColumn(col.id, { enabled: e.target.checked })}
                                                className="sr-only peer"
                                            />
                                            <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                        </label>
                                        {config.columns.length > 1 && (
                                            <button onClick={() => removeColumn(col.id)} className="p-2 text-text-muted hover:text-red-500 transition-colors cursor-pointer">
                                                <Trash2 className="size-4" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center px-1">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">Internal Grid Columns</label>
                                            <span className="text-[10px] font-black text-primary px-2 py-1 bg-primary/10 rounded-lg">{col.gridColumns} Columns</span>
                                        </div>
                                        <input
                                            type="range"
                                            min="1"
                                            max="6"
                                            step="1"
                                            value={col.gridColumns}
                                            onChange={(e) => updateColumn(col.id, { gridColumns: parseInt(e.target.value) })}
                                            className="w-full accent-primary h-1.5 bg-surface-lighter rounded-lg appearance-none cursor-pointer border border-border-subtle"
                                        />
                                    </div>

                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center px-1">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">ID Font Size (px)</label>
                                            <span className="text-[10px] font-black text-primary px-2 py-1 bg-primary/10 rounded-lg">{col.fontSize}px</span>
                                        </div>
                                        <input
                                            type="range"
                                            min="30"
                                            max="300"
                                            value={col.fontSize}
                                            onChange={(e) => updateColumn(col.id, { fontSize: parseInt(e.target.value) })}
                                            className="w-full accent-primary h-1.5 bg-surface-lighter rounded-lg appearance-none cursor-pointer border border-border-subtle"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8 border-t border-border-subtle pt-8">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">Column Colors</label>
                                        <div className="flex gap-4">
                                            <div className="flex-1 flex gap-2 items-center bg-surface-light border border-border-subtle rounded-xl p-2 px-3">
                                                <input
                                                    type="color"
                                                    value={col.bgColor}
                                                    onChange={(e) => updateColumn(col.id, { bgColor: e.target.value })}
                                                    className="size-6 rounded-lg bg-transparent border-none cursor-pointer"
                                                />
                                                <span className="text-[10px] font-bold text-text-main uppercase">{col.bgColor}</span>
                                            </div>
                                            <div className="flex-1 flex gap-2 items-center bg-surface-light border border-border-subtle rounded-xl p-2 px-3">
                                                <input
                                                    type="color"
                                                    value={col.textColor}
                                                    onChange={(e) => updateColumn(col.id, { textColor: e.target.value })}
                                                    className="size-6 rounded-lg bg-transparent border-none cursor-pointer"
                                                />
                                                <span className="text-[10px] font-bold text-text-main uppercase">{col.textColor}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-border-subtle pt-8">
                                    <div className="space-y-4">
                                        <label className="text-[11px] font-black text-text-muted uppercase tracking-widest">Order Types</label>
                                        <div className="flex flex-wrap gap-2">
                                            {ORDER_TYPES.map(type => (
                                                <button
                                                    key={type.id}
                                                    onClick={() => toggleArrayItem(col.id, 'orderTypes', type.id)}
                                                    className={`px-4 py-2 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${col.orderTypes.includes(type.id) ? 'bg-primary text-black border-primary shadow-lg shadow-primary/20' : 'bg-surface-light border-border-subtle text-text-muted hover:border-border-subtle/60'}`}
                                                >
                                                    {type.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="space-y-4">
                                        <label className="text-[11px] font-black text-text-muted uppercase tracking-widest">Statuses</label>
                                        <div className="flex flex-wrap gap-2">
                                            {ORDER_STATUSES.map(status => (
                                                <button
                                                    key={status.id}
                                                    onClick={() => toggleArrayItem(col.id, 'statuses', status.id)}
                                                    className={`px-4 py-2 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${col.statuses.includes(status.id) ? 'bg-primary text-black border-primary shadow-lg shadow-primary/20' : 'bg-surface-light border-border-subtle text-text-muted hover:border-border-subtle/60'}`}
                                                >
                                                    {status.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}

                        <button
                            onClick={addColumn}
                            className="w-full py-6 rounded-[2.5rem] border-4 border-dashed border-border-subtle/40 text-text-muted hover:border-primary/20 hover:text-primary transition-all flex flex-col items-center justify-center gap-2 cursor-pointer group"
                        >
                            <PlusCircle className="size-10 group-hover:scale-110 transition-transform" />
                            <span className="text-xs font-black uppercase tracking-[0.3em]">Add New Column</span>
                        </button>
                    </div>
                </div>

                {/* Live Preview & Global Settings */}
                <div className="sticky top-24 h-fit space-y-8">
                    {/* Preview CARD */}
                    <div className="bg-surface border border-border-subtle rounded-[2.5rem] p-8 shadow-2xl">
                        <div className="flex items-center gap-2 mb-8">
                            <Eye className="text-primary size-6" />
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tight">Display Preview</h2>
                        </div>

                        <div className="aspect-video bg-black rounded-[2rem] border-[12px] border-surface-light shadow-2xl overflow-hidden relative group">
                            <div
                                className="absolute inset-0 flex"
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: enabledColumns.length === 0 ? '1fr' : `repeat(${enabledColumns.length}, 1fr)`,
                                    transition: 'all 0.5s cubic-bezier(0.4, 0, 0.2, 1)'
                                }}
                            >
                                {enabledColumns.map((col) => (
                                    <div
                                        key={col.id}
                                        className={`flex flex-col p-4 border-r border-black/10 overflow-hidden transition-all duration-500`}
                                        style={{ backgroundColor: col.bgColor }}
                                    >
                                        <h3 className="text-[8px] font-black mb-4 uppercase opacity-60" style={{ color: col.textColor }}>{col.title}</h3>
                                        <div
                                            className="grid gap-1 content-start"
                                            style={{
                                                gridTemplateColumns: `repeat(${col.gridColumns || 3}, 1fr)`
                                            }}
                                        >
                                            {[101, 104, 107, 109, 111, 114].map(id => (
                                                <div
                                                    key={id}
                                                    className="font-black leading-none truncate overflow-hidden"
                                                    style={{
                                                        color: col.textColor,
                                                        fontSize: `${Math.max(col.fontSize / 5, 8)}px`
                                                    }}
                                                >
                                                    {id}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-transparent pointer-events-none opacity-30"></div>
                        </div>
                    </div>

                    {/* GLOBAL SETTINGS CARD */}
                    <div className="bg-surface border border-border-subtle rounded-[2.5rem] p-8 shadow-2xl">
                        <div className="flex items-center justify-between mb-8">
                            <div className="flex items-center gap-2">
                                <Sliders className="text-primary size-6" />
                                <h2 className="text-xl font-black text-text-main uppercase tracking-tight">Global Logic</h2>
                            </div>
                            <button
                                onClick={() => setShowResetConfirm(true)}
                                className="p-3 bg-surface-light border border-border-subtle text-text-muted hover:text-text-main rounded-xl transition-all cursor-pointer flex items-center gap-2 text-[10px] font-black uppercase"
                            >
                                <RotateCcw className="size-4" />
                                Reset
                            </button>
                        </div>

                        <div className="space-y-4">
                            {/* Screen Name Input */}
                            <div className="space-y-2 mb-4">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Screen Name</label>
                                <input
                                    type="text"
                                    value={config.name}
                                    onChange={(e) => setConfig({ ...config, name: e.target.value })}
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                />
                            </div>

                            {/* Audio Notifications Toggle */}
                            <div className="flex items-center justify-between p-4 bg-surface-light rounded-2xl border border-border-subtle">
                                <div className="space-y-1">
                                    <span className="text-xs font-black text-text-main uppercase">Ready Beep Sound</span>
                                    <p className="text-[10px] text-text-muted italic">Play "Ding" for new ready orders</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={config.soundEnabled}
                                        onChange={(e) => setConfig({ ...config, soundEnabled: e.target.checked })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>

                            {/* Show Order IDs Toggle */}
                            <div className="flex items-center justify-between p-4 bg-surface-light rounded-2xl border border-border-subtle">
                                <div className="space-y-1">
                                    <span className="text-xs font-black text-text-main uppercase">Show Order IDs</span>
                                    <p className="text-[10px] text-text-muted italic">Toggle between ID or mask ####</p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={config.showOrderId}
                                        onChange={(e) => setConfig({ ...config, showOrderId: e.target.checked })}
                                        className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                </label>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Confirmation Modals */}
            <ConfirmationModal
                isOpen={showSaveConfirm}
                onClose={() => setShowSaveConfirm(false)}
                onConfirm={handleSave}
                title="Update TV Logic"
                message="Save logic and grid settings?"
                confirmText="Apply Logic"
                variant="primary"
                isLoading={saving}
            />

            <ConfirmationModal
                isOpen={showDeleteConfirm}
                onClose={() => setShowDeleteConfirm(false)}
                onConfirm={handleDelete}
                title="Delete Hardware Profile"
                message={`Remove "${config.name}" from your deployment list?`}
                confirmText="Delete Profle"
                variant="danger"
                isLoading={saving}
            />

            <ConfirmationModal
                isOpen={showResetConfirm}
                onClose={() => setShowResetConfirm(false)}
                onConfirm={handleReset}
                title="Factory Reset"
                message="Reset all columns and settings to defaults?"
                confirmText="Reset Now"
                variant="danger"
            />

            {/* Notification Toast */}
            {message && (
                <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 flex items-center justify-center gap-3 px-6 py-4 rounded-2xl border backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 z-[100] ${message.includes('success') ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500'}`}>
                    {message.includes('success') ? <CheckCircle2 className="size-4" /> : <AlertCircle className="size-4" />}
                    <span className="text-xs font-black uppercase tracking-widest font-black">{message}</span>
                </div>
            )}
        </div>
    );
}
