import { motion } from 'framer-motion';
import { Rocket, CheckCircle2, Loader2, Server, Globe, Shield } from 'lucide-react';

interface Props {
    clientName: string;
    step: 'initializing' | 'hosting' | 'database' | 'security' | 'complete';
}

export default function ProvisioningStatus({ clientName, step }: Props) {
    const steps = [
        { id: 'initializing', label: 'Initializing Assets', icon: Server },
        { id: 'hosting', label: 'Provisioning Edge Hosting', icon: Globe },
        { id: 'database', label: 'Syncing NoSQL Schemas', icon: Rocket },
        { id: 'security', label: 'Applying SSL & Security', icon: Shield },
    ];

    const currentStepIndex = steps.findIndex((s: any) => s.id === step);

    return (
        <div className="bg-black/40 backdrop-blur-md border border-white/5 rounded-3xl p-6 space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h4 className="text-sm font-black text-white uppercase tracking-tighter">Deploying {clientName}</h4>
                    <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-1">Real-time Instance Provisioning</p>
                </div>
                <div className="flex items-center gap-2">
                    <Loader2 size={16} className="text-gold animate-spin" />
                    <span className="text-[10px] font-black text-gold uppercase tracking-widest italic shake">Live Trace</span>
                </div>
            </div>

            <div className="space-y-4">
                {steps.map((s: any, index: number) => {
                    const isDone = index < currentStepIndex || step === 'complete';
                    const isCurrent = s.id === step;

                    return (
                        <div key={s.id} className={`flex items-center gap-4 transition-opacity ${!isDone && !isCurrent ? 'opacity-30' : 'opacity-100'}`}>
                            <div className={`size-8 rounded-xl border flex items-center justify-center transition-all ${isDone ? 'bg-green-500/20 border-green-500/30 text-green-500' : isCurrent ? 'bg-gold/20 border-gold/30 text-gold' : 'border-white/10 text-gray-600'}`}>
                                {isDone ? <CheckCircle2 size={16} /> : <s.icon size={16} className={isCurrent ? 'animate-pulse' : ''} />}
                            </div>
                            <span className={`text-[10px] font-black uppercase tracking-widest ${isCurrent ? 'text-white' : 'text-gray-500'}`}>{s.label}</span>
                            {isCurrent && (
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: '40px' }}
                                    className="h-px bg-gold/30 ml-auto"
                                />
                            )}
                        </div>
                    );
                })}
            </div>

            {step === 'complete' && (
                <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="bg-green-500 text-black p-4 rounded-2xl text-center font-black uppercase text-[10px] tracking-widest"
                >
                    Instance Live on Edge
                </motion.div>
            )}
        </div>
    );
}
