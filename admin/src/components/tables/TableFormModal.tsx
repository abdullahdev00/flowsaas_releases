import { useState, useEffect } from 'react';
import type { Table } from './types';

interface TableFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: { number: string; capacity: number }) => Promise<void>;
    editingTable: Table | null;
}

export default function TableFormModal({ isOpen, onClose, onSubmit, editingTable }: TableFormModalProps) {
    const [formData, setFormData] = useState({ number: '', capacity: 4 });
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (editingTable) {
            setFormData({ number: editingTable.number, capacity: editingTable.capacity });
        } else {
            setFormData({ number: '', capacity: 4 });
        }
    }, [editingTable, isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await onSubmit(formData);
            onClose();
        } catch (err) {
            console.error(err);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-white/5 w-full max-w-sm rounded-2xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-300">
                <h2 className="text-lg font-black text-white mb-6 uppercase tracking-tight">
                    {editingTable ? 'Table Edit' : 'New Table'}
                </h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest pl-1">Table Identity</label>
                        <input
                            required
                            type="text"
                            value={formData.number}
                            onChange={e => setFormData({ ...formData, number: e.target.value })}
                            placeholder="e.g. T-01"
                            className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest pl-1">Seating Range</label>
                        <input
                            required
                            type="number"
                            value={formData.capacity}
                            onChange={e => setFormData({ ...formData, capacity: Number(e.target.value) })}
                            className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white focus:border-primary outline-none transition-all font-bold text-sm"
                        />
                    </div>
                    <div className="flex gap-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 py-3 bg-white/5 text-gray-400 rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-white/10 transition-all cursor-pointer"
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
