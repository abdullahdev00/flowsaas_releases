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

interface Staff {
    id: string; // This will be the email for ease of lookup
    email: string;
    displayName: string;
    role: 'superadmin' | 'manager' | 'cashier' | 'waiter';
    permissions: string[];
    categoryAccess?: string[];
    deliveryMethodAccess?: string[];
    createdAt?: any;
}

const ALL_PAGES = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', path: '/' },
    { id: 'orders', label: 'Orders', icon: 'receipt_long', path: '/orders' },
    { id: 'kitchen', label: 'Kitchen', icon: 'kitchen', path: '/kitchen' },
    { id: 'dispatch', label: 'Dispatch', icon: 'local_shipping', path: '/dispatch' },
    { id: 'order-taker', label: 'Order Taker', icon: 'point_of_sale', path: '/order-taker' },
    { id: 'tables', label: 'Tables', icon: 'table_restaurant', path: '/tables' },
    { id: 'menu', label: 'Menu Items', icon: 'lunch_dining', path: '/menu' },
    { id: 'deals', label: 'Deals', icon: 'sell', path: '/deals' },
    { id: 'coupons', label: 'Coupons', icon: 'confirmation_number', path: '/coupons' },
    { id: 'customers', label: 'Customers', icon: 'people', path: '/customers' },
    { id: 'staff', label: 'Staff Management', icon: 'badge', path: '/staff' },
    { id: 'analytics', label: 'Analytics', icon: 'monitoring', path: '/analytics' },
    { id: 'settings', label: 'Settings', icon: 'settings', path: '/settings' },
];

