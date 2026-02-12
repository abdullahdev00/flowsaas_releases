import { useState, useEffect, type FC } from 'react';
import { X, Users, Search, User, UserPlus } from 'lucide-react';

interface Staff {
    id: string;
    displayName: string;
    role: string;
    name?: string;
}

interface AssignStaffModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAssign: (staff: Staff | null) => void;
    orderType: 'dine_in' | 'pickup' | 'delivery' | string;
    currentAssignee?: string | null;
    staffList: Staff[];
    activeOrders: any[];
    autoFocus?: boolean;
}

const AssignStaffModal: FC<AssignStaffModalProps> = ({
    isOpen,
    onClose,
    onAssign,
    orderType,
    currentAssignee,
    staffList,
    activeOrders,
    autoFocus = true
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedStaffId, setSelectedStaffId] = useState<string | null>(currentAssignee || null);

    useEffect(() => {
        if (isOpen) {
            setSearchQuery('');
            setSelectedStaffId(currentAssignee || null);
        }
    }, [isOpen, currentAssignee]);

    const filteredStaff = staffList.filter(s => {
        const matchesSearch = (s.displayName || s.name || '').toLowerCase().includes(searchQuery.toLowerCase());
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
        if (selected) onAssign(selected);
    };

    const handleSkip = () => {
        onAssign(null);
    };

    useEffect(() => {
        if (!isOpen) return;

        const onWindowKeyDown = (e: KeyboardEvent) => {
            if (sortedStaff.length === 0) return;

            const currentIndex = selectedStaffId ? sortedStaff.findIndex(s => s.id === selectedStaffId) : -1;

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % sortedStaff.length;
                setSelectedStaffId(sortedStaff[nextIndex].id);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const prevIndex = currentIndex <= 0 ? sortedStaff.length - 1 : currentIndex - 1;
                setSelectedStaffId(sortedStaff[prevIndex].id);
            } else if (e.key === 'Enter') {
                if (!e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
                    e.preventDefault();
                    if (selectedStaffId) {
                        const selected = sortedStaff.find(s => s.id === selectedStaffId);
                        if (selected) onAssign(selected);
                    } else {
                        onAssign(null);
                    }
                }
            } else if (e.key.toLowerCase() === 's' && e.altKey) {
                e.preventDefault();
                onAssign(null);
            }
        };

        window.addEventListener('keydown', onWindowKeyDown);
        return () => window.removeEventListener('keydown', onWindowKeyDown);
    }, [isOpen, selectedStaffId, sortedStaff, onAssign]);

    if (!isOpen) return null;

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
                            placeholder="Search by name or role..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-dark/40 border border-border-subtle rounded-xl py-3 pl-12 pr-6 text-sm font-bold text-text-main placeholder:text-text-muted/30 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all shadow-inner"
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar bg-surface/50">
                    {sortedStaff.length === 0 ? (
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
                                const staffOrderCount = activeOrders?.filter(o =>
                                    (o.riderId === staff.id || o.assignedStaff?.id === staff.id) &&
                                    !['delivered', 'cancelled', 'returned', 'dine_in_completed'].includes(o.status)
                                ).length || 0;

                                return (
                                    <button
                                        key={staff.id}
                                        onClick={() => setSelectedStaffId(isSelected ? null : staff.id)}
                                        className={`flex items-center gap-3 p-3 rounded-2xl border transition-all cursor-pointer group relative ${isSelected
                                            ? 'bg-primary/20 border-primary shadow-lg shadow-primary/5'
                                            : 'bg-surface border-border-subtle hover:bg-surface-light hover:border-text-muted/20'
                                            }`}
                                    >
                                        <div className={`size-10 rounded-xl flex items-center justify-center transition-all ${isSelected ? 'bg-primary text-black scale-110' : 'bg-surface-lighter text-text-muted group-hover:scale-105'
                                            }`}>
                                            <User size={20} />
                                        </div>

                                        <div className="flex-1 text-left min-w-0">
                                            <h4 className={`text-sm font-black uppercase tracking-tight truncate ${isSelected ? 'text-primary' : 'text-text-main'}`}>
                                                {staff.displayName || staff.name}
                                            </h4>
                                            <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest opacity-60 truncate">
                                                {role}
                                            </p>
                                        </div>

                                        <div className={`px-2 transition-all ${isSelected ? 'text-primary scale-110' : 'text-text-muted'} ${staffOrderCount === 0 ? 'opacity-20' : 'opacity-100'}`}>
                                            <span className="text-2xl font-black tracking-tighter">{staffOrderCount}</span>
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
                        onClick={handleSkip}
                        className="flex-1 py-4 px-6 rounded-2xl bg-surface-light hover:bg-surface-lighter text-text-muted hover:text-text-main font-black uppercase text-[10px] tracking-[0.2em] transition-all cursor-pointer border border-border-subtle shadow-inner"
                    >
                        Skip
                    </button>
                    <button
                        onClick={handleConfirm}
                        className={`flex-[1.5] py-4 px-6 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] transition-all cursor-pointer border shadow-xl ${selectedStaffId
                            ? 'bg-primary border-primary text-black shadow-primary/10 hover:brightness-110 active:scale-[0.98]'
                            : 'bg-surface-light border-border-subtle text-text-muted/50 cursor-not-allowed opacity-50'
                            }`}
                        disabled={!selectedStaffId}
                    >
                        Confirm
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AssignStaffModal;
