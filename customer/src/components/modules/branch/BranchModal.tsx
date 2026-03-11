import { X, MapPin, Phone, Check, Store } from 'lucide-react';
import { useBranchStore, type Branch } from '../../../store/useBranchStore';

interface BranchModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function BranchModal({ isOpen, onClose }: BranchModalProps) {
    const { branches, selectedBranch, setSelectedBranch, loading } = useBranchStore();

    if (!isOpen) return null;

    const handleSelect = (branch: Branch) => {
        setSelectedBranch(branch);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-black/80 backdrop-blur-md animate-in fade-in duration-300"
                onClick={onClose}
            />
            <div className="relative bg-surface border border-white/5 w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                {/* Header */}
                <div className="p-8 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/20 flex items-center justify-center text-primary">
                            <Store size={24} />
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-white uppercase tracking-tighter">Select Branch</h2>
                            <p className="text-[10px] text-muted font-black uppercase tracking-widest mt-0.5 opacity-60">Choose your preferred location</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="size-10 flex items-center justify-center rounded-xl bg-white/5 text-muted hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="p-4 max-h-[60vh] overflow-y-auto no-scrollbar space-y-3">
                    {loading ? (
                        <div className="py-20 flex flex-col items-center justify-center gap-4">
                            <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
                            <p className="text-[10px] font-black uppercase text-muted tracking-widest animate-pulse">Synchronizing Locations...</p>
                        </div>
                    ) : branches.length > 0 ? (
                        branches.map((branch) => {
                            const isSelected = selectedBranch?.id === branch.id;
                            return (
                                <button
                                    key={branch.id}
                                    onClick={() => handleSelect(branch)}
                                    className={`w-full p-5 rounded-3xl border text-left transition-all duration-300 group cursor-pointer ${isSelected
                                        ? 'bg-primary/10 border-primary/30'
                                        : 'bg-white/[0.02] border-white/5 hover:border-primary/20 hover:bg-white/[0.04]'
                                        }`}
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="space-y-3">
                                            <div className="flex items-center gap-3">
                                                <h3 className={`font-black uppercase tracking-tight ${isSelected ? 'text-primary' : 'text-white'}`}>
                                                    {branch.name}
                                                </h3>
                                                {isSelected && (
                                                    <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary text-[8px] font-black uppercase tracking-widest border border-primary/20 flex items-center gap-1">
                                                        <Check size={8} /> Active
                                                    </span>
                                                )}
                                            </div>
                                            <div className="space-y-2">
                                                <div className="flex items-start gap-2 text-muted text-xs font-bold leading-tight">
                                                    <MapPin size={14} className="shrink-0 text-primary mt-0.5" />
                                                    <span className="uppercase tracking-tight opacity-80">{branch.address}</span>
                                                </div>
                                                <div className="flex items-center gap-2 text-muted text-xs font-bold">
                                                    <Phone size={14} className="shrink-0 text-primary" />
                                                    <span className="opacity-80">{branch.phone}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className={`size-6 rounded-full border flex items-center justify-center transition-all ${isSelected ? 'bg-primary border-primary text-black' : 'border-white/10 group-hover:border-primary/50'
                                            }`}>
                                            {isSelected && <Check size={14} strokeWidth={4} />}
                                        </div>
                                    </div>
                                </button>
                            );
                        })
                    ) : (
                        <div className="py-12 text-center space-y-4">
                            <div className="size-20 bg-white/5 rounded-full flex items-center justify-center mx-auto text-muted/20">
                                <Store size={40} />
                            </div>
                            <p className="text-muted font-black uppercase tracking-widest text-xs">No active branches found</p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-6 bg-white/[0.02] border-t border-white/5">
                    <button
                        onClick={onClose}
                        className="w-full py-4 bg-primary text-black font-black uppercase text-xs tracking-[0.2em] rounded-2xl hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/20 cursor-pointer"
                    >
                        Confirm Selection
                    </button>
                </div>
            </div>
        </div>
    );
}
