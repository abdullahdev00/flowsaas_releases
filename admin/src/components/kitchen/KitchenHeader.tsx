import { PlayCircle, Printer } from 'lucide-react';

interface KitchenHeaderProps {
    orderCount: number;
    pendingCount: number;
    onConnectPrinter?: () => void;
    isPrinterConnected?: boolean;
}

const testBeep = () => {
    const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
    audio.play().catch(e => {
        console.error('Manual audio play failed:', e);
        alert('Browser is blocking sound. Please click anywhere on the page and try again.');
    });
};

export const KitchenHeader: React.FC<KitchenHeaderProps> = ({
    orderCount,
    pendingCount,
    onConnectPrinter,
    isPrinterConnected = false
}) => {
    return (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                    <div className="size-3 rounded-full bg-primary animate-pulse shadow-[0_0_10px_rgba(212,175,55,0.5)]"></div>
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Live Feed Active</span>
                </div>
                <h1 className="text-4xl md:text-6xl font-black text-text-main tracking-tighter uppercase leading-none">
                    Kitchen <span className="text-primary italic">Display</span>
                </h1>
                <p className="text-text-muted text-xs mt-2 font-black uppercase tracking-widest opacity-40 italic">Real-time Fulfillment Analytics & Queue Management</p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
                {/* Hardware Connection & Controls Hub */}
                <div className="bg-surface border border-border-subtle p-2 md:p-4 rounded-2xl flex items-center gap-4 hover:border-primary/20 transition-all group">
                    <div className="flex flex-col">
                        <span className="text-[8px] font-black uppercase tracking-widest text-primary leading-none mb-1 text-center">System Matrix</span>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={onConnectPrinter}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all ${isPrinterConnected
                                    ? 'bg-green-500/10 border-green-500/20 text-green-500'
                                    : 'bg-primary/10 border-primary/20 text-primary hover:bg-primary/20'
                                    }`}
                            >
                                <Printer className="size-4" />
                                <span className="text-[10px] font-black uppercase tracking-tighter">
                                    {isPrinterConnected ? 'Device Active' : 'Setup Hub'}
                                </span>
                            </button>

                            <button
                                onClick={testBeep}
                                className="p-2 bg-surface-light rounded-xl text-primary/60 hover:text-primary transition-colors flex items-center gap-2 border border-border-subtle"
                                title="Test Notification Sound"
                            >
                                <PlayCircle className="size-4" />
                                <span className="text-[8px] font-black uppercase tracking-tighter">Test</span>
                            </button>
                        </div>
                    </div>
                </div>

                <div className="bg-surface border border-border-subtle p-4 rounded-2xl flex flex-col items-center min-w-[120px]">
                    <span className="text-3xl font-black text-text-main">{orderCount}</span>
                    <span className="text-[8px] font-black uppercase tracking-widest text-text-muted">Active Tickets</span>
                </div>
                <div className="bg-primary/10 border border-primary/20 p-4 rounded-2xl flex flex-col items-center min-w-[120px]">
                    <span className="text-3xl font-black text-primary">{pendingCount}</span>
                    <span className="text-[8px] font-black uppercase tracking-widest text-primary/60">New Requests</span>
                </div>
            </div>
        </div>
    );
};
