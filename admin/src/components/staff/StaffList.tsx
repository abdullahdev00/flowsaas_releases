import { Edit2, Trash2, SearchX, TrendingUp, History, Info } from 'lucide-react';
import type { Staff } from './types';
import { useAuth } from '../../context/AuthContext';

interface StaffListProps {
    staffList: Staff[];
    loading: boolean;
    onEdit: (staff: Staff) => void;
    onDelete: (staff: Staff) => void;
    onViewAnalytics: (staff: Staff) => void;
    onViewWalletHistory?: (staff: Staff) => void;
    onViewDetails: (staff: Staff) => void;
    shifts?: any[];
}

export default function StaffList({ staffList, loading, onEdit, onDelete, onViewAnalytics, onViewWalletHistory, onViewDetails, shifts = [] }: StaffListProps) {
    const { role } = useAuth();
    const isPrivileged = role === 'superadmin' || role === 'admin' || role === 'accountant';
    const canManageStaff = role === 'superadmin' || role === 'admin';

    const getRoleBadgeColor = (roleStr: string) => {
        switch ((roleStr || '').toLowerCase()) {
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

    if (loading) {
        return (
            <div className="bg-surface border border-border-subtle rounded-[2rem] p-20 text-center text-text-muted font-bold uppercase text-xs tracking-widest animate-pulse shadow-2xl">
                Loading Staff Directory...
            </div>
        );
    }

    if (staffList.length === 0) {
        return (
            <div className="bg-surface border border-border-subtle rounded-[2rem] p-20 text-center shadow-2xl">
                <div className="flex flex-col items-center opacity-30">
                    <SearchX className="size-12 mb-3" />
                    <p className="text-[10px] font-black uppercase tracking-widest">No staff members found</p>
                </div>
            </div>
        );
    }

    return (
        <>
            {/* Desktop Table View */}
            <div className="hidden lg:block bg-surface border border-border-subtle rounded-[2rem] overflow-hidden shadow-2xl">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-dark/20 border-b border-border-subtle text-[10px] font-black uppercase tracking-widest text-text-muted">
                            <th className="p-6">Name / Email</th>
                            <th className="p-6">Role / Status</th>
                            {isPrivileged && <th className="p-6 text-primary">Cash in Hand</th>}
                            {isPrivileged && <th className="p-6 text-orange-500">Personal Dues</th>}
                            <th className="p-6">Salary</th>
                            <th className="p-6">Permissions</th>
                            <th className="p-6 text-right pr-10">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y border-border-subtle">
                        {staffList.map((member) => (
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
                                    <div className="flex items-center gap-2">
                                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${getRoleBadgeColor(member.role)}`}>
                                            {member.role}
                                        </span>
                                        {(member.isOnDuty || member.isOnline) ? (
                                            <span className="px-2.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                                                On Duty
                                            </span>
                                        ) : (
                                            <span className="px-2 py-0.5 rounded-full text-[8px] font-semibold uppercase tracking-wider bg-slate-800/60 text-slate-400 border border-slate-700/50">
                                                Off Duty
                                            </span>
                                        )}
                                    </div>
                                </td>
                                {isPrivileged && (
                                    <>
                                        <td className="p-6">
                                            <div 
                                                onClick={() => onViewWalletHistory?.(member)}
                                                className="flex items-center gap-2 group/wallet cursor-pointer hover:opacity-80 active:scale-95 transition-all w-fit"
                                                title="View Wallet History"
                                            >
                                                <span className={`text-sm font-black tracking-tighter ${member.walletBalance && member.walletBalance > 0 ? 'text-green-500' : 'text-text-muted'} group-hover/wallet:text-primary transition-colors`}>
                                                    {(member.walletBalance || 0).toLocaleString()}
                                                </span>
                                                <History className="size-3.5 text-text-muted opacity-0 group-hover/wallet:opacity-100 transition-opacity" />
                                            </div>
                                        </td>
                                        <td className="p-6">
                                            <div className="flex flex-col">
                                                <span className={`text-sm font-black tracking-tighter ${member.loanBalance && member.loanBalance > 0 ? 'text-orange-500' : 'text-text-muted'}`}>
                                                    {(member.loanBalance || 0).toLocaleString()}
                                                </span>
                                            </div>
                                        </td>
                                    </>
                                )}
                                <td className="p-6">
                                    <div className="flex flex-col">
                                        <div className="flex items-center gap-1.5 text-text-main font-black text-[10px] uppercase tracking-widest">
                                            {member.shiftId ? (
                                                <span className="text-primary">{shifts.find(s => s.id === member.shiftId)?.name || 'Shift Assigned'}</span>
                                            ) : (
                                                <span className="opacity-40 italic">Custom Timing</span>
                                            )}
                                        </div>
                                        <div className="text-[10px] text-text-muted font-bold opacity-60">
                                            {member.shiftStart} - {member.shiftEnd}
                                        </div>
                                    </div>
                                </td>
                                <td className="p-6">
                                    <div className="flex flex-wrap gap-1.5 max-w-sm">
                                        {member.permissions?.slice(0, 3).map(p => (
                                            <span key={p} className="px-2 py-0.5 bg-surface-light border border-border-subtle rounded text-[8px] font-black text-text-muted uppercase">
                                                {p}
                                            </span>
                                        ))}
                                        {member.permissions && member.permissions.length > 3 && (
                                            <span className="px-2 py-0.5 bg-primary/10 border border-primary/20 rounded text-[8px] font-black text-primary uppercase">
                                                +{member.permissions.length - 3}
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="p-6 text-right pr-10">
                                    <div className="flex items-center justify-end gap-2">
                                        <button
                                            onClick={() => onViewDetails(member)}
                                            className="size-9 rounded-full border border-border-subtle hover:border-primary/30 hover:bg-primary/10 text-text-muted hover:text-primary transition-all flex items-center justify-center cursor-pointer"
                                            title="View Profile Details"
                                        >
                                            <Info className="size-4" />
                                        </button>
                                        <button
                                            onClick={() => onViewAnalytics(member)}
                                            className="size-9 rounded-full border border-border-subtle hover:border-blue-500/30 hover:bg-blue-500/10 text-text-muted hover:text-blue-500 transition-all flex items-center justify-center cursor-pointer"
                                            title="View Analytics"
                                        >
                                            <TrendingUp className="size-4" />
                                        </button>
                                        {canManageStaff && (
                                            <>
                                                <button
                                                    onClick={() => onEdit(member)}
                                                    className="size-9 rounded-full border border-border-subtle hover:border-primary/30 hover:bg-primary/10 text-text-muted hover:text-primary transition-all flex items-center justify-center cursor-pointer"
                                                >
                                                    <Edit2 className="size-4" />
                                                </button>
                                                <button
                                                    onClick={() => onDelete(member)}
                                                    className="size-9 rounded-full border border-border-subtle hover:border-red-500/30 hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-all flex items-center justify-center cursor-pointer"
                                                >
                                                    <Trash2 className="size-4" />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Mobile Card View */}
            <div className="lg:hidden space-y-4">
                {staffList.map((member) => (
                    <div key={member.id} className="bg-surface border border-border-subtle rounded-3xl p-4 sm:p-5 space-y-4 shadow-xl">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="size-11 sm:size-12 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center text-primary font-black text-base sm:text-lg border border-primary/20 shadow-inner shrink-0">
                                    {member.displayName?.[0].toUpperCase() || '?'}
                                </div>
                                <div className="flex flex-col min-w-0">
                                    <span className="font-black text-text-main text-sm sm:text-base uppercase tracking-tight leading-none mb-1 truncate" title={member.displayName}>
                                        {member.displayName}
                                    </span>
                                    <span className="text-[9px] sm:text-[10px] text-text-muted font-bold uppercase tracking-wider opacity-60 truncate" title={member.email}>
                                        {member.email}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                                <span className={`px-2.5 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest border ${getRoleBadgeColor(member.role)}`}>
                                    {member.role}
                                </span>
                                {(member.isOnDuty || member.isOnline) ? (
                                    <span className="px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                                        On Duty
                                    </span>
                                ) : (
                                    <span className="px-1.5 py-0.5 rounded-md text-[8px] font-semibold uppercase tracking-wider bg-slate-800/60 text-slate-400 border border-slate-700/50">
                                        Off Duty
                                    </span>
                                )}
                            </div>
                        </div>

                        {isPrivileged && (
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2 mt-2">
                                <div 
                                    onClick={() => onViewWalletHistory?.(member)}
                                    className="bg-dark/30 p-2 sm:p-2.5 rounded-xl border border-border-subtle flex flex-col items-center relative group/wallet cursor-pointer hover:border-primary/40 active:scale-95 transition-all min-w-0"
                                    title="View Wallet History"
                                >
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest mb-1 group-hover/wallet:text-primary transition-colors truncate w-full text-center">Cash in Hand</span>
                                    <div className="flex items-center gap-1 min-w-0 justify-center">
                                        <span className={`text-xs sm:text-sm font-black tracking-tighter truncate ${member.walletBalance && member.walletBalance > 0 ? 'text-green-500' : 'text-text-muted'}`}>
                                            {(member.walletBalance || 0).toLocaleString()}
                                        </span>
                                        <History className="size-3 text-text-muted opacity-60 group-hover/wallet:opacity-100 transition-opacity shrink-0" />
                                    </div>
                                </div>
                                <div className="bg-dark/30 p-2 sm:p-2.5 rounded-xl border border-border-subtle flex flex-col items-center min-w-0">
                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-widest mb-1 truncate w-full text-center">Personal Dues</span>
                                    <span className={`text-xs sm:text-sm font-black tracking-tighter truncate ${member.loanBalance && member.loanBalance > 0 ? 'text-orange-500' : 'text-text-muted'}`}>
                                        {(member.loanBalance || 0).toLocaleString()}
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* Salary & Permissions Grid */}
                        <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2 sm:gap-3">
                            <div className="bg-surface-light/50 border border-border-subtle rounded-xl p-2.5 sm:p-3 flex flex-col gap-1 min-w-0 justify-center">
                                <span className="text-[8px] font-black text-text-muted uppercase tracking-widest truncate w-full">Salary</span>
                                {member.salary?.amount ? (
                                    <div className="flex flex-col min-w-0">
                                        <span className="text-xs sm:text-sm font-black text-text-main truncate">{(Number(member.salary.amount) || 0).toLocaleString()}</span>
                                        <span className="text-[8px] font-bold text-primary uppercase tracking-wider truncate">{member.salary.frequency}</span>
                                    </div>
                                ) : (
                                    <span className="text-[10px] font-bold text-text-muted italic">Not set</span>
                                )}
                            </div>
                            <div className="bg-surface-light/50 border border-border-subtle rounded-xl p-2.5 sm:p-3 flex flex-col gap-1 min-w-0 justify-center">
                                <span className="text-[8px] font-black text-text-muted uppercase tracking-widest truncate w-full">Active Pages</span>
                                <span className="text-xs sm:text-sm font-black text-text-main truncate">
                                    {(member.permissions?.length || 0)} Pages
                                </span>
                            </div>
                        </div>

                        {/* Permissions List */}
                        {member.permissions && member.permissions.length > 0 && (
                            <div className="space-y-1.5">
                                <span className="text-[8px] font-black text-text-muted uppercase tracking-widest ml-1">Active Permissions</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {member.permissions.slice(0, 4).map(p => (
                                        <span key={p} className="px-2 py-1 bg-surface-light border border-border-subtle rounded-md text-[8px] font-black text-text-muted uppercase tracking-tight">
                                            {p}
                                        </span>
                                    ))}
                                    {member.permissions.length > 4 && (
                                        <span className="px-2 py-1 bg-primary/10 border border-primary/20 rounded-md text-[8px] font-black text-primary uppercase tracking-tight">
                                            +{member.permissions.length - 4} More
                                        </span>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Actions */}
                        <div className="pt-4 border-t border-border-subtle">
                            {canManageStaff ? (
                                <div className="grid grid-cols-4 gap-2">
                                    <button
                                        onClick={() => onViewDetails(member)}
                                        className="h-10 flex items-center justify-center bg-primary/10 border border-primary/25 text-primary rounded-xl hover:bg-primary hover:text-black transition-all cursor-pointer active:scale-95"
                                        title="View Profile Details"
                                    >
                                        <Info className="size-4" />
                                    </button>
                                    <button
                                        onClick={() => onViewAnalytics(member)}
                                        className="h-10 flex items-center justify-center bg-blue-500/10 border border-blue-500/20 text-blue-500 rounded-xl hover:bg-blue-500 hover:text-white transition-all cursor-pointer active:scale-95"
                                        title="View Analytics"
                                    >
                                        <TrendingUp className="size-4" />
                                    </button>
                                    <button
                                        onClick={() => onEdit(member)}
                                        className="h-10 flex items-center justify-center bg-primary text-black rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-primary/10"
                                        title="Edit Profile"
                                    >
                                        <Edit2 className="size-4" />
                                    </button>
                                    <button
                                        onClick={() => onDelete(member)}
                                        className="h-10 flex items-center justify-center bg-red-500/10 border border-red-500/20 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all cursor-pointer active:scale-95"
                                        title="Delete Account"
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        onClick={() => onViewDetails(member)}
                                        className="h-10 flex items-center justify-center bg-primary/10 border border-primary/25 text-primary rounded-xl hover:bg-primary hover:text-black transition-all cursor-pointer active:scale-95"
                                        title="View Profile Details"
                                    >
                                        <Info className="size-4 mr-2" />
                                        <span className="text-[10px] font-black uppercase tracking-wider">Details</span>
                                    </button>
                                    <button
                                        onClick={() => onViewAnalytics(member)}
                                        className="h-10 flex items-center justify-center bg-blue-500/10 border border-blue-500/20 text-blue-500 rounded-xl hover:bg-blue-500 hover:text-white transition-all cursor-pointer active:scale-95"
                                        title="View Analytics"
                                    >
                                        <TrendingUp className="size-4 mr-2" />
                                        <span className="text-[10px] font-black uppercase tracking-wider">Analytics</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </>
    );
}
