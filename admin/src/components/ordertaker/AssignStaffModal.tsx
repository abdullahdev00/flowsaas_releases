import { useState, useEffect, type FC } from 'react';
import { X, Users, Search, Check, User, Bike, Utensils, ShoppingBag, Clock, UserPlus } from 'lucide-react';
import { db } from '../../firebase';
import { collection, onSnapshot, query, orderBy, where } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';

interface Staff {
    id: string;
    displayName: string;
    role: string;
    email: string;
    name?: string;
}

interface AssignStaffModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAssign: (staff: Staff | null) => void;
    orderType: 'dine_in' | 'pickup' | 'delivery' | string;
    currentAssignee?: string | null;
    visibleRoles?: string[];
    autoFocus?: boolean;
}

const AssignStaffModal: FC<AssignStaffModalProps> = ({
    isOpen,
    onClose,
    onAssign,
    orderType,
    currentAssignee,
    visibleRoles,
    autoFocus = true
}) => {
    const [staffList, setStaffList] = useState<Staff[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedStaffId, setSelectedStaffId] = useState<string | null>(currentAssignee || null);
    const [loading, setLoading] = useState(true);
    const { canAssignStaff } = useAuth();

    useEffect(() => {
        if (!isOpen || !canAssignStaff) return;
        setLoading(true);

        const constraints: any[] = [orderBy('displayName', 'asc')];

        // If roles filter is defined, apply it to reduce reads
        if (visibleRoles && visibleRoles.length > 0) {
            // Include 'superadmin' by default as a safety/fallback
            const fetchRoles = Array.from(new Set([...visibleRoles, 'superadmin']));
            constraints.push(where('role', 'in', fetchRoles));
        }

        const q = query(collection(db, 'admins'), ...constraints);
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Staff[];

            setStaffList(data.filter(s => s.displayName || s.name));
            setLoading(false);
        }, (err) => {
            console.error("Staff fetch error:", err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [isOpen, visibleRoles]);

    if (!isOpen) return null;

    const filteredStaff = staffList.filter(s => {
        const matchesSearch = (s.displayName || s.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
            (s.email || '').toLowerCase().includes(searchQuery.toLowerCase());

        // Dynamic filtering based on order type
        if (orderType === 'dine_in') {
            // Priority to waiters for dine-in
            return matchesSearch;
        } else if (orderType === 'delivery') {
            // Priority to riders for delivery
            return matchesSearch;
        }

        return matchesSearch;
    });

    // Sort to put relevant roles first
    const sortedStaff = [...filteredStaff].sort((a, b) => {
        const roleStr = (a.role || '').toLowerCase();
        const roleBStr = (b.role || '').toLowerCase();

        if (orderType === 'dine_in') {
            if (roleStr.includes('waiter') && !roleBStr.includes('waiter')) return -1;
            if (!roleStr.includes('waiter') && roleBStr.includes('waiter')) return 1;
        } else if (orderType === 'delivery') {
            if ((roleStr.includes('rider') || roleStr.includes('delivery')) && !(roleBStr.includes('rider') || roleBStr.includes('delivery'))) return -1;
            if (!(roleStr.includes('rider') || roleStr.includes('delivery')) && (roleBStr.includes('rider') || roleBStr.includes('delivery'))) return 1;
        }
        return 0;
    });

    const handleConfirm = () => {
        const selected = staffList.find(s => s.id === selectedStaffId);
        onAssign(selected || null);
    };

    const getOrderTypeIcon = () => {
        switch (orderType) {
            case 'dine_in': return <Utensils size={16} className="text-primary" />;
            case 'delivery': return <Bike size={16} className="text-primary" />;
            case 'pickup': return <ShoppingBag size={16} className="text-primary" />;
            default: return <Clock size={16} className="text-primary" />;
        }
    };

    return (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-dark/90 backdrop-blur-md animate-in fade-in duration-300" onClick={onClose}>
            <div
                className="bg-surface border border-border-subtle w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="p-6 border-b border-border-subtle bg-surface shrink-0">
                    <div className="flex justify-between items-center mb-4">
                        <div className="space-y-0.5">
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tighter flex items-center gap-2">
                                <UserPlus className="text-primary w-5 h-5" />
                                Assign Staff
                            </h2>
                            <div className="flex items-center gap-2">
                                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-primary/10 border border-primary/20">
                                    {getOrderTypeIcon()}
                                    <span className="text-[8px] font-black uppercase text-primary tracking-widest">{orderType.replace('_', ' ')} Order</span>
                                </div>
                                <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest opacity-50">Select person to assign</p>
                            </div>
                        </div>
                        <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center text-text-muted transition-all cursor-pointer">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted opacity-50" size={16} />
                        <input
                            autoFocus={autoFocus}
                            type="text"
                            placeholder="Search by name, role or email..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-dark/40 border border-border-subtle rounded-xl py-3 pl-12 pr-6 text-sm font-bold text-text-main placeholder:text-text-muted/30 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all shadow-inner"
                        />
                    </div>
                </div>

                {/* Staff List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar bg-surface/50">
                    {loading ? (
                        <div className="py-20 text-center animate-pulse">
                            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-text-muted">Loading active staff...</p>
                        </div>
                    ) : sortedStaff.length === 0 ? (
                        <div className="py-20 text-center flex flex-col items-center gap-4">
                            <div className="size-16 bg-surface-light rounded-full flex items-center justify-center opacity-20">
                                <Users size={32} />
                            </div>
                            <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">No staff found matching search</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-2">
                            {sortedStaff.map((staff) => {
                                const isSelected = selectedStaffId === staff.id;
                                const role = staff.role || 'Staff';
                                const isRelevant = (orderType === 'dine_in' && role.toLowerCase().includes('waiter')) ||
                                    (orderType === 'delivery' && (role.toLowerCase().includes('rider') || role.toLowerCase().includes('delivery')));

                                return (
                                    <button
                                        key={staff.id}
                                        onClick={() => setSelectedStaffId(isSelected ? null : staff.id)}
                                        className={`flex items-center gap-3 p-3 rounded-2xl border transition-all cursor-pointer group relative ${isSelected
                                            ? 'bg-primary/10 border-primary ring-1 ring-primary/30'
                                            : 'bg-surface border-border-subtle hover:bg-surface-light hover:border-primary/30'
                                            }`}
                                    >
                                        <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${isSelected ? 'bg-primary text-black' : 'bg-surface-lighter text-text-muted group-hover:scale-110'
                                            }`}>
                                            <User size={20} />
                                        </div>

                                        <div className="flex-1 text-left min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h4 className={`text-sm font-black uppercase tracking-tight truncate ${isSelected ? 'text-primary' : 'text-text-main'}`}>
                                                    {staff.displayName || staff.name}
                                                </h4>
                                                {isRelevant && (
                                                    <span className="text-[7px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-md bg-green-500/10 border border-green-500/20 text-green-500">
                                                        Recommended
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest opacity-60 truncate">
                                                {role} • {staff.email}
                                            </p>
                                        </div>

                                        <div className={`size-6 rounded-full border flex items-center justify-center transition-all ${isSelected ? 'bg-primary border-primary text-black' : 'border-border-subtle group-hover:border-primary/50'
                                            }`}>
                                            {isSelected && <Check size={14} strokeWidth={4} />}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <div className="p-6 border-t border-border-subtle bg-surface shrink-0 flex gap-3">
                    <button
                        onClick={() => {
                            setSelectedStaffId(null);
                            onAssign(null);
                        }}
                        className="flex-1 py-3 px-6 rounded-xl bg-surface-light hover:bg-surface-lighter text-text-muted hover:text-text-main font-black uppercase text-[9px] tracking-[0.2em] transition-all cursor-pointer border border-border-subtle"
                    >
                        Skip
                    </button>
                    <button
                        onClick={handleConfirm}
                        className="flex-[1.5] py-3 px-6 rounded-xl bg-primary text-black font-black uppercase text-[9px] tracking-[0.2em] shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
                    >
                        Confirm
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AssignStaffModal;
