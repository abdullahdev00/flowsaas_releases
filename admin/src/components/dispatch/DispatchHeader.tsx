import { Volume2, VolumeX, PlayCircle } from 'lucide-react';

interface DispatchHeaderProps {
    readyCount: number;
    outForDeliveryCount: number;
    soundEnabled: boolean;
    onToggleSound: () => void;
}

const testBeep = () => {
    const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
    audio.play().catch(e => {
        console.error('Manual audio play failed:', e);
        alert('Browser is blocking sound. Please click anywhere on the page and try again.');
    });
};

export const DispatchHeader: React.FC<DispatchHeaderProps> = ({ readyCount, outForDeliveryCount, soundEnabled, onToggleSound }) => {
    return (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
                <h1 className="text-3xl md:text-5xl font-black text-text-main tracking-tighter uppercase leading-none">
                    Dispatch <span className="text-primary italic">Terminal</span>
                </h1>
                <p className="text-text-muted text-[10px] md:text-xs italic font-black uppercase tracking-[0.3em] mt-2 flex items-center gap-2">
                    <span className="size-1.5 bg-primary rounded-full animate-pulse"></span>
                    Logistics Fulfillment Protocol
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
                {/* Sound Controls Combined */}
                <div className="bg-surface border border-border-subtle p-2 rounded-2xl flex items-center gap-3 hover:border-primary/20 transition-all group">
                    <button
                        onClick={onToggleSound}
                        className={`flex items-center gap-2 p-2 rounded-xl transition-all ${soundEnabled ? 'bg-primary/10 text-primary' : 'bg-danger/10 text-danger'}`}
                    >
                        {soundEnabled ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
                        <span className="text-[9px] font-bold uppercase hidden sm:inline">
                            {soundEnabled ? 'Alerts On' : 'Muted'}
                        </span>
                    </button>

                    <div className="w-[1px] h-6 bg-border-subtle"></div>

                    <button
                        onClick={testBeep}
                        className="p-1.5 text-primary/60 hover:text-primary transition-colors flex flex-col items-center group/test"
                        title="Test Sound"
                    >
                        <PlayCircle className="size-5 group-active/test:scale-90 transition-transform" />
                        <span className="text-[7px] font-black uppercase tracking-tighter">Test</span>
                    </button>
                </div>
                <div className="px-6 py-3 bg-surface border border-border-subtle rounded-2xl flex flex-col items-center min-w-[100px]">
                    <span className="text-[9px] font-black text-text-muted uppercase tracking-widest mb-1">Ready</span>
                    <span className="text-2xl font-black text-primary leading-none">{readyCount}</span>
                </div>
                <div className="px-6 py-3 bg-surface border border-border-subtle rounded-2xl flex flex-col items-center min-w-[100px]">
                    <span className="text-[9px] font-black text-text-muted uppercase tracking-widest mb-1">Dispatched</span>
                    <span className="text-2xl font-black text-blue-400 leading-none">{outForDeliveryCount}</span>
                </div>
            </div>
        </div>
    );
};
