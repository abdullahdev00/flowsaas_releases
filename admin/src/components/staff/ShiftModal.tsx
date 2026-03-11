import { useState, useEffect } from 'react';
import { X, Clock, Loader2 } from 'lucide-react';
import type { Shift } from './types';

interface ShiftModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: any) => void;
    editingShift: Shift | null;
    isSubmitting?: boolean;
}

export default function ShiftModal({ isOpen, onClose, onSave, editingShift, isSubmitting }: ShiftModalProps) {
    const [formData, setFormData] = useState({
        name: '',
        startTime: '10:00',
        endTime: '18:00'
    });

    useEffect(() => {
        if (editingShift) {
            setFormData({
                name: editingShift.name,
                startTime: editingShift.startTime,
                endTime: editingShift.endTime
            });
        } else {
            setFormData({
                name: '',
                startTime: '10:00',
                endTime: '18:00'
            });
        }
    }, [editingShift, isOpen]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />

            <div className="relative w-full max-w-md bg-surface border border-border-subtle rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-8">
                    <div className="flex items-center justify-between mb-8">
                        <div>
                            <h2 className="text-2xl font-black text-text-main uppercase tracking-tighter">
                                {editingShift ? 'Edit Shift' : 'New Shift'}
                            </h2>
                            <p className="text-text-muted text-[10px] font-bold uppercase tracking-widest mt-1">Configure timings</p>
                        </div>
                        <button onClick={onClose} className="size-12 rounded-2xl bg-surface-light border border-border-subtle flex items-center justify-center hover:bg-dark/50 transition-all text-text-muted hover:text-red-500 cursor-pointer">
                            <X size={20} />
                        </button>
                    </div>

                    <form onSubmit={(e) => {
                        e.preventDefault();
                        onSave(formData);
                    }} className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest text-text-muted ml-1">Shift Name</label>
                            <input
                                type="text"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="e.g. Morning Shift"
                                className="w-full h-14 bg-surface-light border border-border-subtle rounded-2xl px-5 text-text-main font-bold focus:border-primary transition-all outline-none"
                                required
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-text-muted ml-1 flex items-center gap-1.5">
                                    <Clock size={10} className="text-primary" /> Start Time
                                </label>
                                <input
                                    type="time"
                                    value={formData.startTime}
                                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                                    className="w-full h-14 bg-surface-light border border-border-subtle rounded-2xl px-5 text-text-main font-bold focus:border-primary transition-all outline-none"
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-text-muted ml-1 flex items-center gap-1.5">
                                    <Clock size={10} className="text-orange-500" /> End Time
                                </label>
                                <input
                                    type="time"
                                    value={formData.endTime}
                                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                                    className="w-full h-14 bg-surface-light border border-border-subtle rounded-2xl px-5 text-text-main font-bold focus:border-primary transition-all outline-none"
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full h-14 bg-primary text-black rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    <span>Processing...</span>
                                </>
                            ) : (
                                editingShift ? 'Update Shift' : 'Create Shift'
                            )}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
