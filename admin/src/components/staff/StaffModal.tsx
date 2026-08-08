import { useState, useEffect, useMemo } from 'react';
import {
    X, ChevronDown, ShoppingBag, Truck, Utensils, Smartphone, Tag, PhoneCall,
    LayoutDashboard, Receipt, ChefHat, CreditCard, UserPlus, BarChart3, Settings,
    Eye, EyeOff, Lock, Users, Ticket, Printer, Monitor, Activity, Tv, Boxes, Check, Landmark, Store, ShieldCheck, Radio
} from 'lucide-react';
import type { Staff, Shift } from './types';
import { usePlan } from '../../context/PlanContext';

const ALL_PAGES = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="size-4" />, path: '/' },
    { id: 'orders', label: 'Orders', icon: <Receipt className="size-4" />, path: '/orders' },
    { id: 'kitchen', label: 'Kitchen', icon: <ChefHat className="size-4" />, path: '/kitchen' },
    { id: 'dispatch', label: 'Dispatch', icon: <Truck className="size-4" />, path: '/dispatch' },
    { id: 'order-taker', label: 'Order Taker', icon: <CreditCard className="size-4" />, path: '/order-taker' },
    { id: 'tables', label: 'Tables', icon: <Utensils className="size-4" />, path: '/tables' },
    { id: 'menu-managment', label: 'Menu Mgmt', icon: <Utensils className="size-4" />, path: '/menu-managment' },
    { id: 'deals', label: 'Deals', icon: <Tag className="size-4" />, path: '/deals' },
    { id: 'coupons', label: 'Coupons', icon: <Ticket className="size-4" />, path: '/coupons' },
    { id: 'customers', label: 'Customers', icon: <Users className="size-4" />, path: '/customers' },
    { id: 'inventory', label: 'Inventory', icon: <ShoppingBag className="size-4" />, path: '/inventory' },
    { id: 'expenses', label: 'Expenses', icon: <Receipt className="size-4" />, path: '/expenses' },
    { id: 'suppliers', label: 'Suppliers', icon: <Boxes className="size-4" />, path: '/suppliers' },
    { id: 'staff', label: 'Staff Admin', icon: <UserPlus className="size-4" />, path: '/staff' },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="size-4" />, path: '/analytics' },
    { id: 'finance', label: 'Finance Center', icon: <Landmark className="size-4" />, path: '/finance' },
    { id: 'settings', label: 'Settings', icon: <Settings className="size-4" />, path: '/settings' },
    { id: 'delivery-partners', label: 'Delivery Partners', icon: <Truck className="size-4" />, path: '/delivery-partners' },
    { id: 'tax-management', label: 'Tax Compliance', icon: <ShieldCheck className="size-4" />, path: '/tax-management' },
    { id: 'receipt-settings', label: 'Receipts', icon: <Printer className="size-4" />, path: '/receipt-settings' },
    { id: 'display-settings', label: 'Display', icon: <Monitor className="size-4" />, path: '/display-settings' },
    { id: 'pickup-status', label: 'KDS Display', icon: <Tv className="size-4" />, path: '/pickup-status' },
    { id: 'branches', label: 'Branches', icon: <Store className="size-4" />, path: '/branches' },
    { id: 'caller-id', label: 'Caller ID Access', icon: <PhoneCall className="size-4" />, path: '#' },
    { id: 'live_location', label: 'Live Rider Location', icon: <Radio className="size-4" />, path: '#' }
];

interface StaffModalProps {
    isOpen: boolean;
    onClose: () => void;
    editingStaff: Staff | null;
    categories: any[];
    financeAccounts: any[];
    branches: any[];
    shifts: Shift[];
    onSave: (data: any) => Promise<void>;
    isSubmitting: boolean;
    currentUserRole?: string;
}

