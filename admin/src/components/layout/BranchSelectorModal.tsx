import { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, Building2, Store, Globe, X, CheckCircle2, AlertCircle } from 'lucide-react';
import ConfirmationModal from '../ui/ConfirmationModal';
import type { Branch } from '../../types/branch';

interface BranchSelectorModalProps {
    isOpen: boolean;
    onClose: () => void;
    branches: Branch[];
    activeBranchId: string | null;
    onSelect: (branchId: string) => void;
    isSuperAdmin: boolean;
}

export default function BranchSelectorModal({ 
    isOpen, 
    onClose, 
    branches, 
    activeBranchId, 
    onSelect,
    isSuperAdmin 
}: BranchSelectorModalProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [confirmBranch, setConfirmBranch] = useState<Branch | 'all' | null>(null);

    const filteredBranches = useMemo(() => {
        return (branches || []).filter(branch => 
            Boolean(branch) && (
                (branch.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                (branch.ipAddress || '').includes(searchQuery)
            )
        );
    }, [branches, searchQuery]);

    if (!isOpen) return null;

    const handleSelectClick = (branch: Branch | 'all') => {
        setConfirmBranch(branch);
    };

    const handleConfirm = () => {
        if (confirmBranch) {
            onSelect(confirmBranch === 'all' ? 'all' : confirmBranch.id);
            setConfirmBranch(null);
            onClose();
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div 
                className="fixed inset-0 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300"
                onClick={onClose}
            ></div>

            {/* Modal Content */}
            <div className="relative w-full max-w-lg bg-surface border border-border-subtle rounded-[1.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 fade-in duration-300">
                {/* Header */}
                <div className="p-4 md:p-5 border-b border-border-subtle bg-primary/5 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 rounded-xl">
                            <Building2 className="text-primary size-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-black text-text-main uppercase tracking-tight">Select Branch</h2>
                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-0.5">Choose your operational location</p>
                        </div>
                    </div>
                    <button 
                        onClick={onClose}
                        className="p-1.5 hover:bg-surface-light rounded-lg transition-colors text-text-muted cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Search Bar */}
                <div className="p-4 border-b border-border-subtle bg-surface-light/50">
                    <div className="relative group">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-primary transition-colors" size={16} />
                        <input 
                            type="text"
                            placeholder="Search branch name or IP..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-base-900/50 border border-border-subtle rounded-xl py-2.5 pl-10 pr-4 text-xs text-text-main placeholder-text-muted/50 focus:ring-1 focus:ring-primary/20 focus:border-primary outline-none transition-all font-bold"
                            autoFocus
                        />
                    </div>
                </div>

                {/* Branch list */}
                <div className="p-3 max-h-[45vh] overflow-y-auto custom-scrollbar space-y-1">
                    {isSuperAdmin && searchQuery === '' && (
                        <button
                            onClick={() => handleSelectClick('all')}
                            className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all group ${
                                activeBranchId === 'all'
                                    ? 'bg-primary text-black'
                                    : 'hover:bg-surface-light border border-transparent hover:border-border-subtle text-text-muted'
                            }`}
                        >
                            <div className={`p-2 rounded-lg ${activeBranchId === 'all' ? 'bg-black/10' : 'bg-primary/10 group-hover:bg-primary/20'}`}>
                                <Globe size={16} className={activeBranchId === 'all' ? 'text-black' : 'text-primary'} />
                            </div>
                            <div className="flex-1 text-left min-w-0">
                                <span className="text-xs font-black uppercase tracking-tight block truncate">All Branches</span>
                                <span className={`text-[8px] font-bold uppercase opacity-60 ${activeBranchId === 'all' ? 'text-black' : 'text-text-muted'}`}>
                                    Global Management View
                                </span>
                            </div>
                            {activeBranchId === 'all' && <CheckCircle2 size={18} className="text-black" />}
                        </button>
                    )}

                    {filteredBranches.map((branch) => (
                        <button
                            key={branch.id}
                            onClick={() => handleSelectClick(branch)}
                            className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all group ${
                                activeBranchId === branch.id
                                    ? 'bg-primary text-black'
                                    : 'hover:bg-surface-light border border-transparent hover:border-border-subtle text-text-muted'
                            }`}
                        >
                            <div className={`p-2 rounded-lg ${activeBranchId === branch.id ? 'bg-black/10' : 'bg-primary/10 group-hover:bg-primary/20'}`}>
                                <Store size={16} className={activeBranchId === branch.id ? 'text-black' : 'text-primary'} />
                            </div>
                            <div className="flex-1 text-left min-w-0">
                                <span className="text-xs font-black uppercase tracking-tight block truncate pr-4">{branch.name}</span>
                                {branch.ipAddress && (
                                    <span className={`text-[8px] font-bold flex items-center gap-1 opacity-60 ${activeBranchId === branch.id ? 'text-black' : 'text-text-muted'}`}>
                                        <Globe size={8} />
                                        {branch.ipAddress}
                                    </span>
                                )}
                            </div>
                            {activeBranchId === branch.id && <CheckCircle2 size={18} className="text-black" />}
                        </button>
                    ))}

                    {filteredBranches.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-8 px-4 text-center space-y-3">
                            <div className="p-3 bg-surface-light rounded-full border border-border-subtle">
                                <AlertCircle size={24} className="text-text-muted" />
                            </div>
                            <div>
                                <h3 className="text-xs font-black text-text-main uppercase tracking-widest">No branches found</h3>
                                <p className="text-[9px] text-text-muted font-bold uppercase tracking-tight mt-1">Try another name or IP</p>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer info */}
                <div className="p-4 bg-surface-light/30 border-t border-border-subtle flex items-center justify-between">
                    <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest">
                        Total Branches: <span className="text-text-main">{(branches || []).length}</span>
                    </p>
                    <div className="flex items-center gap-1 text-[8px] text-primary font-black uppercase tracking-tighter bg-primary/5 px-2 py-0.5 rounded-lg border border-primary/10">
                        <Globe size={10} />
                        Live Sync Active
                    </div>
                </div>
            </div>

            {/* Confirmation Modal */}
            <ConfirmationModal 
                isOpen={!!confirmBranch}
                onClose={() => setConfirmBranch(null)}
                onConfirm={handleConfirm}
                title="Switch Branch?"
                message={`Are you sure you want to switch to ${confirmBranch === 'all' ? 'All Branches' : confirmBranch?.name}? This will refresh your active operational data.`}
                confirmText="Switch"
                variant="primary"
            />
        </div>,
        document.body
    );
}


