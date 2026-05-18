import React, { useState } from 'react';
import { Layout, CheckCircle2, Shield, X, AlertCircle, Loader2 } from 'lucide-react';

interface KitchenSection {
    id: string;
    name: string;
    categories: string[];
}

interface StationCalibrationModalProps {
    isOpen: boolean;
    onClose: () => void;
    sections: KitchenSection[];
    selectedSectionId: string | null;
    onSelectSection: (id: string | null) => void;
    masterPin: string;
    isHashed?: boolean;
}

import { hashSecurityPin } from '../../utils/security';

export const StationCalibrationModal: React.FC<StationCalibrationModalProps> = ({
    isOpen,
    onClose,
    sections,
    selectedSectionId,
    onSelectSection,
    masterPin,
    isHashed
}) => {
    const [pin, setPin] = useState('');
    const [isVerified, setIsVerified] = useState(false);
    const [error, setError] = useState('');
    const [isVerifying, setIsVerifying] = useState(false);

    if (!isOpen) return null;

    const handleVerifyPin = async () => {
        setIsVerifying(true);
        setError('');
        
        try {
            let isValid = false;
            
            if (isHashed) {
                const hashedInput = await hashSecurityPin(pin);
                isValid = hashedInput === masterPin;
            } else {
                isValid = pin === masterPin;
            }

            if (isValid) {
                setIsVerified(true);
                setError('');
            } else {
                setError('Invalid Master PIN. Contact Store Manager.');
                setPin('');
            }
        } catch (err) {
            setError('Verification failed. Try again.');
            setPin('');
        } finally {
            setIsVerifying(false);
        }
    };

    const handleSelect = (id: string | null) => {
        onSelectSection(id);
        onClose();
    };

    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-300"
            onClick={onClose}
        >
            <div
                className="bg-surface border border-border-subtle rounded-[2.5rem] w-full max-w-xl p-8 shadow-2xl relative animate-in zoom-in-95 duration-300"
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    onClick={onClose}
                    className="absolute top-8 right-8 text-text-muted hover:text-text-main transition-colors p-2 cursor-pointer"
                >
                    <X size={24} />
                </button>

                <div className="mb-8">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                            <Layout size={20} />
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-text-main uppercase tracking-tight">Terminal Calibration</h2>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest">Configure broadcast station for this device</p>
                        </div>
                    </div>
                </div>

                {!isVerified ? (
                    <div className="space-y-6 py-4">
                        <div className="p-6 bg-red-500/5 border border-red-500/10 rounded-3xl flex items-center gap-4">
                            <Shield className="text-red-500 size-8 shrink-0" />
                            <div>
                                <p className="text-xs font-black text-text-main uppercase tracking-tight">Privileged Operation</p>
                                <p className="text-[10px] text-text-muted font-bold uppercase">Master PIN required to change station configuration.</p>
                            </div>
                        </div>

                        <div className="space-y-4">
                            {/* Solid bar input for PIN */}
                            <div className="h-16 w-full bg-surface-light border-2 border-border-subtle rounded-2xl flex items-center justify-center gap-4 px-6 overflow-hidden">
                                {Array.from({ length: 6 }).map((_, i) => (
                                    <div
                                        key={i}
                                        className={`transition-all duration-300 ${pin.length > i
                                                ? 'w-4 h-4 bg-primary scale-110 shadow-[0_0_8px_rgba(212,175,55,1)]'
                                                : 'w-3 h-3 bg-border-subtle'
                                            } rounded-full`}
                                    />
                                ))}
                            </div>

                            <div className="grid grid-cols-3 gap-3">
                                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
                                    <button
                                        key={num}
                                        onClick={() => pin.length < 6 && setPin(prev => prev + num)}
                                        className="py-5 bg-surface-light border border-border-subtle rounded-2xl text-xl font-black text-text-main hover:bg-primary hover:text-black transition-all active:scale-95 cursor-pointer"
                                    >
                                        {num}
                                    </button>
                                ))}
                                <button onClick={() => setPin('')} className="py-5 bg-red-500/10 border border-red-500/20 rounded-2xl text-[10px] font-black text-red-500 uppercase tracking-widest cursor-pointer hover:bg-red-500 hover:text-white transition-colors">Clear</button>
                                <button onClick={() => pin.length < 6 && setPin(prev => prev + '0')} className="py-5 bg-surface-light border border-border-subtle rounded-2xl text-xl font-black text-text-main cursor-pointer hover:bg-primary hover:text-black transition-all active:scale-95">0</button>
                                <button
                                    onClick={handleVerifyPin}
                                    disabled={pin.length < 4 || isVerifying}
                                    className="py-5 bg-primary text-black rounded-2xl text-[10px] font-black uppercase tracking-widest disabled:opacity-50 cursor-pointer flex items-center justify-center"
                                >
                                    {isVerifying ? <Loader2 className="animate-spin size-4" /> : 'Enter'}
                                </button>
                            </div>
                        </div>

                        {error && (
                            <div className="flex items-center gap-2 justify-center text-red-500 animate-bounce">
                                <AlertCircle size={14} />
                                <span className="text-[10px] font-black uppercase tracking-widest">{error}</span>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-6">
                        <div className="p-4 bg-green-500/5 border border-green-500/10 rounded-2xl flex items-center gap-3">
                            <CheckCircle2 className="text-green-500 size-5" />
                            <span className="text-[10px] font-black text-green-500 uppercase tracking-widest">Verification Successful. Choose Station.</span>
                        </div>

                        <div className="grid grid-cols-1 gap-3 max-h-[40vh] overflow-y-auto no-scrollbar pr-2">
                            <button
                                onClick={() => handleSelect(null)}
                                className={`p-5 rounded-3xl border flex items-center justify-between group transition-all ${selectedSectionId === null
                                    ? 'bg-primary border-primary text-black'
                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/50'
                                    }`}
                            >
                                <div className="flex flex-col items-start">
                                    <span className="text-sm font-black uppercase tracking-wide">Master Control</span>
                                    <span className="text-[10px] font-bold opacity-60 uppercase">Shows all categories (Unfiltered)</span>
                                </div>
                                {selectedSectionId === null && <CheckCircle2 size={24} />}
                            </button>

                            {sections.map(section => (
                                <button
                                    key={section.id}
                                    onClick={() => handleSelect(section.id)}
                                    className={`p-5 rounded-3xl border flex items-center justify-between group transition-all ${selectedSectionId === section.id
                                        ? 'bg-primary border-primary text-black'
                                        : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/50'
                                        }`}
                                >
                                    <div className="flex flex-col items-start">
                                        <span className="text-sm font-black uppercase tracking-wide">{section.name}</span>
                                        <span className="text-[10px] font-bold opacity-60 uppercase">Station ID: {section.id.slice(0, 4)}</span>
                                    </div>
                                    {selectedSectionId === section.id && <CheckCircle2 size={24} />}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
