import { Printer, Settings, Eye, EyeOff } from 'lucide-react';

interface KitchenHeaderProps {
    orderCount: number;
    pendingCount: number;
    onConnectPrinter?: () => void;
    onOpenCalibration?: () => void;
    isPrinterConnected?: boolean;
    showSummary: boolean;
    onToggleSummary: () => void;
}



export const KitchenHeader: React.FC<KitchenHeaderProps> = ({
    orderCount,
    pendingCount,
    onConnectPrinter,
    onOpenCalibration,
    isPrinterConnected = false,
    showSummary,
    onToggleSummary
}) => {
    return (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                    <div className="size-2 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(212,175,55,0.5)]"></div>
                    <span className="text-[8px] font-black uppercase tracking-[0.2em] text-primary">Live Feed Active</span>
                </div>
                <h1 className="text-xl md:text-3xl font-black text-text-main tracking-tighter uppercase leading-none">
                    Kitchen <span className="text-primary italic">Display</span>
                </h1>
                <p className="text-text-muted text-[10px] mt-1 font-black uppercase tracking-widest opacity-40 italic">Fulfillment & Queue Management</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                {/* Hardware Connection & Controls Hub */}
                <div className="bg-surface border border-border-subtle p-2 md:p-3 rounded-xl flex items-center gap-3 hover:border-primary/20 transition-all group">
                    <div className="flex flex-col">
                        <span className="text-[7px] font-black uppercase tracking-widest text-primary leading-none mb-1 text-center">System Matrix</span>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={onConnectPrinter}
                                className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${isPrinterConnected
                                    ? 'bg-green-500/10 border-green-500/20 text-green-500'
                                    : 'bg-primary/10 border-primary/20 text-primary hover:bg-primary/20'
                                    }`}
                            >
                                <Printer className="size-3.5" />
                                <span className="text-[9px] font-black uppercase tracking-tighter">
                                    {isPrinterConnected ? 'Active' : 'Setup'}
                                </span>
                            </button>

                            <button
                                onClick={onOpenCalibration}
                                className="p-1.5 bg-surface-light rounded-lg text-primary/60 hover:text-primary transition-colors flex items-center gap-2 border border-border-subtle cursor-pointer"
                                title="Terminal Calibration"
                            >
                                <Settings className="size-3.5" />
                                <span className="text-[8px] font-black uppercase tracking-tighter">Terminal</span>
                            </button>

                            <button
                                onClick={onToggleSummary}
                                className={`p-1.5 rounded-lg transition-all flex items-center gap-1.5 border cursor-pointer ${showSummary
                                        ? 'bg-primary/10 border-primary/20 text-primary'
                                        : 'bg-surface-light border-border-subtle text-text-muted hover:text-text-main'
                                    }`}
                                title={showSummary ? "Hide Summary" : "Show Summary"}
                            >
                                {showSummary ? <Eye size={14} /> : <EyeOff size={14} />}
                                <span className="text-[8px] font-black uppercase tracking-tighter">{showSummary ? 'Hide' : 'Show'}</span>
                            </button>
                        </div>
                    </div>
                </div>

                <div className="bg-surface border border-border-subtle p-2 md:py-3 md:px-5 rounded-xl flex flex-col items-center min-w-[100px]">
                    <span className="text-xl md:text-2xl font-black text-text-main">{orderCount}</span>
                    <span className="text-[7px] font-black uppercase tracking-widest text-text-muted">Active Tickets</span>
                </div>
                <div className="bg-primary/10 border border-primary/20 p-2 md:py-3 md:px-5 rounded-xl flex flex-col items-center min-w-[100px]">
                    <span className="text-xl md:text-2xl font-black text-primary">{pendingCount}</span>
                    <span className="text-[7px] font-black uppercase tracking-widest text-primary/60">New Requests</span>
                </div>
            </div>
        </div>
    );
};
