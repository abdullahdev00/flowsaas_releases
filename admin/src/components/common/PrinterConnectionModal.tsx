import React, { useState, useEffect } from 'react';
import { X, Smartphone, Usb, CheckCircle2, Volume2, VolumeX, Zap, ZapOff, Plus, Trash2, Wifi } from 'lucide-react';
import { connectSerial, connectUSB, isPrinterActive } from '../../utils/printer';
import { useConfig } from '../../context/ConfigContext';
import { isTauriEnvironment } from '../../utils/tauriUtils';

export interface TerminalPrinter {
    id: string;
    name: string;
    type: 'usb' | 'network';
    vid?: string;
    pid?: string;
    ip?: string;
    role: 'customer' | 'kot' | 'all';
}

interface PrinterConnectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    // Optional toggles for Automation
    soundEnabled?: boolean;
    onToggleSound?: () => void;
    autoPrintEnabled?: boolean;
    onToggleAutoPrint?: () => void;
    title?: string;
}

export const PrinterConnectionModal: React.FC<PrinterConnectionModalProps> = ({
    isOpen,
    onClose,
    soundEnabled,
    onToggleSound,
    autoPrintEnabled,
    onToggleAutoPrint,
    title = "Hardware Matrix"
}) => {
    const { features } = useConfig();
    const [printerConnected, setPrinterConnected] = useState(isPrinterActive());

    // Multi-Printer State
    const [terminalPrinters, setTerminalPrinters] = useState<TerminalPrinter[]>([]);
    const [availableUsbPrinters, setAvailableUsbPrinters] = useState<any[]>([]);
    const [isAddingPrinter, setIsAddingPrinter] = useState(false);
    const [newPrinter, setNewPrinter] = useState<Partial<TerminalPrinter>>({ type: 'usb', role: 'all', name: '' });

    useEffect(() => {
        setPrinterConnected(isPrinterActive());
        if (isOpen) {
            // Load local printers
            try {
                const stored = localStorage.getItem('pos_terminal_printers');
                if (stored) {
                    setTerminalPrinters(JSON.parse(stored));
                }
            } catch (e) { }

            // Fetch USB printers from Local Server or Tauri Native API
            if (isTauriEnvironment()) {
                import('../../services/printing/tauriPrinterService').then(({ TauriPrinterService }) => {
                    TauriPrinterService.getPrinters().then(printers => {
                        setAvailableUsbPrinters(printers.map(p => ({
                            name: p.name + (p.is_default ? ' (Default)' : ''),
                            vid: p.name,
                            pid: 'spooler'
                        })));
                    });
                });
            } else {
                fetch('http://localhost:3001/printers/usb')
                    .then(res => res.json())
                    .then(data => {
                        if (data.success) setAvailableUsbPrinters(data.printers);
                    })
                    .catch(() => console.warn('Could not fetch USB printers (Ensure Local Server is running)'));
            }
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleConnect = async (type: 'serial' | 'usb') => {
        const connection = type === 'serial' ? await connectSerial() : await connectUSB();
        if (connection) {
            setPrinterConnected(true);
        }
    };

    const savePrinters = (printers: TerminalPrinter[]) => {
        setTerminalPrinters(printers);
        localStorage.setItem('pos_terminal_printers', JSON.stringify(printers));
    };

    const addPrinter = () => {
        if (!newPrinter.name) return;
        const printer: TerminalPrinter = {
            id: Date.now().toString(),
            name: newPrinter.name,
            type: newPrinter.type as any,
            role: newPrinter.role as any,
        };
        if (newPrinter.type === 'usb') {
            const [vid, pid] = newPrinter.vid ? newPrinter.vid.split(':') : ['default', 'default'];
            printer.vid = vid;
            printer.pid = pid;
        } else {
            printer.ip = newPrinter.ip || '192.168.1.100';
        }

        savePrinters([...terminalPrinters, printer]);
        setIsAddingPrinter(false);
        setNewPrinter({ type: 'usb', role: 'all', name: '' });
    };

    const removePrinter = (id: string) => {
        savePrinters(terminalPrinters.filter(p => p.id !== id));
    };

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-surface/90 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                {/* Header */}
                <div className="p-8 pb-6 border-b border-border-subtle flex justify-between items-center bg-gradient-to-b from-primary/5 to-transparent">
                    <div>
                        <h3 className="text-xl font-black text-text-main uppercase tracking-tighter">{title}</h3>
                        <p className="text-[10px] text-primary uppercase font-black tracking-[0.2em] mt-1">Control Hub</p>
                    </div>
                    <button onClick={onClose} className="size-10 flex items-center justify-center bg-surface-lighter rounded-full text-text-muted hover:text-text-main transition-colors cursor-pointer border border-border-subtle">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-8 pt-6 space-y-6 max-h-[70vh] overflow-y-auto no-scrollbar">
                    {/* Status Indicator */}
                    <div className={`p-4 rounded-2xl flex items-center gap-4 border transition-all duration-500 ${printerConnected
                        ? 'bg-green-500/10 border-green-500/20 shadow-[0_0_20px_rgba(34,197,94,0.1)]'
                        : 'bg-danger/5 border-danger/10'
                        }`}>
                        <div className={`size-12 rounded-full flex items-center justify-center ${printerConnected ? 'bg-green-500 text-black' : 'bg-danger/10 text-danger'
                            }`}>
                            {printerConnected ? <CheckCircle2 className="w-6 h-6" /> : <Usb className="w-6 h-6" />}
                        </div>
                        <div>
                            <p className="text-[9px] font-black uppercase tracking-widest text-text-muted mb-0.5">Hardware Link</p>
                            <p className={`text-sm font-black uppercase tracking-tight ${printerConnected ? 'text-green-500' : 'text-text-main'}`}>
                                {printerConnected ? 'SYSTEM ACTIVE' : 'OFFLINE'}
                            </p>
                        </div>
                    </div>

                    {/* Automation Controls */}
                    {(onToggleSound || onToggleAutoPrint) && (
                        <div className="space-y-3">
                            <p className="text-[9px] font-black uppercase tracking-widest text-text-muted ml-1">Automation Rules</p>
                            <div className="grid grid-cols-2 gap-3">
                                {onToggleSound && (
                                    <button
                                        onClick={onToggleSound}
                                        className={`flex flex-col items-center justify-center gap-2 p-4 rounded-3xl border transition-all ${soundEnabled ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-surface-lighter border-border-subtle text-text-muted'
                                            }`}
                                    >
                                        {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                                        <span className="text-[8px] font-black uppercase tracking-widest">{soundEnabled ? 'Sound On' : 'Muted'}</span>
                                    </button>
                                )}
                                {onToggleAutoPrint && (
                                    <button
                                        onClick={onToggleAutoPrint}
                                        className={`flex flex-col items-center justify-center gap-2 p-4 rounded-3xl border transition-all ${autoPrintEnabled ? 'bg-orange-500/10 border-orange-500/20 text-orange-500' : 'bg-surface-lighter border-border-subtle text-text-muted'
                                            }`}
                                    >
                                        {autoPrintEnabled ? <Zap className="w-5 h-5" /> : <ZapOff className="w-5 h-5" />}
                                        <span className="text-[8px] font-black uppercase tracking-widest">{autoPrintEnabled ? 'Auto Print' : 'Manual'}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Terminal Printers Configuration (Local Server) */}
                    {features.directPrinting && (
                        <div className="pt-4 border-t border-border-subtle space-y-6">
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-2">
                                    <span className="size-1.5 bg-green-500 rounded-full animate-pulse"></span>
                                    <p className="text-[11px] text-text-main font-black uppercase tracking-[0.2em]">Terminal Printers</p>
                                </div>
                                <button
                                    onClick={() => setIsAddingPrinter(!isAddingPrinter)}
                                    className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-primary hover:text-primary/80 transition-colors cursor-pointer"
                                >
                                    {isAddingPrinter ? <X size={14} /> : <Plus size={14} />}
                                    {isAddingPrinter ? 'Cancel' : 'Add Printer'}
                                </button>
                            </div>

                            {/* Add Printer Form */}
                            {isAddingPrinter && (
                                <div className="p-4 bg-surface-lighter border border-primary/20 rounded-2xl mb-4 space-y-4 animate-in slide-in-from-top-2">
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest ml-1">Name</label>
                                            <input
                                                type="text"
                                                placeholder="Grill Printer"
                                                className="w-full bg-surface border border-border-subtle rounded-xl p-2.5 text-xs text-text-main focus:outline-none focus:border-primary transition-colors"
                                                value={newPrinter.name}
                                                onChange={e => setNewPrinter({ ...newPrinter, name: e.target.value })}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest ml-1">Role</label>
                                            <select
                                                className="w-full bg-surface border border-border-subtle rounded-xl p-2.5 text-xs text-text-main focus:outline-none focus:border-primary transition-colors"
                                                value={newPrinter.role}
                                                onChange={e => setNewPrinter({ ...newPrinter, role: e.target.value as any })}
                                            >
                                                <option value="customer">Customer Bill</option>
                                                <option value="kot">K.O.T (Kitchen)</option>
                                                <option value="all">Dual Role</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest ml-1">Type</label>
                                            <select
                                                className="w-full bg-surface border border-border-subtle rounded-xl p-2.5 text-xs text-text-main focus:outline-none focus:border-primary transition-colors"
                                                value={newPrinter.type}
                                                onChange={e => setNewPrinter({ ...newPrinter, type: e.target.value as any })}
                                            >
                                                <option value="usb">Direct USB</option>
                                                <option value="network">Network IP</option>
                                            </select>
                                        </div>
                                        <div className="space-y-1">
                                            {newPrinter.type === 'usb' ? (
                                                <>
                                                    <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest ml-1">Select USB</label>
                                                    <select
                                                        className="w-full bg-surface border border-border-subtle rounded-xl p-2.5 text-xs text-text-main focus:outline-none focus:border-primary transition-colors"
                                                        value={newPrinter.vid || ''}
                                                        onChange={e => setNewPrinter({ ...newPrinter, vid: e.target.value })}
                                                    >
                                                        <option value="">Choose Device...</option>
                                                        {availableUsbPrinters.map((p, i) => (
                                                            <option key={i} value={`${p.vid}:${p.pid}`}>{p.name}</option>
                                                        ))}
                                                    </select>
                                                </>
                                            ) : (
                                                <>
                                                    <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest ml-1">IP Address</label>
                                                    <input
                                                        type="text"
                                                        placeholder="192.168.1.100"
                                                        className="w-full bg-surface border border-border-subtle rounded-xl p-2.5 text-xs text-text-main focus:outline-none focus:border-primary transition-colors"
                                                        value={newPrinter.ip || ''}
                                                        onChange={e => setNewPrinter({ ...newPrinter, ip: e.target.value })}
                                                    />
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    <button
                                        onClick={addPrinter}
                                        disabled={!newPrinter.name}
                                        className="w-full p-2.5 bg-primary text-black rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer"
                                    >
                                        Register Hardware
                                    </button>
                                </div>
                            )}

                            {/* Printer List */}
                            <div className="space-y-2">
                                {terminalPrinters.length === 0 ? (
                                    <div className="p-6 border border-border-subtle border-dashed rounded-3xl text-center">
                                        <Usb className="w-8 h-8 text-text-muted/30 mx-auto mb-2" />
                                        <p className="text-[9px] text-text-muted font-black uppercase tracking-widest">No local printers configured</p>
                                    </div>
                                ) : (
                                    terminalPrinters.map(printer => (
                                        <div key={printer.id} className="flex flex-col gap-2 p-4 bg-surface-lighter border border-border-subtle rounded-2xl group">
                                            <div className="flex justify-between items-center">
                                                <div className="flex items-center gap-2">
                                                    {printer.type === 'usb' ? <Usb size={14} className="text-primary" /> : <Wifi size={14} className="text-orange-500" />}
                                                    <span className="text-[11px] font-black text-text-main uppercase tracking-tight">{printer.name}</span>
                                                </div>
                                                <button onClick={() => removePrinter(printer.id)} className="text-red-500/50 hover:text-red-500 transition-colors cursor-pointer">
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                            <div className="flex justify-between items-center">
                                                <span className="inline-block px-2 py-0.5 rounded-lg text-[7px] font-black uppercase tracking-widest bg-surface border border-border-subtle text-text-muted">
                                                    {printer.role === 'customer' ? 'Customer' : printer.role === 'kot' ? 'Kitchen' : 'All Roles'}
                                                </span>
                                                <span className="text-[9px] font-mono text-text-muted/60">
                                                    {printer.type === 'usb' ? (printer.vid === 'default' ? 'AUTO' : `VID:${printer.vid}`) : printer.ip}
                                                </span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {/* Basic Connection Methods (Fallback) */}
                    <div className="space-y-3 pt-4 border-t border-border-subtle">
                        <p className="text-[9px] font-black uppercase tracking-widest text-text-muted ml-1">Legacy Hookup</p>
                        <div className="grid grid-cols-1 gap-2">
                            <button
                                onClick={() => handleConnect('serial')}
                                className="group flex items-center justify-between p-4 bg-surface-lighter border border-border-subtle rounded-2xl hover:bg-surface-light transition-all cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <Smartphone className="w-4 h-4 text-text-muted group-hover:text-primary" />
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Serial / COM</span>
                                </div>
                                <div className="text-[8px] text-text-muted font-bold uppercase tracking-widest">vCom</div>
                            </button>

                            <button
                                onClick={() => handleConnect('usb')}
                                className="group flex items-center justify-between p-4 bg-surface-lighter border border-border-subtle rounded-2xl hover:bg-surface-light transition-all cursor-pointer"
                            >
                                <div className="flex items-center gap-3">
                                    <Usb className="w-4 h-4 text-text-muted group-hover:text-primary" />
                                    <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Direct USB</span>
                                </div>
                                <div className="text-[8px] text-text-muted font-bold uppercase tracking-widest">Native</div>
                            </button>
                        </div>
                    </div>
                </div>

                <div className="p-8 pt-2">
                    <button
                        onClick={onClose}
                        className="w-full py-5 bg-primary text-black font-black uppercase text-[10px] tracking-[0.2em] rounded-3xl hover:bg-primary/90 shadow-lg shadow-primary/10 transition-all cursor-pointer"
                    >
                        Save Hardware Setup
                    </button>
                </div>
            </div>
        </div>
    );
};