export default function StaffManagement() {
    const { user, role } = useAuth();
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

            // If superadmin, they automatically have all permissions
            if (formData.role === 'superadmin') {
                staffData.permissions = ALL_PAGES.map(p => p.id);
            }

            // Create Firebase Auth User if it's a new staff member
            if (!editingStaff) {
                if (formData.password.length < 6) {
                    alert("Password must be at least 6 characters");
                    setIsSubmitting(false);
                    return;
                }

                // Initialize secondary app to create user without logging out admin
                const secondaryApp = initializeApp(firebaseConfig, "Secondary");
                const secondaryAuth = getAuth(secondaryApp);

                await createUserWithEmailAndPassword(secondaryAuth, email, formData.password);
                await signOut(secondaryAuth);
                await deleteApp(secondaryApp);
            }

            await setDoc(doc(db, 'admins', email), staffData);

            setIsModalOpen(false);
            setEditingStaff(null);
            setFormData({
                email: '',
                password: '',
                displayName: '',
                role: 'cashier',
                permissions: [],
                categoryAccess: [],
                deliveryMethodAccess: []
            });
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

    const handleDeleteStaff = async () => {
        try {
            await deleteDoc(doc(db, 'admins', confirmModal.staffId));
            setConfirmModal({ ...confirmModal, isOpen: false, staffId: '', title: '', message: '' });
        } catch (err) {
            console.error(err);
        }
    };

    const togglePermission = (pageId: string) => {
        setFormData(prev => {
            const current = [...prev.permissions];
            if (current.includes(pageId)) {
                return { ...prev, permissions: current.filter(id => id !== pageId) };
            } else {
                return { ...prev, permissions: [...current, pageId] };
            }
        });
    };

    const toggleCategoryAccess = (categoryId: string) => {
        setFormData(prev => {
            const current = [...prev.categoryAccess];
            if (current.includes(categoryId)) {
                return { ...prev, categoryAccess: current.filter(id => id !== categoryId) };
            } else {
                return { ...prev, categoryAccess: [...current, categoryId] };
            }
        });
    };

    const toggleDeliveryMethodAccess = (method: string) => {
        setFormData(prev => {
            const current = [...(prev.deliveryMethodAccess || [])];
            if (current.includes(method)) {
                return { ...prev, deliveryMethodAccess: current.filter(m => m !== method) };
            } else {
                return { ...prev, deliveryMethodAccess: [...current, method] };
            }
        });
    };

    const getRoleBadgeColor = (role: string) => {
        switch (role) {
            case 'superadmin': return 'bg-red-500/10 text-red-500 border-red-500/20';
            case 'manager': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
            case 'cashier': return 'bg-green-500/10 text-green-500 border-green-500/20';
            case 'waiter': return 'bg-orange-500/10 text-orange-500 border-orange-500/20';
            default: return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
        }
    };

    if (role !== 'superadmin' && !loading && staffList.length > 0) {
        return (
            <div className="flex flex-col items-center justify-center py-20 text-center">
                <span className="material-symbols-outlined text-6xl text-red-500 mb-4">lock</span>
                <h2 className="text-2xl font-black text-white uppercase tracking-tight">Access Denied</h2>
                <p className="text-gray-500 mt-2">Only Superadmins can manage staff members.</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1">
                    <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight uppercase">Staff Management</h1>
                    <p className="text-gray-500 text-xs md:text-sm italic">Control access roles and page-level permissions</p>
                </div>
                <button
                    onClick={() => {
                        setEditingStaff(null);
                        setFormData({
                            email: '',
                            password: '',
                            displayName: '',
                            role: 'cashier',
                            permissions: [],
                            categoryAccess: [],
                            deliveryMethodAccess: []
                        });
                        setIsModalOpen(true);
                    }}
                    className="bg-primary text-black px-6 py-4 rounded-2xl font-black uppercase tracking-widest text-xs hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/10 flex items-center justify-center gap-2 cursor-pointer w-full md:w-auto"
                >
                    <span className="material-symbols-outlined text-sm font-black">person_add</span>
                    Register Staff
                </button>
            </div>

            {/* Staff List - Desktop Table / Mobile Cards */}
            <div className="bg-surface border border-white/5 rounded-[2rem] md:rounded-[2.5rem] overflow-hidden shadow-2xl relative">
                <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-20"></div>

                {/* Desktop view */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-white/5 text-[10px] font-black text-gray-500 uppercase tracking-[0.2em] border-b border-white/5">
                                <th className="px-8 py-5">Staff Member</th>
                                <th className="px-8 py-5">Role</th>
                                <th className="px-8 py-5">Permissions</th>
                                <th className="px-8 py-5 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {staffList.map((staff) => (
                                <tr key={staff.id} className="hover:bg-white/[0.02] transition-colors group">
                                    <td className="px-8 py-6">
                                        <div className="flex items-center gap-4">
                                            <div className="size-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center border border-primary/20 shadow-lg shadow-black/20">
                                                <span className="text-primary font-black text-sm">{staff.displayName?.charAt(0).toUpperCase()}</span>
                                            </div>
                                            <div>
                                                <p className="text-white font-bold text-sm tracking-tight">{staff.displayName}</p>
                                                <p className="text-gray-500 text-[10px] font-medium">{staff.email}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-8 py-6">
                                        <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase border ${getRoleBadgeColor(staff.role)}`}>
                                            {staff.role}
                                        </span>
                                    </td>
                                    <td className="px-8 py-6">
                                        <div className="flex flex-wrap gap-1.5 max-w-sm">
                                            {staff.role === 'superadmin' ? (
                                                <span className="text-[10px] text-primary font-black uppercase italic tracking-wider">Full Access Shield Active</span>
                                            ) : (
                                                staff.permissions?.map(p => (
                                                    <span key={p} className="px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-[8px] text-gray-400 font-black uppercase tracking-widest">
                                                        {p.replace('-', ' ')}
                                                    </span>
                                                ))
                                            )}
                                            {(!staff.permissions || staff.permissions.length === 0) && staff.role !== 'superadmin' && (
                                                <span className="text-[10px] text-gray-700 italic font-medium uppercase tracking-widest">No Privileges Found</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-8 py-6 text-right">
                                        <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0">
                                            <button
                                                onClick={() => {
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
                                                }}
                                                className="size-9 flex items-center justify-center bg-white/5 border border-white/10 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                                            >
                                                <span className="material-symbols-outlined text-base">edit</span>
                                            </button>
                                            <button
                                                onClick={() => setConfirmModal({
                                                    isOpen: true,
                                                    staffId: staff.id,
                                                    title: "Remove Staff Access",
                                                    message: `Are you sure you want to terminate access for ${staff.displayName}? This action will permanently revoke their administrative rights.`
                                                })}
                                                disabled={staff.role === 'superadmin' && staff.email === user?.email}
                                                className="size-9 flex items-center justify-center bg-white/5 border border-white/10 rounded-xl text-gray-500 hover:text-red-500 hover:bg-red-500/10 transition-all cursor-pointer disabled:opacity-0"
                                            >
                                                <span className="material-symbols-outlined text-base">person_remove</span>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Mobile view cards */}
                <div className="md:hidden divide-y divide-white/5">
                    {staffList.map((staff) => (
                        <div key={staff.id} className="p-6 space-y-4">
                            <div className="flex justify-between items-start">
                                <div className="flex items-center gap-4">
                                    <div className="size-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center border border-primary/20">
                                        <span className="text-primary font-black text-sm">{staff.displayName?.charAt(0).toUpperCase()}</span>
                                    </div>
                                    <div className="space-y-0.5">
                                        <p className="text-white font-black text-sm">{staff.displayName}</p>
                                        <p className="text-gray-500 text-[9px] font-bold uppercase tracking-wider">{staff.email}</p>
                                    </div>
                                </div>
                                <span className={`px-2.5 py-1 rounded-lg text-[8px] font-black uppercase border shadow-sm ${getRoleBadgeColor(staff.role)}`}>
                                    {staff.role}
                                </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                {staff.role === 'superadmin' ? (
                                    <span className="text-[9px] text-primary/60 font-black uppercase italic tracking-widest">Full Access Granted</span>
                                ) : (
                                    staff.permissions?.map(p => (
                                        <span key={p} className="px-2 py-0.5 rounded-md bg-white/5 border border-white/5 text-[8px] text-gray-500 font-black uppercase">
                                            {p.replace('-', ' ')}
                                        </span>
                                    ))
                                )}
                            </div>

                            <div className="flex gap-2 pt-2">
                                <button
                                    onClick={() => {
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
                                    }}
                                    className="flex-1 flex items-center justify-center gap-2 py-3 bg-white/5 border border-white/10 rounded-xl text-xs font-black text-gray-400 uppercase tracking-widest"
                                >
                                    <span className="material-symbols-outlined text-sm">edit</span>
                                    Modify
                                </button>
                                <button
                                    onClick={() => setConfirmModal({
                                        isOpen: true,
                                        staffId: staff.id,
                                        title: "Terminate Account",
                                        message: `Immediate revocation of access for ${staff.displayName}. Proceed?`
                                    })}
                                    disabled={staff.role === 'superadmin' && staff.email === user?.email}
                                    className="flex-1 flex items-center justify-center gap-2 py-3 bg-red-500/5 border border-red-500/10 rounded-xl text-xs font-black text-red-500/60 uppercase tracking-widest disabled:opacity-0"
                                >
                                    <span className="material-symbols-outlined text-sm">person_remove</span>
                                    Remove
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/95 backdrop-blur-xl" onClick={() => setIsModalOpen(false)}></div>
                    <div className="relative bg-[#121212] border border-white/10 w-full max-w-2xl rounded-[2.5rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)] animate-in zoom-in-95 duration-300">
                        {/* Modal Top Accent */}
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/50 to-transparent"></div>

                        <div className="p-8 md:p-10 border-b border-white/5 flex justify-between items-center bg-surface-light">
                            <div className="space-y-1">
                                <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tighter">
                                    {editingStaff ? 'Update Credentials' : 'New Identity Registration'}
                                </h2>
                                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-[0.2em] italic">Access Authorization Protocol</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="size-10 flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-gray-500 hover:text-white cursor-pointer transition-all">
                                <span className="material-symbols-outlined text-base">close</span>
                            </button>
                        </div>

                        <form onSubmit={handleSaveStaff} className="p-8 md:p-10 space-y-10 max-h-[75vh] overflow-y-auto no-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Personnel Display Name</label>
                                    <input
                                        required
                                        type="text"
                                        value={formData.displayName}
                                        onChange={e => setFormData({ ...formData, displayName: e.target.value })}
                                        placeholder="Enter full name"
                                        className="w-full bg-black/40 border border-white/10 rounded-2xl p-4.5 text-white focus:ring-2 focus:ring-primary/50 focus:border-primary/50 outline-none transition-all font-black"
                                    />
                                </div>
                                <div className="space-y-3">
                                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Authentication Email</label>
                                    <input
                                        required
                                        disabled={!!editingStaff}
                                        type="email"
                                        value={formData.email}
                                        onChange={e => setFormData({ ...formData, email: e.target.value })}
                                        placeholder="staff@access.com"
                                        className="w-full bg-black/40 border border-white/10 rounded-2xl p-4.5 text-white focus:ring-2 focus:ring-primary/50 focus:border-primary/50 outline-none transition-all font-black disabled:opacity-40 disabled:cursor-not-allowed"
                                    />
                                </div>
                                {!editingStaff && (
                                    <div className="space-y-3 md:col-span-2 bg-primary/5 p-6 rounded-3xl border border-primary/10">
                                        <label className="text-[10px] font-black text-primary uppercase tracking-widest ml-1">Secure Password Entry</label>
                                        <input
                                            required
                                            type="password"
                                            value={formData.password}
                                            onChange={e => setFormData({ ...formData, password: e.target.value })}
                                            placeholder="••••••••••••"
                                            className="w-full bg-black/60 border border-white/10 rounded-2xl p-4.5 text-white focus:ring-2 focus:ring-primary/50 outline-none transition-all font-black tracking-[0.2em]"
                                        />
                                        <p className="text-[9px] text-gray-500 italic ml-1 mt-2">Security Note: Minimum 6 alphanumeric characters required.</p>
                                    </div>
                                )}
                                <div className="space-y-4 md:col-span-2">
                                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Strategic Functional Role</label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                        {(['superadmin', 'manager', 'cashier', 'waiter'] as Staff['role'][]).map(role => (
                                            <button
                                                key={role}
                                                type="button"
                                                onClick={() => setFormData({ ...formData, role })}
                                                className={`py-4 rounded-xl text-[9px] font-black uppercase transition-all flex flex-col items-center justify-center gap-2 border ${formData.role === role ? 'bg-primary text-black border-primary shadow-lg shadow-primary/20 scale-105' : 'bg-white/5 text-gray-500 border-white/5 hover:border-white/20'}`}
                                            >
                                                {role === 'superadmin' && <span className="material-symbols-outlined text-lg">shield_person</span>}
                                                {role === 'manager' && <span className="material-symbols-outlined text-lg">manage_accounts</span>}
                                                {role === 'cashier' && <span className="material-symbols-outlined text-lg">point_of_sale</span>}
                                                {role === 'waiter' && <span className="material-symbols-outlined text-lg">restaurant</span>}
                                                {role}
                                            </button>
                                        ))}
                                    </div>
                                    <p className="text-[9px] text-gray-700 italic mt-2 ml-1 uppercase tracking-widest underline decoration-primary/30">Superadmins bypass individual permission checks.</p>
                                </div>
                            </div>

                            {formData.role !== 'superadmin' && (
                                <div className="space-y-5 animate-in slide-in-from-top-4 duration-500">
                                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Transactional Page Permissions</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                        {ALL_PAGES.map(page => (
                                            <button
                                                key={page.id}
                                                type="button"
                                                onClick={() => togglePermission(page.id)}
                                                className={`flex items-center gap-3 p-4 rounded-[1.2rem] border transition-all text-left group/btn ${formData.permissions.includes(page.id) ? 'bg-primary/5 border-primary/40 text-white shadow-inner shadow-primary/5' : 'bg-white/5 border-white/5 text-gray-600 hover:border-white/10'}`}
                                            >
                                                <span className={`material-symbols-outlined text-lg transition-transform group-hover/btn:scale-110 ${formData.permissions.includes(page.id) ? 'text-primary' : 'text-gray-700'}`}>{page.icon}</span>
                                                <span className="text-[10px] font-black uppercase tracking-tight leading-none">{page.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {formData.role !== 'superadmin' && formData.permissions.includes('kitchen') && (
                                <div className="space-y-5 animate-in slide-in-from-top-4 duration-500 bg-white/5 p-6 rounded-3xl border border-white/5">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="material-symbols-outlined text-sm text-primary">kitchen</span>
                                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Kitchen Item Access</label>
                                    </div>
                                    <p className="text-[9px] text-gray-600 italic uppercase font-black mb-4">Select categories this staff member can prepare</p>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                        {categories.map(cat => (
                                            <button
                                                key={cat.id}
                                                type="button"
                                                onClick={() => toggleCategoryAccess(cat.id)}
                                                className={`flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${formData.categoryAccess.includes(cat.id) ? 'bg-primary/10 border-primary/30 text-white' : 'bg-black/20 border-white/5 text-gray-500'}`}
                                            >
                                                <div className={`size-4 rounded border flex items-center justify-center transition-all ${formData.categoryAccess.includes(cat.id) ? 'bg-primary border-primary' : 'border-white/20'}`}>
                                                    {formData.categoryAccess.includes(cat.id) && <span className="material-symbols-outlined text-[10px] text-black font-black">check</span>}
                                                </div>
                                                <span className="text-[9px] font-black uppercase tracking-tight truncate">{cat.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {formData.role !== 'superadmin' && formData.permissions.includes('dispatch') && (
                                <div className="space-y-5 animate-in slide-in-from-top-4 duration-500 bg-white/5 p-6 rounded-3xl border border-white/5">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="material-symbols-outlined text-sm text-primary">local_shipping</span>
                                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Dispatch Method Access</label>
                                    </div>
                                    <p className="text-[9px] text-gray-600 italic uppercase font-black mb-4">Select delivery methods this staff can fulfill</p>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {[
                                            { id: 'dine_in', label: 'Dine In / Table Server', icon: 'restaurant' },
                                            { id: 'takeaway', label: 'Takeaway / Pickup', icon: 'shopping_bag' },
                                            { id: 'delivery', label: 'Delivery / Rider', icon: 'moped' }
                                        ].map(method => (
                                            <button
                                                key={method.id}
                                                type="button"
                                                onClick={() => toggleDeliveryMethodAccess(method.id)}
                                                className={`flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${formData.deliveryMethodAccess.includes(method.id) ? 'bg-primary/10 border-primary/30 text-white' : 'bg-black/20 border-white/5 text-gray-500'}`}
                                            >
                                                <span className="material-symbols-outlined text-sm">{method.icon}</span>
                                                <span className="text-[9px] font-black uppercase tracking-tight truncate">{method.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-col md:flex-row gap-4 pt-4 pb-4">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="flex-1 py-5 bg-white/5 text-gray-500 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-white/10 transition-all cursor-pointer border border-white/5 order-2 md:order-1"
                                >
                                    Abort Process
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="flex-[1.5] py-5 bg-primary text-black rounded-2xl font-black uppercase tracking-widest text-xs hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-xl shadow-primary/10 flex items-center justify-center gap-3 disabled:opacity-50 disabled:grayscale order-1 md:order-2"
                                >
                                    {isSubmitting ? (
                                        <div className="size-4 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>
                                    ) : (
                                        <span className="material-symbols-outlined text-base font-black">verified_user</span>
                                    )}
                                    {isSubmitting ? 'Syncing...' : (editingStaff ? 'Authorize Updates' : 'Initialize Protocol')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ ...confirmModal, isOpen: false, staffId: '', title: '', message: '' })}
                onConfirm={handleDeleteStaff}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText="Remove Access"
                variant="danger"
            />
        </div>
    );
}
