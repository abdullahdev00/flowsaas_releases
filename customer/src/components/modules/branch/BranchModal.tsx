import { X, Check, Store, Search, MapPin } from 'lucide-react';
import { useBranchStore, type Branch } from '../../../store/useBranchStore';
import { useState, useRef, useEffect } from 'react';

interface BranchModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function BranchModal({ isOpen, onClose }: BranchModalProps) {
    const { branches, selectedBranch, setSelectedBranch, loading } = useBranchStore();
    const [searchQuery, setSearchQuery] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen && inputRef.current) {
            setTimeout(() => inputRef.current?.focus(), 300);
        } else if (!isOpen) {
            setSearchQuery('');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    // Clean branch name helper (removes phone numbers or extra details typically separated by '-' or ',')
    const cleanBranchName = (name: string) => {
        return name.split(/[-,]/)[0].trim();
    };

    const filteredBranches = branches.filter(branch =>
        cleanBranchName(branch.name).toLowerCase().includes(searchQuery.toLowerCase())
    );

    const handleSelect = (branch: Branch) => {
        setSelectedBranch(branch);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-black/80 backdrop-blur-sm transition-opacity duration-300 animate-in fade-in"
                onClick={onClose}
            />
            
            <div className="relative bg-[#1A1A1A] w-full max-w-[300px] rounded-[24px] shadow-2xl overflow-hidden flex flex-col max-h-[70vh] animate-in slide-in-from-bottom-5 fade-in zoom-in-95 duration-300 ease-out border border-white/10">
                
                {/* Header Sequence */}
                <div className="bg-[#222] p-3 pb-4 flex flex-col gap-3 rounded-t-[24px] border-b border-white/5 relative z-10">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2 text-white">
                            <MapPin size={14} className="text-primary" />
                            <h2 className="text-[10px] font-black uppercase tracking-widest italic text-white/90">Select Branch</h2>
                        </div>
                        <button
                            onClick={onClose}
                            className="size-6 flex items-center justify-center rounded-full bg-white/5 text-muted hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                        >
                            <X size={12} strokeWidth={3} />
                        </button>
                    </div>

                    {/* Detached Search Bar */}
                    <div className="relative group flex items-center bg-black/40 rounded-xl border border-white/10 overflow-hidden focus-within:border-primary/40 focus-within:bg-black/60 transition-all duration-300 mx-1">
                        <Search className="absolute left-2.5 text-muted group-focus-within:text-primary transition-colors" size={12} />
                        <input
                            ref={inputRef}
                            type="text"
                            placeholder="FIND LOCATION..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-transparent py-2.5 pl-8 pr-3 text-white text-[9px] font-black uppercase tracking-[0.15em] outline-none placeholder:text-muted/40 italic"
                        />
                    </div>
                </div>

                {/* Branches List */}
                <div className="flex-1 overflow-y-auto px-2 py-2 no-scrollbar scroll-smooth">
                    {loading ? (
                        <div className="py-10 flex flex-col items-center justify-center gap-3">
                            <div className="size-6 border-[2px] border-primary/20 border-t-primary rounded-full animate-spin" />
                            <p className="text-[9px] font-black uppercase text-muted tracking-widest animate-pulse italic">Locating...</p>
                        </div>
                    ) : branches.length === 0 ? (
                        <div className="py-10 text-center space-y-2">
                            <div className="size-10 bg-white/5 rounded-full flex items-center justify-center mx-auto text-muted/30">
                                <Store size={16} />
                            </div>
                            <p className="text-muted font-black uppercase tracking-widest text-[8px] italic">No active branches</p>
                        </div>
                    ) : filteredBranches.length > 0 ? (
                        <div className="space-y-1">
                            {filteredBranches.map((branch) => {
                                const isSelected = selectedBranch?.id === branch.id;
                                const displayName = cleanBranchName(branch.name);
                                return (
                                    <button
                                        key={branch.id}
                                        onClick={() => handleSelect(branch)}
                                        className={`w-full px-3 py-3 rounded-[16px] text-left transition-all duration-300 group cursor-pointer flex items-center justify-between ${
                                            isSelected
                                                ? 'bg-primary/10 shadow-inner'
                                                : 'hover:bg-white/[0.04]'
                                        }`}
                                    >
                                        <div className="flex items-center gap-3 overflow-hidden">
                                            <div className={`shrink-0 size-7 rounded-full flex items-center justify-center border transition-all duration-300 ${
                                                isSelected 
                                                    ? 'bg-primary text-black border-primary shadow-[0_0_10px_rgba(212,175,55,0.3)] scale-110' 
                                                    : 'bg-black/40 border-white/10 text-muted group-hover:border-primary/40'
                                            }`}>
                                                {isSelected ? <Check size={12} strokeWidth={4} /> : <Store size={10} />}
                                            </div>
                                            <h3 className={`text-[10px] font-black uppercase tracking-widest truncate transition-colors duration-300 italic ${
                                                isSelected ? 'text-primary' : 'text-white/80 group-hover:text-white'
                                            }`}>
                                                {displayName}
                                            </h3>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="py-10 text-center space-y-2 animate-in fade-in duration-300">
                            <div className="size-10 bg-white/5 rounded-full flex items-center justify-center mx-auto text-muted/30">
                                <Search size={16} />
                            </div>
                            <p className="text-muted font-black uppercase tracking-widest text-[8px] italic">No branches found</p>
                        </div>
                    )}
                </div>

                {/* Compact Footer */}
                <div className="p-3 bg-[#1A1A1A] border-t border-white/5 relative z-10">
                    <button
                        onClick={onClose}
                        disabled={selectedBranch === null}
                        className="w-full py-2.5 bg-primary text-black font-black uppercase text-[9px] tracking-[0.2em] rounded-xl hover:bg-primary-light active:scale-[0.98] transition-all shadow-[0_0_15px_rgba(212,175,55,0.15)] cursor-pointer disabled:opacity-30 disabled:grayscale disabled:shadow-none disabled:cursor-not-allowed italic flex items-center justify-center gap-2"
                    >
                        Confirm Selection
                    </button>
                </div>
            </div>
        </div>
    );
}

