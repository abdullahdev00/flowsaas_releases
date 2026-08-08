import { X, User, Shield, Phone, CreditCard, MapPin, Calendar, Landmark, Clock, Store, Tag } from 'lucide-react';
import type { Staff, Shift } from './types';

interface StaffDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    staff: Staff | null;
    shifts: Shift[];
    branches: any[];
}

export default function StaffDetailModal({ isOpen, onClose, staff, shifts, branches }: StaffDetailModalProps) {
    if (!isOpen || !staff) return null;

    const getRoleBadgeColor = (role: string) => {
        switch (role.toLowerCase()) {
            case 'superadmin': return 'bg-red-500/10 text-red-500 border-red-500/20';
            case 'admin': return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
            case 'general_manager': return 'bg-blue-600/10 text-blue-600 border-blue-600/20';
            case 'manager': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
            case 'floor_captain': return 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20';
            case 'accountant': return 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20';
            case 'cashier': return 'bg-green-500/10 text-green-500 border-green-500/20';
            case 'waiter': return 'bg-orange-500/10 text-orange-500 border-orange-500/20';
            case 'chef': return 'bg-purple-500/10 text-purple-500 border-purple-500/20';
            case 'rider': return 'bg-teal-500/10 text-teal-500 border-teal-500/20';
            case 'security': return 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20';
            default: return 'bg-primary/10 text-primary border-primary/20';
        }
    };

    const assignedShift = shifts.find(s => s.id === staff.shiftId);
    const accessibleBranches = branches.filter(b => staff.branchAccess?.includes(b.id));

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="absolute inset-0 bg-dark/95 backdrop-blur-md" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-3xl rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface-light shrink-0">
                    <div className="flex items-center gap-4">
                        <div className="size-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center text-primary font-black text-2xl border border-primary/20 shadow-inner">
                            {staff.displayName?.[0]?.toUpperCase() || '?'}
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-text-main uppercase tracking-tighter flex items-center gap-2">
                                {staff.displayName}
                            </h2>
                            <p className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em] opacity-60">
                                Staff Profile Details
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 flex items-center justify-center hover:bg-surface-lighter rounded-full text-text-muted hover:text-text-main transition-colors cursor-pointer border border-border-subtle/50">
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 no-scrollbar">
                    
                    {/* Top Row: Basic & Role Badges */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-dark/20 border border-border-subtle/60 rounded-2xl p-4 space-y-3">
                            <h3 className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center gap-1.5">
                                <User size={12} /> Account Information
                            </h3>
                            <div className="space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-text-muted font-medium">Email:</span>
                                    <span className="font-bold text-text-main">{staff.email}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-text-muted font-medium">System Role:</span>
                                    <span className={`px-2.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest border ${getRoleBadgeColor(staff.role)}`}>
                                        {staff.role}
                                    </span>
                                </div>
                                {staff.stationId && (
                                    <div className="flex items-center justify-between">
                                        <span className="text-text-muted font-medium">Station ID:</span>
                                        <span className="font-black text-primary uppercase tracking-widest bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">{staff.stationId}</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="bg-dark/20 border border-border-subtle/60 rounded-2xl p-4 space-y-3">
                            <h3 className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center gap-1.5">
                                <Landmark size={12} /> Financial Overview
                            </h3>
                            <div className="space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-text-muted font-medium">Cash in Hand (Wallet):</span>
                                    <span className={`font-black tracking-tight ${staff.walletBalance && staff.walletBalance > 0 ? 'text-green-500' : 'text-text-main'}`}>
                                        {(staff.walletBalance || 0).toLocaleString()}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-text-muted font-medium">Personal Dues / Loan:</span>
                                    <span className={`font-black tracking-tight ${staff.loanBalance && staff.loanBalance > 0 ? 'text-orange-500' : 'text-text-main'}`}>
                                        {(staff.loanBalance || 0).toLocaleString()}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-text-muted font-medium">Salary Structure:</span>
                                    {staff.salary?.amount ? (
                                        <span className="font-bold text-text-main">
                                            {Number(staff.salary.amount).toLocaleString()} <span className="text-[9px] text-primary uppercase font-black">({staff.salary.frequency})</span>
                                        </span>
                                    ) : (
                                        <span className="italic text-text-muted">Not Configured</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Personal Details Section */}
                    <div className="bg-dark/20 border border-border-subtle/60 rounded-2xl p-5 space-y-4">
                        <h3 className="text-[10px] font-black text-primary uppercase tracking-widest flex items-center gap-2 border-b border-border-subtle/40 pb-2">
                            <Shield size={14} className="text-primary" /> Personal Dossier
                        </h3>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="flex items-start gap-3 bg-surface-light/40 p-3 rounded-xl border border-border-subtle/30">
                                <Phone className="size-4 text-primary shrink-0 mt-0.5" />
                                <div>
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest block mb-0.5">Mobile Number</span>
                                    <span className="font-bold text-text-main">{staff.mobileNumber || <span className="italic text-text-muted/60">Not Provided</span>}</span>
                                </div>
                            </div>
                            <div className="flex items-start gap-3 bg-surface-light/40 p-3 rounded-xl border border-border-subtle/30">
                                <CreditCard className="size-4 text-primary shrink-0 mt-0.5" />
                                <div>
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest block mb-0.5">CNIC Card Number</span>
                                    <span className="font-bold text-text-main">{staff.cnic || <span className="italic text-text-muted/60">Not Provided</span>}</span>
                                </div>
                            </div>
                            <div className="flex items-start gap-3 bg-surface-light/40 p-3 rounded-xl border border-border-subtle/30 md:col-span-2">
                                <MapPin className="size-4 text-primary shrink-0 mt-0.5" />
                                <div>
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest block mb-0.5">Residential Address</span>
                                    <span className="font-bold text-text-main whitespace-pre-wrap">{staff.address || <span className="italic text-text-muted/60">Not Provided</span>}</span>
                                </div>
                            </div>
                            <div className="flex items-start gap-3 bg-surface-light/40 p-3 rounded-xl border border-border-subtle/30 md:col-span-2">
                                <Calendar className="size-4 text-primary shrink-0 mt-0.5" />
                                <div>
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest block mb-0.5">Joining Date</span>
                                    <span className="font-bold text-text-main">
                                        {staff.joiningDate ? (
                                            new Date(staff.joiningDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
                                        ) : (
                                            <span className="italic text-text-muted/60">Not Stated</span>
                                        )}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Shift & Branch Access */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-dark/20 border border-border-subtle/60 rounded-2xl p-4 space-y-3">
                            <h3 className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center gap-1.5">
                                <Clock size={12} /> Duty Shift Info
                            </h3>
                            <div className="space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-text-muted font-medium">Assigned Shift:</span>
                                    <span className="font-bold text-text-main">
                                        {assignedShift ? assignedShift.name : <span className="italic text-text-muted">Manual Override</span>}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-text-muted font-medium">Duty Hours:</span>
                                    <span className="font-bold text-text-main">
                                        {staff.shiftStart} - {staff.shiftEnd}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="bg-dark/20 border border-border-subtle/60 rounded-2xl p-4 space-y-3">
                            <h3 className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center gap-1.5">
                                <Store size={12} /> Branch Privileges
                            </h3>
                            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto no-scrollbar">
                                {staff.role === 'superadmin' ? (
                                    <span className="px-2.5 py-1 bg-primary/10 border border-primary/20 text-primary rounded-xl text-[9px] font-black uppercase tracking-wider">All Branches (Global Access)</span>
                                ) : accessibleBranches.length > 0 ? (
                                    accessibleBranches.map(b => (
                                        <span key={b.id} className="px-2.5 py-1 bg-surface-light border border-border-subtle rounded-xl text-[9px] font-bold text-text-main uppercase tracking-tight">
                                            {b.name}
                                        </span>
                                    ))
                                ) : (
                                    <span className="italic text-text-muted text-xs">No Branches Assigned</span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Permissions tags */}
                    <div className="bg-dark/20 border border-border-subtle/60 rounded-2xl p-4 space-y-3">
                        <h3 className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center gap-1.5">
                            <Tag size={12} /> Page & Action Permissions
                        </h3>
                        <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto no-scrollbar">
                            {staff.permissions?.map(p => (
                                <span key={p} className="px-2 py-0.5 bg-surface-light border border-border-subtle rounded text-[8px] font-black text-text-muted uppercase tracking-wider">
                                    {p}
                                </span>
                            )) || <span className="text-text-muted italic text-xs">No Special Permissions</span>}
                        </div>
                    </div>

                </div>

                {/* Footer */}
                <div className="p-6 bg-surface-light border-t border-border-subtle shrink-0 flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-6 py-3 bg-primary text-black rounded-2xl text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-primary/10"
                    >
                        Close Profile
                    </button>
                </div>
            </div>
        </div>
    );
}