export default function StaffModal({ isOpen, onClose, editingStaff, categories, financeAccounts, branches, shifts, onSave, isSubmitting, currentUserRole }: StaffModalProps) {
    const { plan } = usePlan();

    const allowedPages = useMemo(() => {
        if (!plan?.allowedPermissions) return ALL_PAGES;
        return ALL_PAGES.filter(p => p.id === 'caller-id' || p.id === 'live_location' || plan.allowedPermissions?.includes(p.id));
    }, [plan?.allowedPermissions]);

    const [formData, setFormData] = useState({
        email: '',
        password: '',
        displayName: '',
        role: 'cashier' as Staff['role'],
        permissions: [] as string[],
        categoryAccess: [] as string[],
        deliveryMethodAccess: [] as string[],
        salaryAmount: '' as string | number,
        salaryFrequency: 'monthly' as 'daily' | 'monthly',
        shiftId: '' as string,
        shiftStart: '10:00',
        shiftEnd: '22:00',
        walletBalance: 0 as number,
        loanBalance: 0 as number,
        canAssignStaff: false,
        canEditOrder: false,
        canUpdateOrderStatus: false,
        canAddDiscount: false,
        staffRoleAccess: [] as string[],
        financeAccountAccess: [] as string[],
        defaultFinanceAccount: '',
        requireOnlineVerification: editingStaff?.requireOnlineVerification ?? true,
        branchAccess: [] as string[],
        websiteOrdersOnly: false,
        stationId: '',
        allowedStatusUpdates: [] as string[],
        allowedQuantityReductionStatuses: [] as string[],
        address: '',
        cnic: '',
        mobileNumber: '',
        joiningDate: ''
    });
    const [showPassword, setShowPassword] = useState(false);
    const [isCustomRole, setIsCustomRole] = useState(false);
    const [customRoleValue, setCustomRoleValue] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (editingStaff) {
            const predefinedRoles = ['cashier', 'waiter', 'chef', 'rider', 'manager', 'accountant', 'superadmin', 'admin', 'general_manager', 'floor_captain', 'security', 'partner'];
            const isCustom = !predefinedRoles.includes(editingStaff.role);

            setFormData({
                email: editingStaff.email,
                password: '',
                displayName: editingStaff.displayName,
                role: (isCustom ? 'other' : editingStaff.role) as any,
                permissions: editingStaff.permissions || [],
                categoryAccess: editingStaff.categoryAccess || [],
                deliveryMethodAccess: editingStaff.deliveryMethodAccess || [],
                salaryAmount: editingStaff.salary?.amount || '',
                salaryFrequency: editingStaff.salary?.frequency || 'monthly',
                shiftId: editingStaff.shiftId || '',
                shiftStart: editingStaff.shiftStart || '10:00',
                shiftEnd: editingStaff.shiftEnd || '22:00',
                walletBalance: editingStaff.walletBalance || 0,
                loanBalance: editingStaff.loanBalance || 0,
                canAssignStaff: editingStaff.canAssignStaff || false,
                canEditOrder: editingStaff.canEditOrder || false,
                canUpdateOrderStatus: editingStaff.canUpdateOrderStatus || false,
                canAddDiscount: editingStaff.canAddDiscount || false,
                staffRoleAccess: editingStaff.staffRoleAccess || [],
                financeAccountAccess: editingStaff.financeAccountAccess || [],
                defaultFinanceAccount: editingStaff.defaultFinanceAccount || '',
                requireOnlineVerification: editingStaff.requireOnlineVerification ?? true,
                branchAccess: editingStaff.branchAccess || [],
                websiteOrdersOnly: editingStaff.websiteOrdersOnly || false,
                stationId: editingStaff.stationId || '',
                allowedStatusUpdates: editingStaff.allowedStatusUpdates || [],
                allowedQuantityReductionStatuses: editingStaff.allowedQuantityReductionStatuses || [],
                address: editingStaff.address || '',
                cnic: editingStaff.cnic || '',
                mobileNumber: editingStaff.mobileNumber || '',
                joiningDate: editingStaff.joiningDate || ''
            });

            if (isCustom) {
                setIsCustomRole(true);
                setCustomRoleValue(editingStaff.role);
            } else {
                setIsCustomRole(false);
                setCustomRoleValue('');
            }
        } else {
            setFormData({
                email: '',
                password: '',
                displayName: '',
                role: 'cashier',
                permissions: [],
                categoryAccess: [],
                deliveryMethodAccess: [],
                salaryAmount: '',
                salaryFrequency: 'monthly',
                shiftId: '',
                shiftStart: '10:00',
                shiftEnd: '22:00',
                walletBalance: 0,
                loanBalance: 0,
                canAssignStaff: false,
                canEditOrder: false,
                canUpdateOrderStatus: false,
                canAddDiscount: false,
                staffRoleAccess: [],
                financeAccountAccess: [],
                defaultFinanceAccount: '',
                requireOnlineVerification: true,
                branchAccess: [],
                websiteOrdersOnly: false,
                stationId: '',
                allowedStatusUpdates: [],
                allowedQuantityReductionStatuses: [],
                address: '',
                cnic: '',
                mobileNumber: '',
                joiningDate: ''
            });
            setIsCustomRole(false);
            setCustomRoleValue('');
        }
        setErrors({});
    }, [editingStaff, isOpen]);

    // Superadmin Auto-Override & Security Reset
    useEffect(() => {
        if (formData.role === 'superadmin') {
            const allPerms = [...allowedPages.map(p => p.id), 'online_payment', 'order-taker'];

            // Only update if current data doesn't include everything important
            if (!formData.permissions.includes('online_payment') || !formData.canAssignStaff) {
                setFormData(prev => ({
                    ...prev,
                    permissions: allPerms,
                    canAssignStaff: true,
                    canEditOrder: true,
                    canUpdateOrderStatus: true,
                    canAddDiscount: true,
                    staffRoleAccess: ['superadmin', 'admin', 'manager', 'general_manager', 'cashier', 'waiter', 'chef', 'rider'],
                    financeAccountAccess: financeAccounts.map(a => a.id),
                    deliveryMethodAccess: ['pickup', 'delivery', 'dine_in', 'kiosk'],
                    categoryAccess: categories.map(c => c.id),
                    branchAccess: branches.map(b => b.id),
                    allowedStatusUpdates: ['waiting_payment', 'verifying', 'pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'returned', 'cancelled', 'void', 'refunded', 'on_hold'],
                    allowedQuantityReductionStatuses: ['waiting_payment', 'verifying', 'pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'returned', 'cancelled', 'void', 'refunded', 'on_hold']
                }));
            }
        } else if (formData.role === 'accountant' && !editingStaff) {
            // Auto setup for new accountant only if they have no perms yet
            const accountantPerms = ['finance', 'expenses', 'suppliers', 'analytics', 'dashboard'];
            if (formData.permissions.length === 0) {
                setFormData(prev => ({
                    ...prev,
                    permissions: accountantPerms,
                    canAssignStaff: false,
                    canEditOrder: false,
                    canUpdateOrderStatus: false,
                    canAddDiscount: false
                }));
            }
        }
    }, [formData.role, categories, financeAccounts, editingStaff, allowedPages]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrors({});
        try {
            // Determine final role
            let finalRole = formData.role;
            if (isCustomRole) {
                const trimmedValue = customRoleValue.trim();
                if (!trimmedValue) {
                    setErrors({ role: "Please specify a custom role" });
                    return;
                }
                finalRole = trimmedValue;
            }

            const submissionData = {
                ...formData,
                role: finalRole,
                walletBalance: Number(formData.walletBalance) || 0, // Ensure walletBalance is a number
            };
            await onSave(submissionData);
        } catch (err: any) {
            console.error("Staff Save Error:", err);
            if (err.errors) {
                setErrors(err.errors);
            } else {
                setErrors({ form: err.message || 'An unexpected error occurred' });
            }
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-sm" onClick={onClose}></div>
            <form onSubmit={handleSubmit} className="relative bg-surface border border-border-subtle w-full max-w-4xl max-h-[90vh] rounded-[2rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col">
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface z-10">
                    <h2 className="text-xl font-black text-text-main uppercase tracking-tight">
                        {editingStaff ? 'Edit Staff Member' : 'Add New Staff Member'}
                    </h2>
                    <button type="button" onClick={onClose} className="text-text-muted hover:text-text-main cursor-pointer">
                        <X className="size-6" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6 no-scrollbar">
                    {errors.form && (
                        <div className="bg-red-500/10 border border-red-500/20 text-red-500 text-[10px] font-bold p-4 rounded-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                            <Lock className="size-4" />
                            {errors.form}
                        </div>
                    )}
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
                                        onChange={(e) => {
                                            setFormData({ ...formData, displayName: e.target.value });
                                            setErrors({ ...errors, displayName: '' });
                                        }}
                                        className={`w-full bg-surface-light border rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm ${errors.displayName ? 'border-red-500' : 'border-border-subtle'}`}
                                    />
                                    {errors.displayName && <p className="text-[10px] text-red-500 font-bold mt-1 ml-1">{errors.displayName}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Email Address</label>
                                    <input
                                        required
                                        type="email"
                                        disabled={!!editingStaff}
                                        value={formData.email}
                                        onChange={(e) => {
                                            setFormData({ ...formData, email: e.target.value });
                                            setErrors({ ...errors, email: '' });
                                        }}
                                        className={`w-full bg-surface-light border rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm disabled:opacity-40 ${errors.email ? 'border-red-500' : 'border-border-subtle'}`}
                                    />
                                    {errors.email && <p className="text-[10px] text-red-500 font-bold mt-1 ml-1">{errors.email}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    {editingStaff ? (
                                        <div className="flex flex-col gap-2">
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    try {
                                                        const { sendPasswordResetEmail } = await import('firebase/auth');
                                                        const { auth } = await import('../../firebase');
                                                        await sendPasswordResetEmail(auth, formData.email);
                                                        alert("Password reset email sent to " + formData.email);
                                                    } catch (err: any) {
                                                        alert("Error: " + err.message);
                                                    }
                                                }}
                                                className="w-full bg-blue-500/10 border border-blue-500/20 text-blue-500 rounded-xl p-3 text-[10px] font-black uppercase tracking-widest hover:bg-blue-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
                                            >
                                                <Lock className="size-3" />
                                                Send Password Reset Email
                                            </button>
                                            <p className="text-[9px] text-text-muted italic px-1">
                                                Note: For security, staff passwords can only be changed via reset email or by the user themselves.
                                            </p>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="relative">
                                                <input
                                                    required
                                                    type={showPassword ? "text" : "password"}
                                                    value={formData.password}
                                                    onChange={(e) => {
                                                        setFormData({ ...formData, password: e.target.value });
                                                        setErrors({ ...errors, password: '' });
                                                    }}
                                                    placeholder="At least 6 characters"
                                                    className={`w-full bg-surface-light border rounded-xl p-4 pr-12 text-text-main focus:border-primary outline-none transition-all font-bold text-sm ${errors.password ? 'border-red-500' : 'border-border-subtle'}`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main transition-colors cursor-pointer"
                                                >
                                                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                                                </button>
                                            </div>
                                            {errors.password && <p className="text-[10px] text-red-500 font-bold mt-1 ml-1">{errors.password}</p>}
                                        </>
                                    )}
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Account Role</label>
                                    <div className="relative">
                                        <select
                                            value={formData.role}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setFormData({ ...formData, role: val as any });
                                                setIsCustomRole(val === 'other');
                                            }}
                                            className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm appearance-none cursor-pointer [&>option]:bg-surface [&>option]:text-text-main"
                                        >
                                            <optgroup label="Standard Roles">
                                                <option value="cashier">Cashier</option>
                                                <option value="waiter">Waiter</option>
                                                <option value="chef">Kitchen Staff</option>
                                                <option value="rider">Rider</option>
                                                <option value="accountant">Accountant</option>
                                            </optgroup>
                                            <optgroup label="Management">
                                                <option value="admin">Admin</option>
                                                <option value="manager">Manager</option>
                                                <option value="general_manager">General Manager</option>
                                                <option value="partner">Business Partner</option>
                                                <option value="superadmin">Superadmin</option>
                                            </optgroup>
                                            <optgroup label="Other">
                                                <option value="other">Custom Role</option>
                                            </optgroup>
                                        </select>
                                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none" />
                                    </div>
                                </div>

                                {(formData.permissions.includes('order-taker') || currentUserRole === 'superadmin') && (
                                    <div className="space-y-1.5 animate-in slide-in-from-top-2">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Terminal / Station ID</label>
                                        <div className="relative">
                                            <input
                                                type="text"
                                                maxLength={3}
                                                placeholder="e.g. S1"
                                                value={formData.stationId}
                                                onChange={(e) => setFormData({ ...formData, stationId: e.target.value.toUpperCase() })}
                                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm uppercase"
                                            />
                                            <Monitor className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none" />
                                        </div>
                                        <p className="text-[9px] text-text-muted italic px-1 opacity-70">
                                            Used for Offline Order prefixes (e.g. S1-0001)
                                        </p>
                                    </div>
                                )}

                                {isCustomRole && (
                                    <div className="space-y-1.5 animate-in slide-in-from-top-2 duration-300">
                                        <label className="text-[10px] font-black text-primary uppercase tracking-widest ml-1">Define Custom Role</label>
                                        <input
                                            required
                                            type="text"
                                            placeholder="e.g. Head Roaster, Barista, etc."
                                            value={customRoleValue}
                                            onChange={(e) => setCustomRoleValue(e.target.value)}
                                            className="w-full bg-surface-light border border-primary/30 rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                        />
                                    </div>
                                )}

                                <div className="space-y-4 pt-2">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Branch Access</h3>
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setFormData({ ...formData, branchAccess: branches.map(b => b.id) })}
                                                className="text-[8px] font-black text-primary hover:text-primary-dark uppercase tracking-tighter cursor-pointer"
                                            >
                                                All
                                            </button>
                                            <span className="text-text-muted opacity-20 text-[8px]">/</span>
                                            <button
                                                type="button"
                                                onClick={() => setFormData({ ...formData, branchAccess: [] })}
                                                className="text-[8px] font-black text-red-500 hover:text-red-600 uppercase tracking-tighter cursor-pointer"
                                            >
                                                None
                                            </button>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        {branches.map((branch: any) => (
                                            <button
                                                key={branch.id}
                                                type="button"
                                                onClick={() => {
                                                    const current = formData.branchAccess || [];
                                                    const updated = current.includes(branch.id)
                                                        ? current.filter(id => id !== branch.id)
                                                        : [...current, branch.id];
                                                    setFormData({ ...formData, branchAccess: updated });
                                                }}
                                                className={`flex items-center gap-2.5 p-3 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.branchAccess?.includes(branch.id)
                                                    ? 'bg-primary border-primary text-black shadow-lg shadow-primary/10'
                                                    : 'bg-surface-light border-border-subtle text-text-muted hover:border-primary/40'
                                                    }`}
                                            >
                                                <Store className="size-3" />
                                                <span className="truncate">{branch.name}</span>
                                            </button>
                                        ))}
                                    </div>
                                    {branches.length === 0 && (
                                        <p className="text-[9px] text-red-500 italic px-1 font-bold">
                                            No branches created. Create a branch first!
                                        </p>
                                    )}
                                    <p className="text-[9px] text-text-muted italic px-1 opacity-70">
                                        Staff will only see data (orders, items, etc.) for selected branches.
                                    </p>
                                </div>
                            </div>

                            {/* Personal Information */}
                            <div className="space-y-4 border-t border-border-subtle pt-4">
                                <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Personal Information</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5 col-span-2">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Address</label>
                                        <textarea
                                            value={formData.address}
                                            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                                            className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm resize-none h-20"
                                            placeholder="Complete physical address"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">CNIC Number</label>
                                        <input
                                            type="text"
                                            value={formData.cnic}
                                            onChange={(e) => setFormData({ ...formData, cnic: e.target.value })}
                                            className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                            placeholder="e.g. 35202-XXXXXXX-X"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Mobile Number</label>
                                        <input
                                            type="text"
                                            value={formData.mobileNumber}
                                            onChange={(e) => setFormData({ ...formData, mobileNumber: e.target.value })}
                                            className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                            placeholder="e.g. 03XXXXXXXXX"
                                        />
                                    </div>
                                    <div className="space-y-1.5 col-span-2">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Joining Date</label>
                                        <input
                                            type="date"
                                            value={formData.joiningDate}
                                            onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                                            className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm [color-scheme:dark]"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Salary Details */}
                            <div className="space-y-4">
                                <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Salary Information</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Amount </label>
                                        <input
                                            type="number"
                                            min="0"
                                            placeholder="0"
                                            value={formData.salaryAmount}
                                            onChange={(e) => setFormData({ ...formData, salaryAmount: e.target.value })}
                                            className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Frequency</label>
                                        <div className="relative">
                                            <select
                                                value={formData.salaryFrequency}
                                                onChange={(e) => setFormData({ ...formData, salaryFrequency: e.target.value as 'daily' | 'monthly' })}
                                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm appearance-none cursor-pointer [&>option]:bg-surface [&>option]:text-text-main"
                                            >
                                                <option value="monthly">Monthly</option>
                                                <option value="daily">Daily</option>
                                            </select>
                                            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="space-y-4">
                                <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Shift Management</h3>
                                <div className="space-y-4">
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Assigned Shift</label>
                                        <div className="relative">
                                            <select
                                                value={formData.shiftId}
                                                onChange={(e) => {
                                                    const sId = e.target.value;
                                                    const selected = shifts.find(s => s.id === sId);
                                                    setFormData({
                                                        ...formData,
                                                        shiftId: sId,
                                                        shiftStart: selected?.startTime || formData.shiftStart,
                                                        shiftEnd: selected?.endTime || formData.shiftEnd
                                                    });
                                                }}
                                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm appearance-none cursor-pointer [&>option]:bg-surface [&>option]:text-text-main"
                                            >
                                                <option value="">Manual Override / No Shift</option>
                                                {shifts.map(shift => (
                                                    <option key={shift.id} value={shift.id}>
                                                        {shift.name} ({shift.startTime} - {shift.endTime})
                                                    </option>
                                                ))}
                                            </select>
                                            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none" />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Opening (In)</label>
                                            <input
                                                type="time"
                                                value={formData.shiftStart}
                                                onChange={(e) => setFormData({ ...formData, shiftStart: e.target.value })}
                                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm [color-scheme:dark]"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Closing (Out)</label>
                                            <input
                                                type="time"
                                                value={formData.shiftEnd}
                                                onChange={(e) => setFormData({ ...formData, shiftEnd: e.target.value })}
                                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm [color-scheme:dark]"
                                            />
                                        </div>
                                    </div>
                                    <p className="text-[9px] text-text-muted italic px-1 opacity-60">
                                        Shift times are used to calculate if staff arrived late.
                                    </p>
                                </div>
                            </div>
                            {/* Wallet & Loan Balances */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-4">
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Wallet Balance</h3>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Cash in Hand </label>
                                        <div className="relative">
                                            <input
                                                type="number"
                                                disabled={currentUserRole !== 'superadmin'}
                                                value={formData.walletBalance}
                                                onChange={(e) => setFormData({ ...formData, walletBalance: Number(e.target.value) })}
                                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm disabled:opacity-50"
                                                placeholder="0.00"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Dues / Loan</h3>
                                    <div className="space-y-1.5">
                                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Personal Dues </label>
                                        <div className="relative">
                                            <input
                                                type="number"
                                                disabled={currentUserRole !== 'superadmin'}
                                                value={formData.loanBalance}
                                                onChange={(e) => setFormData({ ...formData, loanBalance: Number(e.target.value) })}
                                                className="w-full bg-surface-light border border-border-subtle rounded-xl p-4 text-text-main focus:border-primary outline-none transition-all font-bold text-sm disabled:opacity-50"
                                                placeholder="0.00"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {currentUserRole !== 'superadmin' && (
                                    <p className="col-span-full text-[9px] text-danger italic px-1 opacity-70 mt-1">
                                        Note: Only Superadmins can manually modify staff financial balances.
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Permissions */}
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Page Permissions</h3>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setFormData({ ...formData, permissions: allowedPages.map(p => p.id) })}
                                        className="text-[8px] font-black text-primary hover:text-primary-dark uppercase tracking-tighter cursor-pointer"
                                    >
                                        Select All
                                    </button>
                                    <span className="text-text-muted opacity-20 text-[8px]">/</span>
                                    <button
                                        type="button"
                                        onClick={() => setFormData({ ...formData, permissions: [] })}
                                        className="text-[8px] font-black text-red-500 hover:text-red-600 uppercase tracking-tighter cursor-pointer"
                                    >
                                        Unselect All
                                    </button>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {allowedPages.map(perm => (
                                    <button
                                        key={perm.id}
                                        type="button"
                                        onClick={() => {
                                            if (perm.id === 'caller-id' && !plan?.features?.callerIdDetection) {
                                                alert("Caller ID feature is locked. Please upgrade your subscription plan to enable this permission!");
                                                return;
                                            }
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
                        {/* Delivery Method Access - Only show if POS, Dispatch, or Kitchen is selected */}
                        {(formData.permissions.includes('order-taker') || formData.permissions.includes('dispatch') || formData.permissions.includes('kitchen')) && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Delivery Method Access</h3>
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, deliveryMethodAccess: ['pickup', 'delivery', 'dine_in', 'kiosk'] })}
                                            className="text-[8px] font-black text-primary hover:text-primary-dark uppercase tracking-tighter cursor-pointer"
                                        >
                                            Select All
                                        </button>
                                        <span className="text-text-muted opacity-20 text-[8px]">/</span>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, deliveryMethodAccess: [] })}
                                            className="text-[8px] font-black text-red-500 hover:text-red-600 uppercase tracking-tighter cursor-pointer"
                                        >
                                            Unselect All
                                        </button>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { id: 'pickup', label: 'Pickup', icon: <ShoppingBag className="size-4" /> },
                                        { id: 'delivery', label: 'Delivery', icon: <Truck className="size-4" /> },
                                        { id: 'dine_in', label: 'Dine In', icon: <Utensils className="size-4" /> },
                                        { id: 'kiosk', label: 'Self Kiosk', icon: <Smartphone className="size-4" /> },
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
                                <div className="flex items-center justify-between">
                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Sector Access (Categories)</h3>
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, categoryAccess: categories.map(c => c.id) })}
                                            className="text-[8px] font-black text-primary hover:text-primary-dark uppercase tracking-tighter cursor-pointer"
                                        >
                                            Select All
                                        </button>
                                        <span className="text-text-muted opacity-20 text-[8px]">/</span>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, categoryAccess: [] })}
                                            className="text-[8px] font-black text-red-500 hover:text-red-600 uppercase tracking-tighter cursor-pointer"
                                        >
                                            Unselect All
                                        </button>
                                    </div>
                                </div>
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

                    {/* Advanced Permissions */}
                    {(formData.permissions.includes('order-taker') || formData.permissions.includes('dispatch')) && (
                        <div className="space-y-4 pt-6 border-t border-border-subtle animate-in slide-in-from-top-4">
                            <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Advanced Platform Permissions</h3>
                            <div className="flex flex-col gap-3">
                                {/* Manage Staff Assignments Row */}
                                <div className={`flex flex-col p-4 rounded-2xl border transition-all ${formData.canAssignStaff ? 'bg-primary/5 border-primary/40 shadow-lg shadow-primary/5' : 'bg-surface-light border-border-subtle hover:border-primary/40'}`}>
                                    <div className="flex items-center gap-4">
                                        <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${formData.canAssignStaff ? 'bg-primary text-black' : 'bg-dark/40 text-primary'}`}>
                                            <UserPlus className="size-5" />
                                        </div>
                                        <div className="flex-1 text-left">
                                            <p className={`text-[10px] font-black uppercase tracking-widest ${formData.canAssignStaff ? 'text-primary' : 'text-text-main'}`}>Manage Staff Assignments</p>
                                            <p className="text-[9px] text-text-muted opacity-60">Allows assigning waiters/riders to orders on POS</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, canAssignStaff: !formData.canAssignStaff })}
                                            className={`w-9 h-5 rounded-full p-1 transition-all duration-300 cursor-pointer ${formData.canAssignStaff ? 'bg-primary' : 'bg-dark/60'}`}
                                        >
                                            <div className={`size-3 rounded-full bg-black transition-all duration-300 transform ${formData.canAssignStaff ? 'translate-x-4' : 'translate-x-0'}`} />
                                        </button>
                                    </div>

                                    {formData.canAssignStaff && (
                                        <div className="mt-4 pt-4 border-t border-primary/20 space-y-4 animate-in fade-in slide-in-from-top-2">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Permitted Staff Roles</h3>
                                                    <p className="text-[9px] text-text-muted italic px-1 -mt-0.5">Which staff roles can this member see/assign?</p>
                                                </div>
                                                <div className="flex gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={formData.role === 'superadmin'}
                                                        onClick={() => setFormData({ ...formData, staffRoleAccess: ['superadmin', 'admin', 'manager', 'general_manager', 'cashier', 'waiter', 'chef', 'rider'] })}
                                                        className="text-[8px] font-black text-primary hover:text-primary-dark uppercase tracking-tighter cursor-pointer disabled:opacity-30"
                                                    >
                                                        Select All
                                                    </button>
                                                    <span className="text-text-muted opacity-20 text-[8px]">/</span>
                                                    <button
                                                        type="button"
                                                        disabled={formData.role === 'superadmin'}
                                                        onClick={() => setFormData({ ...formData, staffRoleAccess: [] })}
                                                        className="text-[8px] font-black text-red-500 hover:text-red-600 uppercase tracking-tighter cursor-pointer disabled:opacity-30"
                                                    >
                                                        Unselect All
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {['superadmin', 'admin', 'manager', 'general_manager', 'cashier', 'waiter', 'chef', 'rider'].map(roleId => (
                                                    <button
                                                        key={roleId}
                                                        type="button"
                                                        disabled={formData.role === 'superadmin'}
                                                        onClick={() => {
                                                            const current = formData.staffRoleAccess || [];
                                                            const updated = current.includes(roleId)
                                                                ? current.filter(r => r !== roleId)
                                                                : [...current, roleId];
                                                            setFormData({ ...formData, staffRoleAccess: updated });
                                                        }}
                                                        className={`px-3 py-2 rounded-lg border text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer disabled:cursor-not-allowed ${formData.staffRoleAccess?.includes(roleId)
                                                            ? 'bg-primary border-primary text-black'
                                                            : 'bg-surface-dark border-border-subtle text-text-muted hover:border-primary/40'
                                                            }`}
                                                    >
                                                        {roleId === 'chef' ? 'Kitchen Staff' : roleId.replace('_', ' ')}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Edit Existing Orders Row */}
                                <div className={`flex flex-col p-4 rounded-2xl border transition-all ${formData.canEditOrder ? 'bg-primary/5 border-primary/40 shadow-lg shadow-primary/5' : 'bg-surface-light border-border-subtle hover:border-primary/40'}`}>
                                    <div className="flex items-center gap-4">
                                        <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${formData.canEditOrder ? 'bg-primary text-black' : 'bg-dark/40 text-primary'}`}>
                                            <Ticket className="size-5" />
                                        </div>
                                        <div className="flex-1 text-left">
                                            <p className={`text-[10px] font-black uppercase tracking-widest ${formData.canEditOrder ? 'text-primary' : 'text-text-main'}`}>Edit Existing Orders</p>
                                            <p className="text-[9px] text-text-muted opacity-60">Allows staff to modify items in active/previous orders</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, canEditOrder: !formData.canEditOrder })}
                                            className={`w-9 h-5 rounded-full p-1 transition-all duration-300 cursor-pointer ${formData.canEditOrder ? 'bg-primary' : 'bg-dark/60'}`}
                                        >
                                            <div className={`size-3 rounded-full bg-black transition-all duration-300 transform ${formData.canEditOrder ? 'translate-x-4' : 'translate-x-0'}`} />
                                        </button>
                                    </div>

                                    {formData.canEditOrder && (
                                        <div className="mt-4 pt-4 border-t border-primary/20 space-y-3 animate-in fade-in slide-in-from-top-2">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <h4 className="text-[10px] font-black text-primary uppercase tracking-widest pl-1">Allow Quantity Reduction On</h4>
                                                    <p className="text-[9px] text-text-muted italic px-1 -mt-0.5">Which statuses allow staff to decrease item quantity?</p>
                                                </div>
                                                <div className="flex gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setFormData({ ...formData, allowedQuantityReductionStatuses: ['waiting_payment', 'verifying', 'pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'returned', 'cancelled', 'void', 'refunded', 'on_hold'] })}
                                                        className="text-[8px] font-black text-primary hover:text-primary-dark uppercase tracking-tighter cursor-pointer"
                                                    >
                                                        All
                                                    </button>
                                                    <span className="text-text-muted opacity-20 text-[8px]">/</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setFormData({ ...formData, allowedQuantityReductionStatuses: [] })}
                                                        className="text-[8px] font-black text-red-500 hover:text-red-600 uppercase tracking-tighter cursor-pointer"
                                                    >
                                                        None
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                                {[
                                                    { id: 'waiting_payment', label: 'Wait Pay' },
                                                    { id: 'on_hold', label: 'On Hold' },
                                                    { id: 'verifying', label: 'Verifying' },
                                                    { id: 'pending', label: 'Pending' },
                                                    { id: 'cooking', label: 'Cooking' },
                                                    { id: 'ready', label: 'Ready' },
                                                    { id: 'out_for_delivery', label: 'Dispatch' },
                                                    { id: 'completed', label: 'Completed' },
                                                    { id: 'returned', label: 'Returned' },
                                                    { id: 'cancelled', label: 'Cancelled' },
                                                    { id: 'void', label: 'Void' },
                                                    { id: 'refunded', label: 'Refunded' }
                                                ].map(status => (
                                                    <button
                                                        key={status.id}
                                                        type="button"
                                                        onClick={() => {
                                                            const current = formData.allowedQuantityReductionStatuses || [];
                                                            const updated = current.includes(status.id)
                                                                ? current.filter(id => id !== status.id)
                                                                : [...current, status.id];
                                                            setFormData({ ...formData, allowedQuantityReductionStatuses: updated });
                                                        }}
                                                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.allowedQuantityReductionStatuses?.includes(status.id)
                                                            ? 'bg-primary border-primary text-black shadow-lg shadow-primary/10'
                                                            : 'bg-surface-dark border-border-subtle text-text-muted hover:border-primary/40'
                                                            }`}
                                                    >
                                                        <div className={`p-1 rounded-md ${formData.allowedQuantityReductionStatuses?.includes(status.id) ? 'bg-black text-primary' : 'bg-surface-light text-text-muted'}`}>
                                                            {formData.allowedQuantityReductionStatuses?.includes(status.id) ? <Check className="size-3" strokeWidth={3} /> : <div className="size-3" />}
                                                        </div>
                                                        {status.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Update Order Status Row */}
                                <div className={`flex flex-col p-4 rounded-2xl border transition-all ${formData.canUpdateOrderStatus ? 'bg-primary/5 border-primary/40 shadow-lg shadow-primary/5' : 'bg-surface-light border-border-subtle hover:border-primary/40'}`}>
                                    <div className="flex items-center gap-4">
                                        <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${formData.canUpdateOrderStatus ? 'bg-primary text-black' : 'bg-dark/40 text-primary'}`}>
                                            <Activity className="size-5" />
                                        </div>
                                        <div className="flex-1 text-left">
                                            <p className={`text-[10px] font-black uppercase tracking-widest ${formData.canUpdateOrderStatus ? 'text-primary' : 'text-text-main'}`}>Update Order Status</p>
                                            <p className="text-[9px] text-text-muted opacity-60">Allows staff to change order status (Cooking, Ready, etc)</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, canUpdateOrderStatus: !formData.canUpdateOrderStatus })}
                                            className={`w-9 h-5 rounded-full p-1 transition-all duration-300 cursor-pointer ${formData.canUpdateOrderStatus ? 'bg-primary' : 'bg-dark/60'}`}
                                        >
                                            <div className={`size-3 rounded-full bg-black transition-all duration-300 transform ${formData.canUpdateOrderStatus ? 'translate-x-4' : 'translate-x-0'}`} />
                                        </button>
                                    </div>

                                    {formData.canUpdateOrderStatus && (
                                        <div className="mt-4 pt-4 border-t border-primary/20 space-y-3 animate-in fade-in slide-in-from-top-2">
                                            <div className="flex items-center justify-between">
                                                <h4 className="text-[10px] font-black text-primary uppercase tracking-widest pl-1">Allowed Status Transitions</h4>
                                                <div className="flex gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setFormData({ ...formData, allowedStatusUpdates: ['waiting_payment', 'verifying', 'pending', 'cooking', 'ready', 'out_for_delivery', 'completed', 'returned', 'cancelled', 'void', 'refunded', 'on_hold'] })}
                                                        className="text-[8px] font-black text-primary hover:text-primary-dark uppercase tracking-tighter cursor-pointer"
                                                    >
                                                        All
                                                    </button>
                                                    <span className="text-text-muted opacity-20 text-[8px]">/</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setFormData({ ...formData, allowedStatusUpdates: [] })}
                                                        className="text-[8px] font-black text-red-500 hover:text-red-600 uppercase tracking-tighter cursor-pointer"
                                                    >
                                                        None
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                                {[
                                                    { id: 'waiting_payment', label: 'Wait Pay' },
                                                    { id: 'on_hold', label: 'On Hold' },
                                                    { id: 'verifying', label: 'Verifying' },
                                                    { id: 'pending', label: 'Pending' },
                                                    { id: 'cooking', label: 'Cooking' },
                                                    { id: 'ready', label: 'Ready' },
                                                    { id: 'out_for_delivery', label: 'Dispatch' },
                                                    { id: 'completed', label: 'Completed' },
                                                    { id: 'returned', label: 'Returned' },
                                                    { id: 'cancelled', label: 'Cancelled' },
                                                    { id: 'void', label: 'Void' },
                                                    { id: 'refunded', label: 'Refunded' }
                                                ].map(status => (
                                                    <button
                                                        key={status.id}
                                                        type="button"
                                                        onClick={() => {
                                                            const current = formData.allowedStatusUpdates || [];
                                                            const updated = current.includes(status.id)
                                                                ? current.filter(id => id !== status.id)
                                                                : [...current, status.id];
                                                            setFormData({ ...formData, allowedStatusUpdates: updated });
                                                        }}
                                                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${formData.allowedStatusUpdates?.includes(status.id)
                                                            ? 'bg-primary border-primary text-black shadow-lg shadow-primary/10'
                                                            : 'bg-surface-dark border-border-subtle text-text-muted hover:border-primary/40'
                                                            }`}
                                                    >
                                                        <div className={`p-1 rounded-md ${formData.allowedStatusUpdates?.includes(status.id) ? 'bg-black text-primary' : 'bg-surface-light text-text-muted'}`}>
                                                            {formData.allowedStatusUpdates?.includes(status.id) ? <Check className="size-3" strokeWidth={3} /> : <div className="size-3" />}
                                                        </div>
                                                        {status.label}
                                                    </button>
                                                ))}
                                            </div>
                                            <p className="text-[9px] text-text-muted italic px-1 opacity-60">
                                                Selected statuses will be visible to this staff member when updating orders in the POS.
                                            </p>
                                        </div>
                                    )}
                                </div>

                                {/* Apply Discount Row */}
                                <div className={`flex flex-col p-4 rounded-2xl border transition-all ${formData.canAddDiscount ? 'bg-primary/5 border-primary/40 shadow-lg shadow-primary/5' : 'bg-surface-light border-border-subtle hover:border-primary/40'}`}>
                                    <div className="flex items-center gap-4">
                                        <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${formData.canAddDiscount ? 'bg-primary text-black' : 'bg-dark/40 text-primary'}`}>
                                            <Tag className="size-5" />
                                        </div>
                                        <div className="flex-1 text-left">
                                            <p className={`text-[10px] font-black uppercase tracking-widest ${formData.canAddDiscount ? 'text-primary' : 'text-text-main'}`}>Apply Manual Discounts</p>
                                            <p className="text-[9px] text-text-muted opacity-60">Allows staff to apply manual discounts to orders</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, canAddDiscount: !formData.canAddDiscount })}
                                            className={`w-9 h-5 rounded-full p-1 transition-all duration-300 cursor-pointer ${formData.canAddDiscount ? 'bg-primary' : 'bg-dark/60'}`}
                                        >
                                            <div className={`size-3 rounded-full bg-black transition-all duration-300 transform ${formData.canAddDiscount ? 'translate-x-4' : 'translate-x-0'}`} />
                                        </button>
                                    </div>
                                </div>

                                {/* Website Orders Only Row */}
                                <div className={`flex flex-col p-4 rounded-2xl border transition-all ${formData.websiteOrdersOnly ? 'bg-primary/5 border-primary/40 shadow-lg shadow-primary/5' : 'bg-surface-light border-border-subtle hover:border-primary/40'}`}>
                                    <div className="flex items-center gap-4">
                                        <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${formData.websiteOrdersOnly ? 'bg-primary text-black' : 'bg-dark/40 text-primary'}`}>
                                            <Monitor className="size-5" />
                                        </div>
                                        <div className="flex-1 text-left">
                                            <p className={`text-[10px] font-black uppercase tracking-widest ${formData.websiteOrdersOnly ? 'text-primary' : 'text-text-main'}`}>Website Orders Only</p>
                                            <p className="text-[9px] text-text-muted opacity-60">Restrict this staff to view only website/online orders</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, websiteOrdersOnly: !formData.websiteOrdersOnly })}
                                            className={`w-9 h-5 rounded-full p-1 transition-all duration-300 cursor-pointer ${formData.websiteOrdersOnly ? 'bg-primary' : 'bg-dark/60'}`}
                                        >
                                            <div className={`size-3 rounded-full bg-black transition-all duration-300 transform ${formData.websiteOrdersOnly ? 'translate-x-4' : 'translate-x-0'}`} />
                                        </button>
                                    </div>
                                </div>

                                {/* Process Online Payments Row */}
                                <div className={`flex flex-col p-4 rounded-2xl border transition-all ${formData.permissions.includes('online_payment') ? 'bg-primary/5 border-primary/40 shadow-lg shadow-primary/5' : 'bg-surface-light border-border-subtle hover:border-primary/40'}`}>
                                    <div className="flex items-center gap-4">
                                        <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${formData.permissions.includes('online_payment') ? 'bg-primary text-black' : 'bg-dark/40 text-primary'}`}>
                                            <CreditCard className="size-5" />
                                        </div>
                                        <div className="flex-1 text-left">
                                            <p className={`text-[10px] font-black uppercase tracking-widest ${formData.permissions.includes('online_payment') ? 'text-primary' : 'text-text-main'}`}>Process Online Payments</p>
                                            <p className="text-[9px] text-text-muted opacity-60">Allows staff to process card & online payments</p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const current = formData.permissions;
                                                const updated = current.includes('online_payment')
                                                    ? current.filter(p => p !== 'online_payment')
                                                    : [...current, 'online_payment'];
                                                setFormData({ ...formData, permissions: updated });
                                            }}
                                            className={`w-9 h-5 rounded-full p-1 transition-all duration-300 cursor-pointer ${formData.permissions.includes('online_payment') ? 'bg-primary' : 'bg-dark/60'}`}
                                        >
                                            <div className={`size-3 rounded-full bg-black transition-all duration-300 transform ${formData.permissions.includes('online_payment') ? 'translate-x-4' : 'translate-x-0'}`} />
                                        </button>
                                    </div>

                                    {formData.permissions.includes('online_payment') && (
                                        <div className="mt-4 pt-4 border-t border-primary/20 space-y-4 animate-in fade-in slide-in-from-top-2">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <h3 className="text-[10px] font-black text-primary uppercase tracking-widest">Receiving Accounts Allowed</h3>
                                                    <p className="text-[9px] text-text-muted italic px-1 -mt-0.5">Which finance accounts can they accept online payments into?</p>
                                                </div>
                                                <div className="flex gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={formData.role === 'superadmin'}
                                                        onClick={() => setFormData({ ...formData, financeAccountAccess: financeAccounts.map(a => a.id) })}
                                                        className="text-[8px] font-black text-primary hover:text-primary-dark uppercase tracking-tighter cursor-pointer disabled:opacity-30"
                                                    >
                                                        Select All
                                                    </button>
                                                    <span className="text-text-muted opacity-20 text-[8px]">/</span>
                                                    <button
                                                        type="button"
                                                        disabled={formData.role === 'superadmin'}
                                                        onClick={() => setFormData({ ...formData, financeAccountAccess: [] })}
                                                        className="text-[8px] font-black text-red-500 hover:text-red-600 uppercase tracking-tighter cursor-pointer disabled:opacity-30"
                                                    >
                                                        Unselect All
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {financeAccounts.map((account: any) => (
                                                    <button
                                                        key={account.id}
                                                        type="button"
                                                        disabled={formData.role === 'superadmin'}
                                                        onClick={() => {
                                                            const current = formData.financeAccountAccess || [];
                                                            const updated = current.includes(account.id)
                                                                ? current.filter(a => a !== account.id)
                                                                : [...current, account.id];

                                                            let newDefault = formData.defaultFinanceAccount;
                                                            if (current.includes(account.id) && account.id === newDefault) {
                                                                newDefault = updated[0] || '';
                                                            } else if (!current.includes(account.id) && !newDefault) {
                                                                newDefault = account.id;
                                                            }

                                                            setFormData({
                                                                ...formData,
                                                                financeAccountAccess: updated,
                                                                defaultFinanceAccount: newDefault
                                                            });
                                                        }}
                                                        className={`px-3 py-2 rounded-lg border text-[9px] font-black tracking-widest transition-all cursor-pointer disabled:cursor-not-allowed ${formData.financeAccountAccess?.includes(account.id)
                                                            ? 'bg-primary border-primary text-black'
                                                            : 'bg-surface-dark border-border-subtle text-text-muted hover:border-primary/40'
                                                            }`}
                                                    >
                                                        {account.name}
                                                        {formData.defaultFinanceAccount === account.id && (
                                                            <span className="ml-1 opacity-50 text-[7px] uppercase tracking-tighter">(Default)</span>
                                                        )}
                                                    </button>
                                                ))}
                                                {financeAccounts.length === 0 && (
                                                    <span className="text-[9px] text-text-muted italic">No active finance accounts found.</span>
                                                )}
                                            </div>

                                            {(formData.financeAccountAccess || []).length > 1 && (
                                                <div className="space-y-1.5 animate-in fade-in slide-in-from-top-1">
                                                    <label className="text-[9px] font-black text-text-muted uppercase tracking-widest ml-1">Default Receiving Account</label>
                                                    <div className="relative">
                                                        <select
                                                            value={formData.defaultFinanceAccount}
                                                            onChange={(e) => setFormData({ ...formData, defaultFinanceAccount: e.target.value })}
                                                            className="w-full bg-surface-light border border-border-subtle rounded-xl p-3 text-text-main focus:border-primary outline-none transition-all font-bold text-[10px] appearance-none cursor-pointer [&>option]:bg-surface [&>option]:text-text-main"
                                                        >
                                                            <option value="">Select Default Account</option>
                                                            {financeAccounts
                                                                .filter(acc => formData.financeAccountAccess?.includes(acc.id))
                                                                .map(acc => (
                                                                    <option key={acc.id} value={acc.id}>{acc.name}</option>
                                                                ))
                                                            }
                                                        </select>
                                                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 size-3 text-text-muted pointer-events-none" />
                                                    </div>
                                                </div>
                                            )}

                                            <div className="pt-2 border-t border-border-subtle/30">
                                                <button
                                                    type="button"
                                                    onClick={() => setFormData({ ...formData, requireOnlineVerification: !formData.requireOnlineVerification })}
                                                    className="flex items-center gap-3 group cursor-pointer"
                                                >
                                                    <div className={`size-5 rounded-md border flex items-center justify-center transition-all ${formData.requireOnlineVerification ? 'bg-primary border-primary text-black' : 'bg-surface-dark border-border-subtle group-hover:border-primary/50'}`}>
                                                        {formData.requireOnlineVerification && <Check className="size-3 stroke-[4]" />}
                                                    </div>
                                                    <div className="text-left">
                                                        <span className="text-[10px] font-black text-text-main uppercase tracking-widest">Require Payment Verification</span>
                                                        <p className="text-[8px] text-text-muted italic -mt-0.5">If enabled, transactions stay "Pending Verification" until manually approved.</p>
                                                    </div>
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-6 border-t border-border-subtle flex justify-end gap-3 bg-dark/20 z-10 text-white">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-6 py-3 text-text-muted font-black uppercase text-[10px] tracking-widest hover:text-text-main cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-8 py-3 bg-primary text-black font-black uppercase text-[10px] tracking-widest rounded-xl hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 cursor-pointer"
                    >
                        {isSubmitting ? 'Saving...' : editingStaff ? 'Update Staff Member' : 'Create Staff Member'}
                    </button>
                </div>
            </form>
        </div>
    );
}
