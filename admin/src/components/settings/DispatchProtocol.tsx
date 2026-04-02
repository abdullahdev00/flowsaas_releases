import React from 'react';
import { Truck, UserCheck, History } from 'lucide-react';

interface DispatchProtocolProps {
    settings: any;
    setSettings: (settings: any) => void;
}

const DispatchProtocol: React.FC<DispatchProtocolProps> = ({ settings, setSettings }) => {
    return (
        <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl flex flex-col">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-border-subtle">
                <div className="flex items-center gap-3">
                    <Truck className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Dispatch Protocol</h2>
                </div>
                <div className="bg-primary/10 text-primary text-[8px] font-black px-3 py-1.5 rounded-full border border-primary/20 uppercase tracking-widest hidden sm:block">
                    Logistics Control
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Assignment Mode */}
                <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-6 flex flex-col">
                    <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center gap-2 mb-2">
                        <UserCheck className="size-4 text-primary" />
                        Assignment Mode
                    </h3>
                    
                    <div className="flex flex-col sm:flex-row gap-3">
                        <button
                            type="button"
                            onClick={() => setSettings({
                                ...settings,
                                dispatchSettings: { ...settings.dispatchSettings, assignmentMode: 'admin' }
                            })}
                            className={`flex-1 p-4 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 ${settings.dispatchSettings?.assignmentMode === 'admin'
                                ? 'bg-primary border-primary text-black shadow-lg shadow-primary/20'
                                : 'bg-surface-lighter border-border-subtle text-text-muted hover:border-primary/30'
                                }`}
                        >
                            Admin Assigned
                        </button>
                        <button
                            type="button"
                            onClick={() => setSettings({
                                ...settings,
                                dispatchSettings: { ...settings.dispatchSettings, assignmentMode: 'rider' }
                            })}
                            className={`flex-1 p-4 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 ${settings.dispatchSettings?.assignmentMode === 'rider'
                                ? 'bg-primary border-primary text-black shadow-lg shadow-primary/20'
                                : 'bg-surface-lighter border-border-subtle text-text-muted hover:border-primary/30'
                                }`}
                        >
                            Rider Self-Pick
                        </button>
                    </div>
                    
                    <div className="p-4 bg-primary/5 rounded-xl border border-primary/10 border-dashed mt-auto">
                        <p className="text-[9px] text-primary/60 font-black uppercase tracking-widest text-center leading-relaxed">
                            {settings.dispatchSettings?.assignmentMode === 'admin'
                                ? "Manual override: Staff assigns orders to specific riders."
                                : "Automated: Riders claim 'Ready' orders on a first-come basis."}
                        </p>
                    </div>
                </div>

                {/* Capacity Control */}
                <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-6 flex flex-col h-full">
                    <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center gap-2 mb-2">
                        <History className="size-4 text-primary" />
                        Capacity Control
                    </h3>
                    
                    <div className="space-y-4">
                        <div className="flex items-center justify-between px-1">
                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">
                                Max Active Orders / Rider
                            </label>
                            <span className="text-primary font-black text-xs">{settings.dispatchSettings?.maxActiveOrders || 3} Limit</span>
                        </div>
                        
                        <div className="flex items-center gap-4 bg-surface-lighter p-4 rounded-xl border border-border-subtle group hover:border-primary/30 transition-all">
                            <input
                                type="number"
                                min="1"
                                max="10"
                                value={settings.dispatchSettings?.maxActiveOrders || 3}
                                onChange={(e) => setSettings({
                                    ...settings,
                                    dispatchSettings: { ...settings.dispatchSettings, maxActiveOrders: parseInt(e.target.value) || 1 }
                                })}
                                className="w-16 bg-surface border border-border-subtle rounded-xl p-3 text-text-main text-center font-black text-xl outline-none focus:border-primary transition-all shadow-inner"
                            />
                            <div className="flex-1 space-y-3">
                                <div className="h-2 w-full bg-surface-light rounded-full overflow-hidden border border-border-subtle mt-1">
                                    <div 
                                        className="h-full bg-primary transition-all duration-500 shadow-[0_0_8px_rgba(var(--color-primary),0.3)]" 
                                        style={{ width: `${(settings.dispatchSettings?.maxActiveOrders || 3) * 10}%` }}
                                    ></div>
                                </div>
                                <p className="text-[9px] text-text-muted font-bold uppercase tracking-tight">Streamlining delivery flow</p>
                            </div>
                        </div>
                    </div>

                    <div className="p-4 bg-primary/5 rounded-xl border border-primary/10 border-dashed mt-auto">
                        <p className="text-[9px] text-primary/60 font-black uppercase tracking-widest text-center leading-relaxed">
                            Quality Guard: Prevents riders from hoarding too many orders simultaneously.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};


export default DispatchProtocol;

