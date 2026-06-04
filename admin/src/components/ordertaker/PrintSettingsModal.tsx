import React from 'react';
import { useConfig } from '../../context/ConfigContext';
import { X, Utensils, ShoppingBag, Bike, Smartphone, Usb, RefreshCw, Printer as PrinterIcon, Plus, Trash2, Wifi, ClipboardList } from 'lucide-react';

export interface PrintSettings {
    receipt: {
        dine_in: boolean;
        pickup: boolean;
        delivery: boolean;
        kiosk: boolean;
    };
    kot: {
        dine_in: boolean;
        pickup: boolean;
        delivery: boolean;
        kiosk: boolean;
    };
    printOnUpdate: boolean;
    askEverytime?: boolean;
}

export interface TerminalPrinter {
    id: string;
    name: string;
    type: 'usb' | 'network';
    vid?: string;
    pid?: string;
    ip?: string;
    role: 'customer' | 'kot' | 'all';
}

interface PrintSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    settings: PrintSettings;
    onSave: (settings: PrintSettings) => void;
}

export const PrintSettingsModal: React.FC<PrintSettingsModalProps> = ({
    isOpen,
    onClose,
    settings,
    onSave
}) => {
    const { features } = useConfig();
    const [localSettings, setLocalSettings] = React.useState<PrintSettings>(settings);

    // Multi-Printer State
    const [terminalPrinters, setTerminalPrinters] = React.useState<TerminalPrinter[]>([]);
    const [availableUsbPrinters, setAvailableUsbPrinters] = React.useState<any[]>([]);
    const [isAddingPrinter, setIsAddingPrinter] = React.useState(false);
    const [newPrinter, setNewPrinter] = React.useState<Partial<TerminalPrinter>>({ type: 'usb', role: 'customer', name: '' });

    const [autoPrintKOT, setAutoPrintKOT] = React.useState(() => {
        return localStorage.getItem('orders_auto_print_kot') === 'true';
    });

    React.useEffect(() => {
        setLocalSettings(settings);
    }, [settings]);

    React.useEffect(() => {
        if (isOpen) {
            // Load local printers
            try {
                const stored = localStorage.getItem('pos_terminal_printers');
                if (stored) {
                    setTerminalPrinters(JSON.parse(stored));
                }
            } catch (e) { }

            // Fetch USB printers from Electron
            fetch('http://localhost:3001/printers/usb')
                .then(res => res.json())
                .then(data => {
                    if (data.success) setAvailableUsbPrinters(data.printers);
                })
                .catch(() => console.warn('Could not fetch USB printers (Ensure Electron is running)'));
        }
    }, [isOpen]);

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
        setNewPrinter({ type: 'usb', role: 'customer', name: '' });
    };

    const removePrinter = (id: string) => {
        savePrinters(terminalPrinters.filter(p => p.id !== id));
    };


    if (!isOpen) return null;

    const toggle = (category: 'receipt' | 'kot', key: keyof PrintSettings['receipt']) => {
        const newSettings = {
            ...localSettings,
            [category]: {
                ...localSettings[category],
                [key]: !localSettings[category][key]
            }
        };
        setLocalSettings(newSettings);
        onSave(newSettings);
    };

    const orderTypes = [
        { key: 'dine_in', label: 'Dine In / Table', Icon: Utensils },
        { key: 'pickup', label: 'Self Pickup', Icon: ShoppingBag },
        { key: 'delivery', label: 'Home Delivery', Icon: Bike },
        { key: 'kiosk', label: 'Self Kiosk', Icon: Smartphone },
    ];

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/80 backdrop-blur-sm" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
                <div className="p-8 pb-4 border-b border-border-subtle flex justify-between items-center bg-surface">
                    <div>
                        <h3 className="text-xl font-black text-text-main uppercase tracking-tighter">Print Protocol</h3>
                        <p className="text-[10px] text-text-muted uppercase font-bold tracking-widest">Global Automation Rules</p>
                    </div>
                    <button onClick={onClose} className="size-10 flex items-center justify-center bg-surface-light rounded-full text-text-muted hover:text-text-main transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-8 pt-6 space-y-8 max-h-[70vh] overflow-y-auto no-scrollbar">
                    {/* Printer Automation */}
                    <div className="space-y-6">
                        <div>
                            <div className="flex items-center gap-2 mb-4">
                                <span className="size-1.5 bg-yellow-500 rounded-full animate-pulse"></span>
                                <p className="text-[11px] text-text-main font-black uppercase tracking-[0.2em]">Order Automation</p>
                            </div>
                            <div className="flex flex-col gap-3">
                                <div className="flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl">
                                    <div className="flex items-center gap-3">
                                        <ClipboardList className={`w-[18px] h-[18px] ${autoPrintKOT ? 'text-primary' : 'text-text-muted'}`} />
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Auto-Print KOT</span>
                                            <span className="text-[7px] text-text-muted/60 uppercase font-bold tracking-widest leading-none mt-1">Automatically print upon order arrival</span>
                                        </div>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={autoPrintKOT}
                                            onChange={(e) => {
                                                const val = e.target.checked;
                                                setAutoPrintKOT(val);
                                                localStorage.setItem('orders_auto_print_kot', String(val));
                                            }}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-surface-lighter rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-yellow-500 border border-border-subtle"></div>
                                    </label>
                                </div>

                                <div className="flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl">
                                    <div className="flex items-center gap-3">
                                        <PrinterIcon className={`w-[18px] h-[18px] ${localSettings.askEverytime ? 'text-primary' : 'text-text-muted'}`} />
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Ask Everytime</span>
                                            <span className="text-[7px] text-text-muted/60 uppercase font-bold tracking-widest leading-none mt-1">Prompt for print options on checkout</span>
                                        </div>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={localSettings.askEverytime || false}
                                            onChange={(e) => {
                                                const val = e.target.checked;
                                                const newSettings = { ...localSettings, askEverytime: val };
                                                setLocalSettings(newSettings);
                                                onSave(newSettings);
                                            }}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-surface-lighter rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary border border-border-subtle"></div>
                                    </label>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Customer Receipt Section */}
                    <div>
                        <div className="flex items-center gap-2 mb-4">
                            <span className="size-1.5 bg-primary rounded-full animate-pulse"></span>
                            <p className="text-[11px] text-text-main font-black uppercase tracking-[0.2em]">Customer Bistro Slip</p>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                            {orderTypes.map((item) => (
                                <div key={`receipt-${item.key}`} className="flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl">
                                    <div className="flex items-center gap-3">
                                        <item.Icon className="text-text-muted w-[18px] h-[18px]" />
                                        <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">{item.label}</span>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={localSettings.receipt?.[item.key as keyof PrintSettings['receipt']] || false}
                                            onChange={() => toggle('receipt', item.key as keyof PrintSettings['receipt'])}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-surface-lighter rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary border border-border-subtle"></div>
                                    </label>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* KOT Section */}
                    <div>
                        <div className="flex items-center gap-2 mb-4">
                            <span className="size-1.5 bg-orange-500 rounded-full animate-pulse"></span>
                            <p className="text-[11px] text-text-main font-black uppercase tracking-[0.2em]">Kitchen Order Ticket (K.O.T)</p>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                            {orderTypes.map((item) => (
                                <div key={`kot-${item.key}`} className="flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl">
                                    <div className="flex items-center gap-3">
                                        <item.Icon className="text-text-muted w-[18px] h-[18px]" />
                                        <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">{item.label}</span>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={localSettings.kot?.[item.key as keyof PrintSettings['kot']] || false}
                                            onChange={() => toggle('kot', item.key as keyof PrintSettings['kot'])}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-surface-lighter rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-orange-500 border border-border-subtle"></div>
                                    </label>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Cloud Relay Section */}
                    <div className="space-y-6">
                        <div>
                            <div className="flex items-center gap-2 mb-4">
                                <span className="size-1.5 bg-purple-500 rounded-full animate-pulse"></span>
                                <p className="text-[11px] text-text-main font-black uppercase tracking-[0.2em]">Cloud Relay Protocol</p>
                            </div>
                            <div className="flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl">
                                <div className="flex items-center gap-3">
                                    <Smartphone className="text-text-muted w-[18px] h-[18px]" />
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Enable Cloud Relay</span>
                                        <span className="text-[7px] text-text-muted/60 uppercase font-bold tracking-widest leading-none mt-1">(Requires background script on PC)</span>
                                    </div>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={(localSettings as any).useCloudRelay || false}
                                        onChange={() => {
                                            const newSettings = { ...localSettings, useCloudRelay: !(localSettings as any).useCloudRelay };
                                            setLocalSettings(newSettings);
                                            onSave(newSettings as any);
                                        }}
                                        className="sr-only peer"
                                    />
                                    <div className="w-9 h-5 bg-surface-lighter rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-500 border border-border-subtle"></div>
                                </label>
                            </div>
                        </div>
                    </div>

                    {/* Update Protocol Section */}
                    <div className="space-y-6">
                        <div>
                            <div className="flex items-center gap-2 mb-4">
                                <span className="size-1.5 bg-blue-500 rounded-full animate-pulse"></span>
                                <p className="text-[11px] text-text-main font-black uppercase tracking-[0.2em]">Update Protocol</p>
                            </div>
                            <div className="flex items-center justify-between p-4 bg-surface-light border border-border-subtle rounded-2xl">
                                <div className="flex items-center gap-3">
                                    <RefreshCw className="text-text-muted w-[18px] h-[18px]" />
                                    <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Re-print on Order Update</span>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={localSettings.printOnUpdate}
                                        onChange={() => {
                                            const newSettings = { ...localSettings, printOnUpdate: !localSettings.printOnUpdate };
                                            setLocalSettings(newSettings);
                                            onSave(newSettings);
                                        }}
                                        className="sr-only peer"
                                    />
                                    <div className="w-9 h-5 bg-surface-lighter rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-500 border border-border-subtle"></div>
                                </label>
                            </div>
                        </div>
                    </div>


                    {features.directPrinting && (
                        <div className="pt-4 border-t border-border-subtle space-y-6">
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-2">
                                    <span className="size-1.5 bg-green-500 rounded-full animate-pulse"></span>
                                    <p className="text-[11px] text-text-main font-black uppercase tracking-[0.2em]">Terminal Printers</p>
                                </div>
                                <button
                                    onClick={() => setIsAddingPrinter(!isAddingPrinter)}
                                    className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-primary hover:text-primary/80 transition-colors"
                                >
                                    {isAddingPrinter ? <X size={14} /> : <Plus size={14} />}
                                    {isAddingPrinter ? 'Cancel' : 'Add Printer'}
                                </button>
                            </div>

                            {/* Add Printer Form */}
                            {isAddingPrinter && (
                                <div className="p-4 bg-surface-light border border-primary/20 rounded-2xl mb-4 space-y-4 animate-in slide-in-from-top-2">
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest">Printer Name</label>
                                            <input
                                                type="text"
                                                placeholder="e.g. Counter, Kitchen Grill"
                                                className="w-full bg-surface border border-border-subtle rounded-xl p-2.5 text-xs text-text-main focus:outline-none focus:border-primary transition-colors"
                                                value={newPrinter.name}
                                                onChange={e => setNewPrinter({ ...newPrinter, name: e.target.value })}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest">Purpose / Role</label>
                                            <select
                                                className="w-full bg-surface border border-border-subtle rounded-xl p-2.5 text-xs text-text-main focus:outline-none focus:border-primary transition-colors"
                                                value={newPrinter.role}
                                                onChange={e => setNewPrinter({ ...newPrinter, role: e.target.value as any })}
                                            >
                                                <option value="customer">Customer Receipt</option>
                                                <option value="kot">K.O.T (Kitchen)</option>
                                                <option value="all">Both</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest">Protocol Type</label>
                                            <select
                                                className="w-full bg-surface border border-border-subtle rounded-xl p-2.5 text-xs text-text-main focus:outline-none focus:border-primary transition-colors"
                                                value={newPrinter.type}
                                                onChange={e => setNewPrinter({ ...newPrinter, type: e.target.value as any })}
                                            >
                                                <option value="usb">Direct USB</option>
                                                <option value="network">Network (IP)</option>
                                            </select>
                                        </div>
                                        <div className="space-y-1">
                                            {newPrinter.type === 'usb' ? (
                                                <>
                                                    <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest">Select Device</label>
                                                    <select
                                                        className="w-full bg-surface border border-border-subtle rounded-xl p-2.5 text-xs text-text-main focus:outline-none focus:border-primary transition-colors"
                                                        value={newPrinter.vid || ''}
                                                        onChange={e => setNewPrinter({ ...newPrinter, vid: e.target.value })}
                                                    >
                                                        <option value="">-- Choose USB Printer --</option>
                                                        {availableUsbPrinters.map((p, i) => (
                                                            <option key={i} value={`${p.vid}:${p.pid}`}>{p.name}</option>
                                                        ))}
                                                    </select>
                                                </>
                                            ) : (
                                                <>
                                                    <label className="text-[10px] text-text-muted font-bold uppercase tracking-widest">Printer IP Address</label>
                                                    <input
                                                        type="text"
                                                        placeholder="e.g. 192.168.1.100"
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
                                        className="w-full p-2.5 bg-primary text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-primary/90 transition-colors disabled:opacity-50"
                                    >
                                        Save Printer
                                    </button>
                                </div>
                            )}

                            {/* Printer List */}
                            <div className="space-y-2">
                                {terminalPrinters.length === 0 ? (
                                    <div className="p-4 border border-border-subtle border-dashed rounded-2xl text-center">
                                        <PrinterIcon className="w-6 h-6 text-text-muted mx-auto mb-2 opacity-50" />
                                        <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest">No printers configured.</p>
                                        <p className="text-[9px] text-text-muted/70 mt-1">Configure hardware to enable automatic local printing.</p>
                                    </div>
                                ) : (
                                    terminalPrinters.map(printer => (
                                        <div key={printer.id} className="flex flex-col gap-2 p-3 bg-surface-light border border-border-subtle rounded-2xl group">
                                            <div className="flex justify-between items-center">
                                                <div className="flex items-center gap-2">
                                                    {printer.type === 'usb' ? <Usb size={16} className="text-primary" /> : <Wifi size={16} className="text-orange-500" />}
                                                    <span className="text-xs font-black text-text-main tracking-tight">{printer.name}</span>
                                                </div>
                                                <button onClick={() => removePrinter(printer.id)} className="text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                            <div className="flex justify-between items-center">
                                                <span className="inline-block px-2 py-0.5 rounded shadow-sm text-[8px] font-black uppercase tracking-widest bg-surface border border-border-subtle text-text-muted">
                                                    {printer.role === 'customer' ? 'Customer Bill' : printer.role === 'kot' ? 'K.O.T' : 'All Roles'}
                                                </span>
                                                <span className="text-[9px] font-mono text-text-muted">
                                                    {printer.type === 'usb' ? (printer.vid === 'default' ? 'Auto Select' : `VID:${printer.vid}`) : printer.ip}
                                                </span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                </div>

                <div className="p-8 pt-2">
                    <p className="text-[10px] text-primary/80 text-center mt-2 uppercase font-black animate-pulse tracking-[0.2em]">✨ Settings Auto-Saved</p>
                    <p className="text-[8px] text-text-muted/80 text-center mt-4 uppercase font-bold tracking-[0.2em]">Changes affect this terminal immediately</p>
                </div>
            </div>
        </div>
    );
};
