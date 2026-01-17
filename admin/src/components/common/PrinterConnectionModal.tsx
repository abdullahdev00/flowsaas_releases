import React, { useState, useEffect } from 'react';
import { X, Smartphone, Usb, CheckCircle2, Volume2, VolumeX, Zap, ZapOff } from 'lucide-react';
import { connectSerial, connectUSB, isPrinterActive } from '../../utils/printer';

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
    const [printerConnected, setPrinterConnected] = useState(isPrinterActive());

    useEffect(() => {
        setPrinterConnected(isPrinterActive());
    }, [isOpen]);

    if (!isOpen) return null;

    const handleConnect = async (type: 'serial' | 'usb') => {
        const connection = type === 'serial' ? await connectSerial() : await connectUSB();
        if (connection) {
            setPrinterConnected(true);
        }
    };

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-surface/90 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-sm rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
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

                <div className="p-8 pt-6 space-y-6">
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

                    {/* Automation Controls - NEW */}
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

                    {/* Connection Methods */}
                    <div className="space-y-3">
                        <p className="text-[9px] font-black uppercase tracking-widest text-text-muted ml-1">Connect Hardware</p>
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
                        className="w-full py-5 bg-surface-lighter text-text-muted font-black uppercase text-[10px] tracking-[0.2em] rounded-3xl border border-border-subtle hover:bg-surface-light hover:text-text-main transition-all cursor-pointer"
                    >
                        Save & Close
                    </button>
                </div>
            </div>
        </div>
    );
};
