import React from 'react';
import { useConfig } from '../../context/ConfigContext';
import { connectSerial, connectUSB, isPrinterActive } from '../../utils/printer';
import { X, Utensils, ShoppingBag, Bike, Smartphone, Usb, RefreshCw } from 'lucide-react';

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
    const [, setRefresh] = React.useState(0); // Used to force re-render on connection

    React.useEffect(() => {
        setLocalSettings(settings);
    }, [settings]);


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

                <div className="p-8 pt-6 space-y-8 max-h-[60vh] overflow-y-auto no-scrollbar">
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
                            {/* Counter Printer Row */}
                            <div>
                                <div className="flex items-center gap-2 mb-4">
                                    <span className={`size-1.5 ${isPrinterActive('counter') ? 'bg-green-500' : 'bg-red-500'} rounded-full animate-pulse`}></span>
                                    <p className="text-[11px] text-text-main font-black uppercase tracking-[0.2em]">Counter Hardware</p>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        onClick={async () => {
                                            const port = await connectSerial('counter');
                                            if (port) setRefresh(prev => prev + 1);
                                        }}
                                        className={`py-4 border-2 ${isPrinterActive('counter') ? 'border-green-500/50 bg-green-500/10 text-green-500' : 'border-border-subtle bg-surface-light text-text-muted'} rounded-2xl flex flex-col items-center justify-center gap-2 hover:bg-surface-lighter transition-all cursor-pointer`}
                                    >
                                        <Smartphone className="w-[18px] h-[18px]" />
                                        <span className="text-[8px] font-black uppercase tracking-widest text-center">
                                            Serial / COM Port
                                        </span>
                                    </button>

                                    <button
                                        onClick={async () => {
                                            const device = await connectUSB('counter');
                                            if (device) setRefresh(prev => prev + 1);
                                        }}
                                        className={`py-4 border-2 ${isPrinterActive('counter') ? 'border-green-500/50 bg-green-500/10 text-green-500' : 'border-border-subtle bg-surface-light text-text-muted'} rounded-2xl flex flex-col items-center justify-center gap-2 hover:bg-surface-lighter transition-all cursor-pointer`}
                                    >
                                        <Usb className="w-[18px] h-[18px]" />
                                        <span className="text-[8px] font-black uppercase tracking-widest text-center">
                                            Direct USB
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {/* Kitchen Printer Row */}
                            <div>
                                <div className="flex items-center gap-2 mb-4">
                                    <span className={`size-1.5 ${isPrinterActive('kitchen') ? 'bg-orange-500' : 'bg-red-500'} rounded-full animate-pulse`}></span>
                                    <p className="text-[11px] text-text-main font-black uppercase tracking-[0.2em]">Kitchen Hardware</p>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        onClick={async () => {
                                            const port = await connectSerial('kitchen');
                                            if (port) setRefresh(prev => prev + 1);
                                        }}
                                        className={`py-4 border-2 ${isPrinterActive('kitchen') ? 'border-orange-500/50 bg-orange-500/10 text-orange-500' : 'border-border-subtle bg-surface-light text-text-muted'} rounded-2xl flex flex-col items-center justify-center gap-2 hover:bg-surface-lighter transition-all cursor-pointer`}
                                    >
                                        <Smartphone className="w-[18px] h-[18px]" />
                                        <span className="text-[8px] font-black uppercase tracking-widest text-center">
                                            Serial / COM Port
                                        </span>
                                    </button>

                                    <button
                                        onClick={async () => {
                                            const device = await connectUSB('kitchen');
                                            if (device) setRefresh(prev => prev + 1);
                                        }}
                                        className={`py-4 border-2 ${isPrinterActive('kitchen') ? 'border-orange-500/50 bg-orange-500/10 text-orange-500' : 'border-border-subtle bg-surface-light text-text-muted'} rounded-2xl flex flex-col items-center justify-center gap-2 hover:bg-surface-lighter transition-all cursor-pointer`}
                                    >
                                        <Usb className="w-[18px] h-[18px]" />
                                        <span className="text-[8px] font-black uppercase tracking-widest text-center">
                                            Direct USB
                                        </span>
                                    </button>
                                </div>
                            </div>

                            <div className="mt-4 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-2xl">
                                <p className="text-[9px] text-yellow-500 font-bold uppercase mb-2">Multi-Printer Setup:</p>
                                <ul className="text-[8px] text-text-muted space-y-1 list-disc pl-3">
                                    <li>Connect <b>Counter</b> printer for receipts.</li>
                                    <li>Connect <b>Kitchen</b> printer for KOT.</li>
                                    <li>If using USB, use <b>Zadig</b> to replace driver with <b>WinUSB</b> for each.</li>
                                </ul>
                            </div>

                            <p className="text-[8px] text-text-muted mt-3 text-center leading-relaxed">
                                {isPrinterActive('counter') || isPrinterActive('kitchen')
                                    ? 'PRINTERS ACTIVE: Automated routing enabled.'
                                    : 'Connect hardware to bypass browser print dialog.'}
                            </p>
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
