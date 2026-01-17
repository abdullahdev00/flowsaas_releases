import { Volume2, VolumeX, PlayCircle, LayoutGrid, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface DispatchHeaderProps {
    readyCount: number;
    outForDeliveryCount: number;
    soundEnabled: boolean;
    onToggleSound: () => void;
    activeTab: 'queue' | 'ledger';
    onTabChange: (tab: 'queue' | 'ledger') => void;
    showLedgerTab?: boolean;
}

const testBeep = () => {
    const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
    audio.play().catch(e => {
        console.error('Manual audio play failed:', e);
        alert('Browser is blocking sound. Please click anywhere on the page and try again.');
    });
};

export const DispatchHeader: React.FC<DispatchHeaderProps> = ({
    readyCount,
    outForDeliveryCount,
    soundEnabled,
    onToggleSound,
    activeTab,
    onTabChange,
    showLedgerTab = true
}) => {
    const { user, name } = useAuth();
    const staffName = name && name !== 'Admin' && name !== 'Superadmin'
        ? name
        : user?.displayName && user.displayName !== 'Admin'
            ? user.displayName
            : user?.email?.split('@')[0] || 'Staff Member';

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="px-3 py-1 bg-primary/10 border border-primary/20 rounded-full flex items-center gap-2">
                            <span className="size-2 bg-primary rounded-full animate-pulse"></span>
                            <span className="text-[10px] font-black text-primary uppercase tracking-widest">{staffName}</span>
                        </div>
                    </div>
                    <h1 className="text-3xl md:text-5xl font-black text-text-main tracking-tighter uppercase leading-none">
                        Dispatch <span className="text-blue-500 italic">Terminal</span>
                    </h1>
                    <p className="text-text-muted text-[10px] md:text-xs italic font-black uppercase tracking-[0.3em] mt-2 flex items-center gap-2">
                        <span className="size-1.5 bg-blue-500 rounded-full animate-pulse"></span>
                        Logistics Fulfillment Protocol
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                    {/* Sound Controls */}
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

                    <div className="hidden sm:flex items-center gap-4">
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
            </div>

            {/* Tab Switcher */}
            <div className="flex items-center gap-2 bg-surface-light p-1.5 rounded-2xl border border-border-subtle w-fit">
                <button
                    onClick={() => onTabChange('queue')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${activeTab === 'queue' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-text-muted hover:text-text-main'}`}
                >
                    <LayoutGrid className="size-4" />
                    Active Queue
                </button>
                {showLedgerTab && (
                    <button
                        onClick={() => onTabChange('ledger')}
                        className={`flex items-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${activeTab === 'ledger' ? 'bg-primary text-black shadow-lg shadow-primary/20' : 'text-text-muted hover:text-text-main'}`}
                    >
                        <Wallet className="size-4" />
                        Cash Ledger
                    </button>
                )}
            </div>
        </div>
    );
};
