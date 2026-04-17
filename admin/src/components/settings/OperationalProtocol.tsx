import React from 'react';
import { ShieldCheck, UtensilsCrossed, UserCheck, LayoutGrid } from 'lucide-react';

interface OperationalProtocolProps {
    settings: any;
    setSettings: (settings: any) => void;
}

const OperationalProtocol: React.FC<OperationalProtocolProps> = ({ settings, setSettings }) => {
    return (
        <div className="bg-surface border border-border-subtle rounded-[1.5rem] md:rounded-[2.5rem] p-5 md:p-8 shadow-2xl flex flex-col">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-border-subtle">
                <div className="flex items-center gap-3">
                    <ShieldCheck className="text-primary size-6" />
                    <h2 className="text-lg md:text-xl font-black text-text-main uppercase tracking-tight">Operational Protocol</h2>
                </div>
                <div className="bg-primary/10 text-primary text-[8px] font-black px-3 py-1.5 rounded-full border border-primary/20 uppercase tracking-widest hidden sm:block">
                    Verification Engine
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Customer Method Verification */}
                <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-4 flex flex-col">
                    <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center gap-2 mb-2">
                        <UtensilsCrossed className="size-4 text-primary" />
                        Customer Order Verification
                    </h3>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between p-3 bg-surface-lighter rounded-xl border border-border-subtle">
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Delivery Orders</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settings.orderVerification?.delivery}
                                    onChange={(e) => setSettings({
                                        ...settings,
                                        orderVerification: { ...settings.orderVerification, delivery: e.target.checked }
                                    })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-lighter border border-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-gray-400 peer-checked:after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary shadow-inner"></div>
                            </label>
                        </div>

                        <div className="flex items-center justify-between p-3 bg-surface-lighter rounded-xl border border-border-subtle">
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Pickup Orders</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settings.orderVerification?.pickup}
                                    onChange={(e) => setSettings({
                                        ...settings,
                                        orderVerification: { ...settings.orderVerification, pickup: e.target.checked }
                                    })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>

                        <div className="flex items-center justify-between p-3 bg-surface-lighter rounded-xl border border-border-subtle">
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Dine-in Orders</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settings.orderVerification?.dineIn}
                                    onChange={(e) => setSettings({
                                        ...settings,
                                        orderVerification: { ...settings.orderVerification, dineIn: e.target.checked }
                                    })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary"></div>
                            </label>
                        </div>

                        <div className="flex items-center justify-between p-3 bg-primary/5 rounded-xl border border-primary/20">
                            <span className="text-[10px] font-black text-primary uppercase tracking-widest">Counter Kiosk Orders</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settings.orderVerification?.counter}
                                    onChange={(e) => setSettings({
                                        ...settings,
                                        orderVerification: { ...settings.orderVerification, counter: e.target.checked }
                                    })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-lighter border border-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-gray-400 peer-checked:after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary shadow-inner"></div>
                            </label>
                        </div>
                    </div>
                </div>

                {/* Staff Verification */}
                <div className="p-6 bg-surface-light rounded-2xl border border-border-subtle space-y-6 flex flex-col justify-between h-full">
                    <div className="space-y-4">
                        <h3 className="text-text-main font-black uppercase text-xs tracking-widest flex items-center gap-2 mb-2">
                            <UserCheck className="size-4 text-primary" />
                            Admin / Staff Verification
                        </h3>

                        <div className="flex items-center justify-between p-4 bg-surface-lighter rounded-xl border border-border-subtle group hover:border-primary/30 transition-all">
                            <div className="space-y-1">
                                <span className="text-[10px] font-black text-text-main uppercase tracking-widest block">Counter Staff Verification</span>
                                <p className="text-[9px] text-text-muted font-medium">Verify orders placed via Order Taker page</p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={settings.orderVerification?.staff}
                                    onChange={(e) => setSettings({
                                        ...settings,
                                        orderVerification: { ...settings.orderVerification, staff: e.target.checked }
                                    })}
                                    className="sr-only peer"
                                />
                                <div className="w-10 h-5.5 bg-surface-lighter border border-border-subtle peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-gray-400 peer-checked:after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-primary shadow-inner"></div>
                            </label>
                        </div>
                    </div>

                    <div className="p-4 bg-primary/5 rounded-xl border border-primary/10 border-dashed">
                        <p className="text-[9px] text-primary/60 font-black uppercase tracking-widest text-center leading-relaxed">
                            Note: If enabled, all staff-placed orders will require approval in the Order Log before hitting the kitchen.
                        </p>
                    </div>

                    {/* Default Status Selection */}
                    <div className="space-y-3 pt-4 border-t border-border-subtle/50">
                        <div className="flex flex-col gap-2">
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest block">Default New Order Status</span>
                            <div className="relative group/status">
                                <select
                                    value={settings.defaultOrderStatus || 'pending'}
                                    onChange={(e) => setSettings({ ...settings, defaultOrderStatus: e.target.value })}
                                    className="w-full bg-surface-lighter border border-border-subtle text-text-main text-[10px] font-black uppercase tracking-widest rounded-xl py-3 px-4 outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/10 transition-all cursor-pointer appearance-none"
                                >
                                    <option value="pending">Pending</option>
                                    <option value="verifying">Verifying</option>
                                    <option value="cooking">Cooking</option>
                                    <option value="ready">Ready</option>
                                    <option value="out_for_delivery">Out for Delivery</option>
                                    <option value="on_hold">On Hold</option>
                                    <option value="waiting_payment">Waiting Payment</option>
                                    <option value="completed">Completed</option>
                                </select>
                                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-text-muted group-hover/status:text-primary transition-colors">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                                </div>
                            </div>
                            <p className="text-[8px] text-text-muted font-medium italic">Initial status assigned to orders from the Order Taker page.</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default OperationalProtocol;
