import { useState, useEffect } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    doc,
    setDoc,
    deleteDoc,
    query,
    orderBy,
    serverTimestamp
} from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { firebaseConfig } from '../firebase';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';
import {
    UserPlus,
    Edit2,
    Settings,
    CreditCard,
    Utensils,
    LayoutDashboard,
    Receipt,
    ChefHat,
    Truck,
    Tag,
    BarChart3,
    ShoppingBag,
    Bike,
    X,
    Lock,
    SearchX,
    ChevronDown,
    Trash2
} from 'lucide-react';

interface Staff {
    id: string;
    email: string;
    displayName: string;
    role: 'superadmin' | 'manager' | 'cashier' | 'waiter' | 'chef' | 'rider' | 'accountant';
    permissions: string[];
    categoryAccess?: string[];
    deliveryMethodAccess?: string[];
    createdAt?: any;
}

const ALL_PAGES = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="size-4" />, path: '/' },
    { id: 'orders', label: 'Orders', icon: <Receipt className="size-4" />, path: '/orders' },
    { id: 'kitchen', label: 'Kitchen', icon: <ChefHat className="size-4" />, path: '/kitchen' },
    { id: 'dispatch', label: 'Dispatch', icon: <Truck className="size-4" />, path: '/dispatch' },
    { id: 'order-taker', label: 'Order Taker', icon: <CreditCard className="size-4" />, path: '/order-taker' },
    { id: 'tables', label: 'Tables', icon: <Utensils className="size-4" />, path: '/tables' },
    { id: 'menu', label: 'Menu Mgmt', icon: <Utensils className="size-4" />, path: '/menu-managment' },
    { id: 'inventory', label: 'Inventory', icon: <ShoppingBag className="size-4" />, path: '/inventory' },
    { id: 'expenses', label: 'Expenses', icon: <Receipt className="size-4" />, path: '/expenses' },
    { id: 'staff', label: 'Staff Admin', icon: <UserPlus className="size-4" />, path: '/staff' },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="size-4" />, path: '/analytics' },
    { id: 'settings', label: 'Settings', icon: <Settings className="size-4" />, path: '/settings' },
];

