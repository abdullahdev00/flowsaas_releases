import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import {
    collection,
    onSnapshot,
    doc,
    setDoc,
    deleteDoc,
    query,
    orderBy
} from 'firebase/firestore';
import { Plus, Edit2, Trash2, Clock } from 'lucide-react';
import type { Shift } from './types';
import ShiftModal from './ShiftModal';
import { useLocalServerStore } from '../../store/useLocalServerStore';

export default function ShiftManagement() {
    const [shifts, setShifts] = useState<Shift[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingShift, setEditingShift] = useState<Shift | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const { isMongoLocalEnabled, localServerUrl } = useLocalServerStore();

    useEffect(() => {
        if (isMongoLocalEnabled) {
            const fetchLocalShifts = async () => {
                try {
                    const res = await fetch(`${localServerUrl}/api/shifts`);
                    if (res.ok) {
                        const result = await res.json();
                        const data = result.data || [];
                        data.sort((a: any, b: any) => (a.startTime || '').localeCompare(b.startTime || ''));
                        setShifts(data);
                        setLoading(false);
                    }
                } catch (error) {
                    console.error("Error fetching local shifts:", error);
                }
            };
            fetchLocalShifts();
            const interval = setInterval(fetchLocalShifts, 10000);
            return () => clearInterval(interval);
        } else {
            const q = query(collection(db, 'shifts'), orderBy('startTime', 'asc'));
            const unsubscribe = onSnapshot(q, (snapshot) => {
                const list = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as Shift[];
                setShifts(list);
                setLoading(false);
            });
            return () => unsubscribe();
        }
    }, [isMongoLocalEnabled, localServerUrl]);

    const handleDelete = async (id: string) => {
        if (confirm("Are you sure you want to delete this shift?")) {
            try {
                if (isMongoLocalEnabled) {
                    await fetch(`${localServerUrl}/api/shifts/${id}`, { method: 'DELETE' });
                    setShifts(shifts.filter(s => s.id !== id));
                } else {
                    await deleteDoc(doc(db, 'shifts', id));
                }
            } catch (error) {
                console.error("Error deleting shift:", error);
                alert("Failed to delete shift");
            }
        }
    };

    const handleSave = async (shiftData: any) => {
        setIsSaving(true);
        try {
            const id = editingShift?.id || `shift_${Date.now()}`;
            const finalData = { ...shiftData, id };
            
            if (isMongoLocalEnabled) {
                const method = editingShift ? 'PUT' : 'POST';
                const url = editingShift ? `${localServerUrl}/api/shifts/${id}` : `${localServerUrl}/api/shifts`;
                
                const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(finalData)
                });
                
                if (!res.ok) throw new Error('Failed to save shift to local server');
                
                // Optimistic UI update for better feel
                if (editingShift) {
                    setShifts(shifts.map(s => s.id === id ? finalData : s));
                } else {
                    setShifts([...shifts, finalData].sort((a, b) => a.startTime.localeCompare(b.startTime)));
                }
            } else {
                await setDoc(doc(db, 'shifts', id), finalData);
            }
            setIsModalOpen(false);
            setEditingShift(null);
        } catch (error) {
            console.error("Error saving shift:", error);
            alert("Failed to save shift");
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-xl font-black text-text-main uppercase tracking-tight">Shift Definitions</h2>
                    <p className="text-text-muted text-[10px] font-bold uppercase tracking-widest opacity-60">Define restaurant shifts and timings</p>
                </div>
                <button
                    onClick={() => {
                        setEditingShift(null);
                        setIsModalOpen(true);
                    }}
                    className="bg-primary/20 text-primary px-4 py-2 rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-primary hover:text-black transition-all border border-primary/20 flex items-center gap-2 cursor-pointer"
                >
                    <Plus size={14} />
                    Add New Shift
                </button>
            </div>

            {loading ? (
                <div className="py-20 text-center animate-pulse text-text-muted">Loading Shifts...</div>
            ) : shifts.length === 0 ? (
                <div className="py-20 text-center border-2 border-dashed border-border-subtle rounded-3xl text-text-muted uppercase font-black text-xs tracking-widest">
                    No Shifts Defined Yet
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {shifts.map(shift => (
                        <div key={shift.id} className="bg-surface border border-border-subtle rounded-2xl p-5 hover:border-primary/50 transition-all group">
                            <div className="flex items-start justify-between">
                                <div className="space-y-1">
                                    <h3 className="font-black text-text-main uppercase tracking-tight">{shift.name}</h3>
                                    <div className="flex items-center gap-2 text-text-muted text-[10px] font-bold uppercase">
                                        <Clock size={12} className="text-primary" />
                                        <span>{shift.startTime} - {shift.endTime}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1">
                                    <button
                                        onClick={() => {
                                            setEditingShift(shift);
                                            setIsModalOpen(true);
                                        }}
                                        className="size-8 rounded-lg bg-surface-light hover:bg-primary hover:text-black flex items-center justify-center transition-all cursor-pointer"
                                    >
                                        <Edit2 size={12} />
                                    </button>
                                    <button
                                        onClick={() => handleDelete(shift.id)}
                                        className="size-8 rounded-lg bg-surface-light hover:bg-red-500 hover:text-white flex items-center justify-center transition-all cursor-pointer"
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <ShiftModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSave}
                editingShift={editingShift}
                isSubmitting={isSaving}
            />
        </div>
    );
}
