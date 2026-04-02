import React, { useState } from 'react';
import { ShieldCheck, Hash, EyeOff, Eye } from 'lucide-react';

interface MaintenanceProtocolProps {
    role: string;
    maintenancePin: string;
    setMaintenancePin: (pin: string) => void;
}

const MaintenanceProtocol: React.FC<MaintenanceProtocolProps> = ({ role, maintenancePin, setMaintenancePin }) => {
    const [showPin, setShowPin] = useState(false);

    if (role !== 'superadmin') return null;

    return (
        <div className="p-6 bg-red-500/5 rounded-2xl border border-red-500/10 space-y-6">
            <div className="flex items-center justify-between">
                <h3 className="text-red-500 font-black uppercase text-xs tracking-widest flex items-center gap-2">
                    <ShieldCheck className="size-4" />
                    Maintenance Protocol
                </h3>
                <div className="bg-red-500/10 text-red-500 text-[8px] font-black px-2 py-1 rounded-full border border-red-500/20 uppercase">
                    Superadmin Only
                </div>
            </div>

            <div className="space-y-4">
                <div className="space-y-2">
                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Master Security Pin</label>
                    <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-text-muted group-focus-within:text-primary transition-colors">
                            <Hash size={16} />
                        </div>
                        <input
                            type={showPin ? "text" : "password"}
                            maxLength={6}
                            value={maintenancePin}
                            onChange={(e) => setMaintenancePin(e.target.value)}
                            placeholder="Enter New 4-6 Digit PIN"
                            className="w-full bg-surface border border-border-subtle rounded-xl py-4 pl-12 pr-12 text-text-main font-bold text-lg outline-none focus:border-red-500 transition-all placeholder:text-[10px] placeholder:font-black placeholder:uppercase placeholder:tracking-widest"
                        />
                        <button
                            type="button"
                            onClick={() => setShowPin(!showPin)}
                            className="absolute inset-y-0 right-0 pr-4 flex items-center text-text-muted hover:text-primary transition-colors cursor-pointer"
                        >
                            {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>
                    <p className="text-[9px] text-text-muted font-medium italic mt-1 px-1 leading-relaxed">
                        This PIN is required for critical operations like resetting counters, deleting logs, or changing sensitive terminal settings.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default MaintenanceProtocol;