export default function StaffManagement() {
    const { role } = useAuth();
    const { searchQuery } = useSearch();
    const [staffList, setStaffList] = useState<Staff[]>([]);
    const [categories, setCategories] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingStaff, setEditingStaff] = useState<Staff | null>(null);

    const [formData, setFormData] = useState({
        email: '',
        password: '',
        displayName: '',
        role: 'cashier' as Staff['role'],
        permissions: [] as string[],
        categoryAccess: [] as string[],
        deliveryMethodAccess: [] as string[]
    });

    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        staffId: '',
        title: '',
        message: ''
    });

    useEffect(() => {
        const q = query(collection(db, 'admins'), orderBy('displayName', 'asc'));
        const unsubscribeAdmins = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Staff[];
            setStaffList(list);
            setLoading(false);
        });

        const qCats = query(collection(db, 'categories'), orderBy('order', 'asc'));
        const unsubscribeCats = onSnapshot(qCats, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setCategories(list);
        });

        return () => {
            unsubscribeAdmins();
            unsubscribeCats();
        };
    }, []);

    const handleSaveStaff = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;
        setIsSubmitting(true);
        try {
            const email = formData.email.toLowerCase().trim();
            const staffData: any = {
                email,
                displayName: formData.displayName,
                role: formData.role,
                permissions: formData.permissions,
                categoryAccess: formData.categoryAccess,
                deliveryMethodAccess: formData.deliveryMethodAccess,
                updatedAt: serverTimestamp(),
                createdAt: editingStaff?.createdAt || serverTimestamp()
            };

            if (formData.role === 'superadmin') {
                staffData.permissions = ALL_PAGES.map(p => p.id);
            }

            if (!editingStaff) {
                if (formData.password.length < 6) {
                    alert("Password must be at least 6 characters");
                    setIsSubmitting(false);
                    return;
                }
                const secondaryApp = initializeApp(firebaseConfig, "Secondary");
                const secondaryAuth = getAuth(secondaryApp);
                await createUserWithEmailAndPassword(secondaryAuth, email, formData.password);
                await signOut(secondaryAuth);
                await deleteApp(secondaryApp);
            }

            await setDoc(doc(db, 'admins', email), staffData);

            setIsModalOpen(false);
            setEditingStaff(null);
            resetForm();
        } catch (err: any) {
            console.error(err);
            if (err.code === 'auth/email-already-in-use') {
                alert("This email is already registered.");
            } else {
                alert("Error saving staff member: " + err.message);
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    const resetForm = () => {
        setFormData({
            email: '',
            password: '',
            displayName: '',
            role: 'cashier',
            permissions: [],
            categoryAccess: [],
            deliveryMethodAccess: []
        });
    };

    const handleDeleteStaff = async () => {
        try {
            await deleteDoc(doc(db, 'admins', confirmModal.staffId));
            setConfirmModal({ ...confirmModal, isOpen: false, staffId: '', title: '', message: '' });
        } catch (err) {
            console.error(err);
        }
    };

    const handleEdit = (staff: Staff) => {
        setEditingStaff(staff);
        setFormData({
            email: staff.email,
            password: '',
            displayName: staff.displayName,
            role: staff.role,
            permissions: staff.permissions || [],
            categoryAccess: staff.categoryAccess || [],
            deliveryMethodAccess: staff.deliveryMethodAccess || []
        });
        setIsModalOpen(true);
    };

    const getRoleBadgeColor = (role: string) => {
        switch (role) {
            case 'superadmin': return 'bg-red-500/10 text-red-500 border-red-500/20';
            case 'manager': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
            case 'cashier': return 'bg-green-500/10 text-green-500 border-green-500/20';
            case 'waiter': return 'bg-orange-500/10 text-orange-500 border-orange-500/20';
            case 'chef': return 'bg-purple-500/10 text-purple-500 border-purple-500/20';
            case 'rider': return 'bg-teal-500/10 text-teal-500 border-teal-500/20';
            case 'accountant': return 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20';
            default: return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
        }
    };

    const filteredStaff = staffList.filter(s =>
        s.displayName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.email?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (role !== 'superadmin' && !loading) {
        return (
            <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="size-20 rounded-full bg-red-500/10 flex items-center justify-center mb-6">
                    <Lock className="size-10 text-red-500" />
                </div>
                <h2 className="text-2xl font-black text-text-main uppercase tracking-tight">Access Denied</h2>
                <p className="text-text-muted mt-2 max-w-sm">Only Superadmins can manage staff accounts.</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1">
                    <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tight uppercase">Staff Management</h1>
                    <p className="text-text-muted text-xs md:text-sm uppercase tracking-widest font-bold opacity-60">Manage accounts and platform permissions</p>
                </div>
                <button
                    onClick={() => {
                        setEditingStaff(null);
                        resetForm();
                        setIsModalOpen(true);
                    }}
                    className="bg-primary text-black px-8 py-4 rounded-2xl font-black uppercase tracking-widest text-xs hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/20 flex items-center justify-center gap-2 cursor-pointer w-full md:w-auto"
                >
                    <UserPlus className="size-4" />
                    Add Staff Member
                </button>
            </div>

            {/* Desktop Table View */}
            <div className="hidden lg:block bg-surface border border-border-subtle rounded-[2rem] overflow-hidden shadow-2xl">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-dark/20 border-b border-border-subtle text-[10px] font-black uppercase tracking-widest text-text-muted">
                            <th className="p-6 pl-10">Name / Email</th>
                            <th className="p-6">Role</th>
                            <th className="p-6">Permissions</th>
                            <th className="p-6 text-right pr-10">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y border-border-subtle">
                        {loading ? (
                            <tr>
                                <td colSpan={4} className="p-20 text-center text-text-muted font-bold uppercase text-xs tracking-widest animate-pulse">Loading Staff Directory...</td>
                            </tr>
                        ) : filteredStaff.length === 0 ? (
                            <tr>
                                <td colSpan={4} className="p-20 text-center">
                                    <div className="flex flex-col items-center opacity-30">
                                        <SearchX className="size-12 mb-3" />
                                        <p className="text-[10px] font-black uppercase tracking-widest">No staff members found</p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            filteredStaff.map((member) => (
                                <tr key={member.id} className="group hover:bg-surface-light transition-colors">
                                    <td className="p-6 pl-10">
                                        <div className="flex items-center gap-4">
                                            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-black text-sm border border-primary/20">
                                                {member.displayName?.[0].toUpperCase() || '?'}
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="font-black text-text-main text-sm uppercase tracking-tight group-hover:text-primary transition-colors">{member.displayName}</span>
                                                <span className="text-[10px] text-text-muted font-medium">{member.email}</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="p-6">
                                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${getRoleBadgeColor(member.role)}`}>
                                            {member.role}
                                        </span>
                                    </td>
                                    <td className="p-6">
                                        <div className="flex flex-wrap gap-1.5 max-w-sm">
                                            {member.permissions?.slice(0, 3).map(p => (
                                                <span key={p} className="px-2 py-0.5 bg-surface-light border border-border-subtle rounded text-[8px] font-black text-text-muted uppercase">
                                                    {p}
                                                </span>
                                            ))}
                                            {member.permissions?.length > 3 && (
                                                <span className="px-2 py-0.5 bg-primary/10 border border-primary/20 rounded text-[8px] font-black text-primary uppercase">
                                                    +{member.permissions.length - 3}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="p-6 text-right pr-10">
                                        <div className="flex items-center justify-end gap-2">
                                            <button
                                                onClick={() => handleEdit(member)}
                                                className="size-9 rounded-full border border-border-subtle hover:border-primary/30 hover:bg-primary/10 text-text-muted hover:text-primary transition-all flex items-center justify-center cursor-pointer"
                                            >
                                                <Edit2 className="size-4" />
                                            </button>
                                            <button
                                                onClick={() => setConfirmModal({
                                                    isOpen: true,
                                                    staffId: member.id,
                                                    title: 'Remove Staff',
                                                    message: `Are you sure you want to remove ${member.displayName}? This will revoke all access.`
                                                })}
                                                className="size-9 rounded-full border border-border-subtle hover:border-red-500/30 hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-all flex items-center justify-center cursor-pointer"
                                            >
                                                <Trash2 className="size-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Mobile Card View */}
            <div className="lg:hidden space-y-4">
                {filteredStaff.map((member) => (
                    <div key={member.id} className="bg-surface border border-border-subtle rounded-3xl p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-black border border-primary/20">
                                    {member.displayName?.[0].toUpperCase() || '?'}
                                </div>
                                <div className="flex flex-col">
                                    <span className="font-black text-text-main text-sm uppercase tracking-tight">{member.displayName}</span>
                                    <span className="text-[10px] text-text-muted font-medium">{member.email}</span>
                                </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest border ${getRoleBadgeColor(member.role)}`}>
                                {member.role}
                            </span>
                        </div>
                        <div className="pt-4 border-t border-border-subtle flex gap-2">
                            <button
                                onClick={() => handleEdit(member)}
                                className="flex-1 flex items-center justify-center gap-2 py-3 bg-surface-light text-text-main rounded-xl text-[10px] font-black uppercase cursor-pointer"
                            >
                                <Edit2 className="size-3" /> Edit
                            </button>
                            <button
                                onClick={() => setConfirmModal({
                                    isOpen: true,
                                    staffId: member.id,
                                    title: 'Remove Staff',
                                    message: `Remove ${member.displayName}?`
                                })}
                                className="px-5 flex items-center justify-center bg-red-500/10 text-red-500 rounded-xl cursor-pointer"
                            >
                                <Trash2 className="size-3" />
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {/* Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-dark/90 backdrop-blur-sm" onClick={() => setIsModalOpen(false)}></div>
                    <form onSubmit={handleSaveStaff} className="relative bg-surface border border-border-subtle w-full max-w-4xl max-h-[90vh] rounded-[2rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col">
                        <div className="p-6 border-b border-border-subtle flex justify-between items-center">
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tight">
                                {editingStaff ? 'Edit Staff Member' : 'Add New Staff Member'}
                            </h2>
                            <button type="button" onClick={() => setIsModalOpen(false)} className="text-text-muted hover:text-text-main cursor-pointer">
                                <X className="size-6" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 space-y-6 no-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Details */}
                                <div className="space-y-4">
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Account Details</h3>
                                    <div className="space-y-4">
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Full Name</label>
                                            <input
                                                required
                                                type="text"
                                                value={formData.displayName}
                                                onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Email Address</label>
                                            <input
                                                required
                                                type="email"
                                                disabled={!!editingStaff}
                                                value={formData.email}
                                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm disabled:opacity-40"
                                            />
                                        </div>
                                        {!editingStaff && (
                                            <div className="space-y-1.5">
                                                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Password</label>
                                                <input
                                                    required
                                                    type="password"
                                                    value={formData.password}
                                                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                                    className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                                />
                                            </div>
                                        )}
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Role</label>
                                            <div className="relative">
                                                <select
                                                    value={formData.role}
                                                    onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
                                                    className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm appearance-none cursor-pointer [&>option]:bg-surface [&>option]:text-text-main"
                                                >
                                                    <option value="cashier">Standard Cashier</option>
                                                    <option value="waiter">Floor Staff / Waiter</option>
                                                    <option value="chef">Kitchen Staff / Chef</option>
                                                    <option value="rider">Delivery Personnel / Rider</option>
                                                    <option value="manager">Tactical Manager</option>
                                                    <option value="accountant">Accountant / Auditor</option>
                                                    <option value="superadmin">Grand Executive (Superadmin)</option>
                                                </select>
                                                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none" />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Permissions */}
                                <div className="space-y-4">
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Page Permissions</h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {ALL_PAGES.map(perm => (
                                            <button
                                                key={perm.id}
                                                type="button"
                                                onClick={() => {
                                                    const current = formData.permissions;
                                                    const updated = current.includes(perm.id)
                                                        ? current.filter(p => p !== perm.id)
                                                        : [...current, perm.id];
                                                    setFormData({ ...formData, permissions: updated });
                                                }}
                                                className={`flex items-center gap-2.5 p-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.permissions.includes(perm.id)
                                                    ? 'bg-primary border-primary text-black'
                                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/40'
                                                    }`}
                                            >
                                                <span className={formData.permissions.includes(perm.id) ? 'text-black' : 'text-primary'}>
                                                    {perm.icon}
                                                </span>
                                                {perm.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Conditional Access Row */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Delivery Method Access - Only show if POS or Dispatch is selected */}
                                {(formData.permissions.includes('order-taker') || formData.permissions.includes('dispatch')) && (
                                    <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                                        <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Delivery Method Access</h3>
                                        <div className="grid grid-cols-2 gap-2">
                                            {[
                                                { id: 'pickup', label: 'Takeaway', icon: <ShoppingBag className="size-4" /> },
                                                { id: 'delivery', label: 'Delivery', icon: <Truck className="size-4" /> },
                                                { id: 'dine_in', label: 'Dine In', icon: <Utensils className="size-4" /> },
                                                { id: 'rider', label: 'Riders', icon: <Bike className="size-4" /> },
                                            ].map(method => (
                                                <button
                                                    key={method.id}
                                                    type="button"
                                                    onClick={() => {
                                                        const current = formData.deliveryMethodAccess || [];
                                                        const updated = current.includes(method.id)
                                                            ? current.filter(id => id !== method.id)
                                                            : [...current, method.id];
                                                        setFormData({ ...formData, deliveryMethodAccess: updated });
                                                    }}
                                                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.deliveryMethodAccess?.includes(method.id)
                                                        ? 'bg-primary border-primary text-black'
                                                        : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/40'
                                                        }`}
                                                >
                                                    {method.icon}
                                                    {method.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Sector Access - Only show if Kitchen or POS is selected */}
                                {(formData.permissions.includes('kitchen') || formData.permissions.includes('order-taker')) && (
                                    <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                                        <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Sector Access (Categories)</h3>
                                        <div className="grid grid-cols-2 gap-2">
                                            {categories.map(cat => (
                                                <button
                                                    key={cat.id}
                                                    type="button"
                                                    onClick={() => {
                                                        const current = formData.categoryAccess || [];
                                                        const updated = current.includes(cat.id)
                                                            ? current.filter(id => id !== cat.id)
                                                            : [...current, cat.id];
                                                        setFormData({ ...formData, categoryAccess: updated });
                                                    }}
                                                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.categoryAccess?.includes(cat.id)
                                                        ? 'bg-primary border-primary text-black'
                                                        : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/40'
                                                        }`}
                                                >
                                                    <Tag className="size-3" />
                                                    <span className="truncate">{cat.label || cat.name}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="p-6 border-t border-border-subtle flex justify-end gap-3 bg-dark/20">
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="px-6 py-3 text-text-muted font-black uppercase text-[10px] tracking-widest hover:text-text-main cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="px-8 py-3 bg-primary text-black font-black uppercase text-[10px] tracking-widest rounded-xl hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 cursor-pointer"
                            >
                                {isSubmitting ? 'Saving...' : editingStaff ? 'Update Accountant' : 'Create Accountant'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ ...confirmModal, isOpen: false, staffId: '', title: '', message: '' })}
                onConfirm={handleDeleteStaff}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText="Delete Account"
                variant="danger"
            />
        </div>
    );
}
