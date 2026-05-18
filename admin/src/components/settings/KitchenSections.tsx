import { useState, useEffect } from 'react';
import { db } from '../../firebase';
import {
    collection,
    onSnapshot,
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    query,
    where,
    orderBy,
    serverTimestamp
} from 'firebase/firestore';
import axios from 'axios';
import { useLocalServerStore } from '../../store/useLocalServerStore';
import { Plus, Trash2, Edit2, Layout, CheckCircle2, Circle, X } from 'lucide-react';
import ConfirmationModal from '../ui/ConfirmationModal';

interface Category {
    id: string;
    label: string;
}

interface KitchenSection {
    id: string;
    name: string;
    categories: string[];
    targetPrepTime: number; // in minutes
    order: number;
    branchId?: string; // Optional for global, required for branch-specific
    createdAt?: any;
}

export default function KitchenSections({ branchId }: { branchId?: string }) {
    const [sections, setSections] = useState<KitchenSection[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(true);
    const [isAdding, setIsAdding] = useState(false);
    const [saving, setSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [editingSection, setEditingSection] = useState<KitchenSection | null>(null);
    const [newSection, setNewSection] = useState({ name: '', categories: [] as string[], targetPrepTime: 15 });

    // Confirmation Modal
    const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean, sectionId: string | null }>({
        isOpen: false,
        sectionId: null
    });

    const refreshSections = async () => {
        const { isMongoLocalEnabled, mongoIp } = useLocalServerStore.getState();
        if (isMongoLocalEnabled && mongoIp) {
            try {
                const [sectionsResp, categoriesResp] = await Promise.all([
                    axios.get(`http://${mongoIp}:3001/api/kitchen_sections`, { timeout: 5000 }),
                    axios.get(`http://${mongoIp}:3001/api/categories`, { timeout: 5000 })
                ]);
                if (sectionsResp.data.success) {
                    let data = sectionsResp.data.data as KitchenSection[];
                    if (branchId && branchId !== 'all') {
                        data = data.filter(s => s.branchId === branchId);
                    } else {
                        data = data.filter(s => !s.branchId || s.branchId === 'all');
                    }
                    setSections(data);
                }
                if (categoriesResp.data.success) {
                    setCategories(categoriesResp.data.data.map((c: any) => ({ id: c.id, label: c.label })));
                }
            } catch (err) {
                console.error('MongoDB kitchen sections refresh failed:', err);
            }
        }
    };

    useEffect(() => {
        setLoading(true);
        const { isMongoLocalEnabled, mongoIp } = useLocalServerStore.getState();
        let localInterval: ReturnType<typeof setInterval> | null = null;
        let unsubSections: (() => void) | null = null;
        let unsubCategories: (() => void) | null = null;

        if (isMongoLocalEnabled && mongoIp) {
            // --- MONGO MODE: Poll local MongoDB, NO Firebase fallback ---
            refreshSections().then(() => setLoading(false));
            localInterval = setInterval(refreshSections, 5000);
        } else {
            // --- CLOUD MODE: Firestore Listeners ---
            let qSections;
            if (branchId && branchId !== 'all') {
                qSections = query(
                    collection(db, 'kitchen_sections'), 
                    where('branchId', '==', branchId),
                    orderBy('order', 'asc')
                );
            } else {
                qSections = query(
                    collection(db, 'kitchen_sections'),
                    orderBy('order', 'asc')
                );
            }

            const qCategories = query(collection(db, 'categories'), orderBy('order', 'asc'));

            unsubSections = onSnapshot(qSections, (snapshot) => {
                let data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as KitchenSection[];
                if (!branchId || branchId === 'all') {
                    data = data.filter(s => !s.branchId || s.branchId === 'all');
                }
                setSections(data);
                setLoading(false);
            }, (err) => {
                console.error("Error listening to sections:", err);
                setLoading(false);
            });

            unsubCategories = onSnapshot(qCategories, (snapshot) => {
                const data = snapshot.docs.map(doc => ({ id: doc.id, label: doc.data().label })) as Category[];
                setCategories(data);
            });
        }

        return () => {
            if (localInterval) clearInterval(localInterval);
            if (unsubSections) unsubSections();
            if (unsubCategories) unsubCategories();
        };
    }, [branchId]);

    const handleSaveSection = async () => {
        if (!newSection.name.trim()) return;
        setSaving(true);
        const { isMongoLocalEnabled, mongoIp } = useLocalServerStore.getState();
        try {
            if (isMongoLocalEnabled && mongoIp) {
                // --- MONGO MODE ---
                const localData = {
                    name: newSection.name,
                    categories: newSection.categories,
                    targetPrepTime: newSection.targetPrepTime,
                    branchId: branchId || 'all',
                    updatedAt: new Date().toISOString(),
                };
                if (editingSection) {
                    await axios.put(`http://${mongoIp}:3001/api/kitchen_sections/${editingSection.id}`, localData, { timeout: 5000 });
                } else {
                    await axios.post(`http://${mongoIp}:3001/api/kitchen_sections`, {
                        ...localData,
                        order: sections.length,
                        createdAt: new Date().toISOString()
                    }, { timeout: 5000 });
                }
                await refreshSections();
            } else {
                // --- CLOUD MODE ---
                if (editingSection) {
                    await updateDoc(doc(db, 'kitchen_sections', editingSection.id), {
                        name: newSection.name,
                        categories: newSection.categories,
                        targetPrepTime: newSection.targetPrepTime,
                        updatedAt: serverTimestamp(),
                        branchId: branchId || 'all'
                    });
                } else {
                    await addDoc(collection(db, 'kitchen_sections'), {
                        ...newSection,
                        order: sections.length,
                        createdAt: serverTimestamp(),
                        branchId: branchId || 'all'
                    });
                }
            }
            setIsAdding(false);
            setEditingSection(null);
            setNewSection({ name: '', categories: [], targetPrepTime: 15 });
        } catch (err) {
            console.error("Error saving section:", err);
            alert("Failed to save section");
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteSection = async () => {
        if (!confirmDelete.sectionId) return;
        setIsDeleting(true);
        const { isMongoLocalEnabled, mongoIp } = useLocalServerStore.getState();
        try {
            if (isMongoLocalEnabled && mongoIp) {
                await axios.delete(`http://${mongoIp}:3001/api/kitchen_sections/${confirmDelete.sectionId}`, { timeout: 5000 });
                await refreshSections();
            } else {
                await deleteDoc(doc(db, 'kitchen_sections', confirmDelete.sectionId));
            }
            setConfirmDelete({ isOpen: false, sectionId: null });
        } catch (err) {
            console.error("Error deleting section:", err);
            alert("Failed to delete section");
        } finally {
            setIsDeleting(false);
        }
    };

    const toggleCategory = (catId: string) => {
        setNewSection(prev => {
            const exists = prev.categories.includes(catId);
            if (exists) {
                return { ...prev, categories: prev.categories.filter(id => id !== catId) };
            } else {
                return { ...prev, categories: [...prev.categories, catId] };
            }
        });
    };

    if (loading) {
        return <div className="p-8 text-center text-text-muted animate-pulse font-black uppercase tracking-widest">Loading Sections...</div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between mb-2">
                <div>
                    <h3 className="text-lg font-black text-text-main uppercase tracking-tight">Kitchen Sections</h3>
                    <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest mt-1">Split orders into multiple screens/stations</p>
                </div>
                <button
                    onClick={() => {
                        setIsAdding(true);
                        setEditingSection(null);
                        setNewSection({ name: '', categories: [], targetPrepTime: 15 });
                    }}
                    className="p-3 bg-primary text-black rounded-xl hover:scale-105 transition-all shadow-lg shadow-primary/20 flex items-center gap-2 cursor-pointer"
                >
                    <Plus size={18} />
                    <span className="text-[10px] font-black uppercase tracking-widest">Add Section</span>
                </button>
            </div>

            {/* List of Sections */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sections.map((section) => (
                    <div key={section.id} className="bg-surface-light border border-border-subtle rounded-2xl p-5 hover:border-primary/30 transition-all flex flex-col justify-between group">
                        <div>
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-3">
                                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                                        <Layout size={20} />
                                    </div>
                                    <h4 className="font-black text-text-main uppercase text-sm tracking-wide">{section.name}</h4>
                                </div>
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button
                                        onClick={() => {
                                            setEditingSection(section);
                                            setNewSection({ name: section.name, categories: section.categories, targetPrepTime: section.targetPrepTime || 15 });
                                            setIsAdding(true);
                                        }}
                                        className="p-2 text-text-muted hover:text-primary transition-colors cursor-pointer"
                                    >
                                        <Edit2 size={16} />
                                    </button>
                                    <button
                                        onClick={() => setConfirmDelete({ isOpen: true, sectionId: section.id })}
                                        className="p-2 text-text-muted hover:text-red-500 transition-colors cursor-pointer"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <span className="text-[8px] font-black uppercase text-text-muted tracking-[0.2em]">Assigned Categories:</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {section.categories.length > 0 ? (
                                        section.categories.map(catId => {
                                            const cat = categories.find(c => c.id === catId);
                                            return (
                                                <span key={catId} className="px-2 py-1 bg-surface-lighter border border-border-subtle rounded-lg text-[10px] font-bold text-text-main">
                                                    {cat?.label || 'Unknown'}
                                                </span>
                                            );
                                        })
                                    ) : (
                                        <span className="text-[10px] text-red-500/50 italic font-medium uppercase">No categories assigned</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="mt-6 pt-4 border-t border-border-subtle/50 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="text-[8px] font-black text-text-muted uppercase">Ready for Station</span>
                                <div className="size-1.5 rounded-full bg-green-500"></div>
                            </div>
                            <span className="text-[10px] font-black text-primary italic">#Section {sections.indexOf(section) + 1}</span>
                        </div>
                    </div>
                ))}

                {sections.length === 0 && !isAdding && (
                    <div className="col-span-full py-12 flex flex-col items-center justify-center bg-surface-light border-2 border-dashed border-border-subtle rounded-3xl opacity-50">
                        <Layout className="size-12 text-text-muted mb-4" />
                        <p className="text-xs font-black uppercase tracking-widest text-text-muted">No sections created yet</p>
                    </div>
                )}
            </div>

            {/* Add/Edit Modal (Simplified as an overlay or similar) */}
            {isAdding && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300"
                    onClick={() => !saving && setIsAdding(false)}
                >
                    <div
                        className="bg-surface border border-border-subtle rounded-[2rem] w-full max-w-lg p-8 shadow-2xl animate-in zoom-in-95 duration-300 relative"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            onClick={() => setIsAdding(false)}
                            className="absolute top-6 right-6 text-text-muted hover:text-red-500 p-2 cursor-pointer transition-all hover:rotate-90"
                            disabled={saving}
                        >
                            <X className="size-6" />
                        </button>

                        <div className="flex items-center justify-between mb-8">
                            <div>
                                <h3 className="text-xl font-black text-text-main uppercase tracking-tight">{editingSection ? 'Modify' : 'New'} Kitchen Section</h3>
                                <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest">Configure your kitchen workflow</p>
                            </div>
                        </div>

                        <div className="space-y-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Section Name</label>
                                <input
                                    type="text"
                                    value={newSection.name}
                                    onChange={(e) => setNewSection({ ...newSection, name: e.target.value })}
                                    placeholder="e.g. Grill & Fried Items"
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Target Prep Time (Minutes)</label>
                                <input
                                    type="number"
                                    value={newSection.targetPrepTime}
                                    onChange={(e) => setNewSection({ ...newSection, targetPrepTime: parseInt(e.target.value) || 1 })}
                                    className="w-full bg-surface-light border border-border-subtle rounded-2xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold"
                                />
                                <p className="text-[9px] text-text-muted font-bold italic mt-1 px-1">Orders exceeding this time will be flagged red in the display.</p>
                            </div>

                            <div className="space-y-3">
                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest pl-1">Assign Categories</label>
                                <div className="grid grid-cols-2 gap-2 max-h-[30vh] overflow-y-auto no-scrollbar p-1">
                                    {categories.map(cat => (
                                        <button
                                            key={cat.id}
                                            onClick={() => toggleCategory(cat.id)}
                                            className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer ${newSection.categories.includes(cat.id)
                                                ? 'bg-primary/10 border-primary text-primary'
                                                : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/50'
                                                }`}
                                        >
                                            {newSection.categories.includes(cat.id) ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                                            <span className="text-[10px] font-black uppercase tracking-tight truncate">{cat.label}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex items-center gap-4 pt-4">
                                <button
                                    onClick={() => setIsAdding(false)}
                                    className="flex-1 py-4 bg-surface-light text-text-muted font-black uppercase tracking-widest rounded-2xl border border-border-subtle hover:bg-surface-lighter transition-all cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSaveSection}
                                    disabled={!newSection.name.trim() || saving}
                                    className="flex-[2] py-4 bg-primary text-black font-black uppercase tracking-widest rounded-2xl hover:scale-105 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                                >
                                    {saving && <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />}
                                    {editingSection ? 'Save Changes' : 'Create Section'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={confirmDelete.isOpen}
                onClose={() => !isDeleting && setConfirmDelete({ isOpen: false, sectionId: null })}
                onConfirm={handleDeleteSection}
                title="Delete Kitchen Section"
                message="Are you sure you want to delete this kitchen section? This will not affect the products themselves, but this display station will no longer be available."
                confirmText="Delete Section"
                variant="danger"
                isLoading={isDeleting}
            />
        </div>
    );
}
