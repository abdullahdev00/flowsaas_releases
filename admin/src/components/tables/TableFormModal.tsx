import { useState, useEffect } from 'react';
import type { Table } from './types';
import { useAuth } from '../../context/AuthContext';
import { useMenuStore } from '../../store/useMenuStore';
import { Globe, Store, CheckCircle2 } from 'lucide-react';

interface TableFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: { number: string; capacity: number; branchId: string; branchIds: string[]; showOnAllBranches: boolean }) => Promise<void>;
    editingTable: Table | null;
}

export default function TableFormModal({ isOpen, onClose, onSubmit, editingTable }: TableFormModalProps) {
    const { activeBranchId, role, branchAccess } = useAuth();
    const { branches: allBranches } = useMenuStore();
    const isSuperAdmin = role === 'superadmin';

    const filteredBranches = isSuperAdmin
        ? allBranches
        : allBranches.filter(b => branchAccess.includes(b.id));

    const [formData, setFormData] = useState({
        number: '',
        capacity: 4,
        branchIds: activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : [] as string[],
        showOnAllBranches: activeBranchId === 'all'
    });
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (editingTable) {
            const isGlobal = editingTable.branchId === 'all';
            setFormData({
                number: editingTable.number,
                capacity: editingTable.capacity,
                branchIds: isGlobal
                    ? []
                    : (editingTable.branchIds?.length ? editingTable.branchIds : (editingTable.branchId ? [editingTable.branchId] : [])),
                showOnAllBranches: isGlobal
            });
        } else {
            setFormData({
                number: '',
                capacity: 4,
                branchIds: activeBranchId && activeBranchId !== 'all' ? [activeBranchId] : [],
                showOnAllBranches: activeBranchId === 'all'
            });
        }
    }, [editingTable, isOpen, activeBranchId]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const branchId = formData.showOnAllBranches ? 'all' : (formData.branchIds[0] || activeBranchId || 'all');
            await onSubmit({
                number: formData.number,
                capacity: formData.capacity,
                branchId,
                branchIds: formData.showOnAllBranches ? ['all'] : formData.branchIds,
                showOnAllBranches: formData.showOnAllBranches
            });
            onClose();
        } catch (err) {
            console.error(err);
        } finally {
            setIsSaving(false);
        }
    };

    const toggleBranch = (branchId: string) => {
        setFormData(prev => ({
            ...prev,
            branchIds: prev.branchIds.includes(branchId)
                ? prev.branchIds.filter(id => id !== branchId)
                : [...prev.branchIds, branchId]
        }));
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-border-subtle w-full max-w-sm rounded-2xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-300">
                <h2 className="text-lg font-black text-text-main mb-6 uppercase tracking-tight">
                    {editingTable ? 'Table Edit' : 'New Table'}
                </h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <label className="text-[9px] font-black text-text-muted uppercase tracking-widest pl-1">Table Identity</label>
                        <input
                            required
                            type="text"
                            value={formData.number}
                            onChange={e => setFormData({ ...formData, number: e.target.value })}
                            placeholder="e.g. T-01"
                            className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-3 text-text-main focus:border-primary outline-none transition-all font-bold text-sm placeholder:text-text-muted/50"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[9px] font-black text-text-muted uppercase tracking-widest pl-1">Seating Range</label>
                        <input
                            required
                            type="number"
                            value={formData.capacity}
                            onChange={e => setFormData({ ...formData, capacity: Number(e.target.value) })}
                            className="w-full bg-surface-lighter border border-border-subtle rounded-xl p-3 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>

                    {/* Branch Selection */}
                    <div className="space-y-3 pt-2 border-t border-border-subtle">
                        {isSuperAdmin && (
                            <button
                                type="button"
                                onClick={() => setFormData(prev => ({
                                    ...prev,
                                    showOnAllBranches: !prev.showOnAllBranches,
                                    branchIds: !prev.showOnAllBranches ? [] : prev.branchIds
                                }))}
                                className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${formData.showOnAllBranches
                                        ? 'bg-primary/10 border-primary/30 text-primary'
                                        : 'bg-surface-lighter border-border-subtle text-text-muted hover:border-primary/20'
                                    }`}
                            >
                                <Globe size={16} />
                                <div className="flex flex-col items-start">
                                    <span className="text-[9px] font-black uppercase tracking-widest">Global Coverage</span>
                                    <span className="text-[7px] uppercase tracking-wider opacity-60">Available across all branches</span>
                                </div>
                                {formData.showOnAllBranches && <CheckCircle2 size={14} className="ml-auto" />}
                            </button>
                        )}

                        {!formData.showOnAllBranches && (
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-text-muted uppercase tracking-widest pl-1 flex items-center gap-1.5">
                                    <Store size={12} />
                                    Target Branch
                                </label>
                                <div className="flex flex-wrap gap-2">
                                    {filteredBranches.map(branch => {
                                        const isSelected = formData.branchIds.includes(branch.id);
                                        return (
                                            <button
                                                key={branch.id}
                                                type="button"
                                                onClick={() => toggleBranch(branch.id)}
                                                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer ${isSelected
                                                        ? 'bg-primary/10 border-primary/30 text-primary'
                                                        : 'bg-surface-lighter border-border-subtle text-text-muted hover:border-primary/20'
                                                    }`}
                                            >
                                                {isSelected && <CheckCircle2 size={12} />}
                                                {branch.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex gap-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 py-3 bg-surface-lighter text-text-muted rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-surface-light transition-all cursor-pointer"
                        >
                            Back
                        </button>
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="flex-1 py-3 bg-primary text-black rounded-xl font-black uppercase tracking-widest text-[10px] hover:scale-[1.02] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                            {isSaving ? (
                                <>
                                    <div className="size-3 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                                    <span>WAIT...</span>
                                </>
                            ) : (
                                editingTable ? 'Update' : 'Create'
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
