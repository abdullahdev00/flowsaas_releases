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
import { useAuth } from '../../context/AuthContext';

interface ShiftManagementProps {
    externalShifts?: Shift[];
    onRefresh?: () => void;
}

export default function ShiftManagement({ externalShifts, onRefresh }: ShiftManagementProps) {
    const [internalShifts, setInternalShifts] = useState<Shift[]>([]);
    const shifts = externalShifts || internalShifts;
    const [loading, setLoading] = useState(!externalShifts);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingShift, setEditingShift] = useState<Shift | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const { isMongoLocalEnabled, localServerUrl, isSqliteLocalEnabled, isSqliteCloudSyncEnabled } = useLocalServerStore();
    const { businessId, isFirebaseLegacy } = useAuth();

    const fetchLocalShifts = async () => {
        try {
            const res = await fetch(`${localServerUrl}/api/shifts`);
            if (res.ok) {
                const result = await res.json();
                const data = result.data || [];
                data.sort((a: any, b: any) => (a.startTime || '').localeCompare(b.startTime || ''));
                setInternalShifts(data);
                setLoading(false);
            }
        } catch (error) {
            console.error("Error fetching local shifts:", error);
        }
    };

    const fetchSqliteShifts = async () => {
        try {
            const { sqliteService } = await import('../../services/sqliteService');
            await sqliteService.initialize();

            const rows = await sqliteService.query('SELECT data FROM shifts');
            const data = rows.map(r => JSON.parse(r.data)) as Shift[];
            const filteredList = data.filter(shift => {
                if (isFirebaseLegacy) return true;
                if (!businessId) return true;
                return !shift.businessId || shift.businessId === businessId;
            });
            filteredList.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
            setInternalShifts(prev => JSON.stringify(prev) === JSON.stringify(filteredList) ? prev : filteredList);
            setLoading(false);
        } catch (error) {
            console.error("Error fetching SQLite shifts:", error);
        }
    };

    useEffect(() => {
        if (externalShifts) {
            setLoading(false);
            return;
        }
        if (isSqliteLocalEnabled) {
            fetchSqliteShifts();
            const interval = setInterval(fetchSqliteShifts, 5000);
            return () => clearInterval(interval);
        }
        if (isMongoLocalEnabled) {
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
                
                // Filter in JS to handle missing businessId and avoid complex indexes
                const filteredList = list.filter(shift => {
                    if (isFirebaseLegacy) return true;
                    if (!businessId) return true; // Show all if no business context
                    return !shift.businessId || shift.businessId === businessId;
                });

                setInternalShifts(prev => JSON.stringify(prev) === JSON.stringify(filteredList) ? prev : filteredList);
                setLoading(false);
            });
            return () => unsubscribe();
        }
    }, [isMongoLocalEnabled, localServerUrl, businessId, isFirebaseLegacy, externalShifts, isSqliteLocalEnabled]);

    const handleDelete = async (id: string) => {
        if (confirm("Are you sure you want to delete this shift?")) {
            try {
                if (isSqliteLocalEnabled) {
                    const { sqliteService } = await import('../../services/sqliteService');
                    await sqliteService.initialize();
                    await sqliteService.run('DELETE FROM shifts WHERE id = ?', [id]);
                    
                    if (isSqliteCloudSyncEnabled && navigator.onLine) {
                        try {
                            await deleteDoc(doc(db, 'shifts', id));
                        } catch (fbErr) {
                            console.error('[Shift Delete Sync] Firestore delete failed:', fbErr);
                        }
                    }
                    if (onRefresh) onRefresh();
                    else setInternalShifts(shifts.filter(s => s.id !== id));
                } else if (isMongoLocalEnabled) {
                    await fetch(`${localServerUrl}/api/shifts/${id}`, { method: 'DELETE' });
                    if (onRefresh) onRefresh();
                    else setInternalShifts(shifts.filter(s => s.id !== id));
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
            const finalData = { ...shiftData, id, ...(businessId ? { businessId } : {}) };
            
            if (isSqliteLocalEnabled) {
                const { sqliteService } = await import('../../services/sqliteService');
                await sqliteService.initialize();
                
                let syncStatus = 'pending';
                if (isSqliteCloudSyncEnabled && navigator.onLine) {
                    try {
                        await setDoc(doc(db, 'shifts', id), finalData);
                        syncStatus = 'synced';
                    } catch (fbErr) {
                        console.error('[Shift Save Sync] Firestore set failed:', fbErr);
                    }
                }
                
                await sqliteService.run(
                    'INSERT INTO shifts (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt, syncStatus=excluded.syncStatus',
                    [id, JSON.stringify(finalData), new Date().toISOString(), syncStatus]
                );
                
                if (onRefresh) {
                    onRefresh();
                } else {
                    if (editingShift) {
                        setInternalShifts(prev => prev.map(s => s.id === id ? finalData : s));
                    } else {
                        setInternalShifts(prev => [...prev, finalData].sort((a, b) => a.startTime.localeCompare(b.startTime)));
                    }
                }
            } else if (isMongoLocalEnabled) {
                const method = editingShift ? 'PUT' : 'POST';
                const url = editingShift ? `${localServerUrl}/api/shifts/${id}` : `${localServerUrl}/api/shifts`;
                
                const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(finalData)
                });
                
                if (!res.ok) throw new Error('Failed to save shift to local server');
                
                if (onRefresh) {
                    onRefresh();
                } else {
                    // Optimistic UI update for better feel
                    if (editingShift) {
                        setInternalShifts(shifts.map(s => s.id === id ? finalData : s));
                    } else {
                        setInternalShifts([...shifts, finalData].sort((a, b) => a.startTime.localeCompare(b.startTime)));
                    }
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
