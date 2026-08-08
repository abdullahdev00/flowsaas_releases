import { Timestamp } from 'firebase/firestore';
import { Phone, TrendingDown, TrendingUp, User, Edit2, Trash2, Globe, Store, PlusCircle, CreditCard, Server } from 'lucide-react';
import { useMenuStore } from '../../store/useMenuStore';
import { useLocalServerStore } from '../../store/useLocalServerStore';

interface Supplier {
    id: string;
    name: string;
    contactPerson?: string;
    phone?: string;
    category?: string;
    currentBalance: number; // Positive = Payable (Udhaar), Negative = Advance
    updatedAt: Timestamp;
    branchId: string;
    branchIds?: string[];
}

interface SupplierCardProps {
    supplier: Supplier;
    onClick: (supplier: Supplier) => void;
    onEdit: (supplier: Supplier) => void;
    onDelete: (id: string) => void;
    onAddTransaction: (supplier: Supplier, type: 'BILL' | 'PAYMENT') => void;
}

export default function SupplierCard({ supplier, onClick, onEdit, onDelete, onAddTransaction }: SupplierCardProps) {
    const isPayable = supplier.currentBalance > 0;
    const isAdvance = supplier.currentBalance < 0;
    const { isMongoLocalEnabled } = useLocalServerStore();
    const isSynced = (supplier as any).isSynced !== false && (supplier as any).sync !== false && (supplier as any).synced !== false;

    return (
        <div
            onClick={() => onClick(supplier)}
            className="group relative bg-surface border border-border-subtle rounded-3xl p-6 cursor-pointer hover:shadow-xl hover:border-primary/30 transition-all duration-300 overflow-hidden"
        >
            {/* Hover Glow Effect */}
            <div className={`absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl opacity-10 rounded-bl-[4rem] transition-all group-hover:scale-110 ${isPayable ? 'from-red-500 to-transparent' : isAdvance ? 'from-green-500 to-transparent' : 'from-primary to-transparent'
                }`}></div>

            {/* Actions (Absolute Top Right) */}
            <div className="absolute top-4 right-4 flex gap-2 z-10">
                <button
                    onClick={(e) => { e.stopPropagation(); onEdit(supplier); }}
                    className="size-8 rounded-full bg-surface shadow-md border border-border-subtle flex items-center justify-center text-text-muted hover:text-primary hover:border-primary transition-all cursor-pointer"
                    title="Edit Supplier"
                >
                    <Edit2 size={14} />
                </button>
                <button
                    onClick={(e) => { e.stopPropagation(); onDelete(supplier.id); }}
                    className="size-8 rounded-full bg-surface shadow-md border border-border-subtle flex items-center justify-center text-text-muted hover:text-red-500 hover:border-red-500 transition-all cursor-pointer"
                    title="Delete Supplier"
                >
                    <Trash2 size={14} />
                </button>
            </div>

            <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-3">
                    <div className="size-12 rounded-2xl bg-surface-light border border-border-subtle flex items-center justify-center text-primary shadow-inner">
                        <User size={24} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="font-black text-sm text-text-main uppercase tracking-tight leading-loose group-hover:text-primary transition-colors pr-16 truncate flex items-center gap-1.5" title={supplier.name}>
                            <span>{supplier.name}</span>
                            {isMongoLocalEnabled && (
                                <span
                                    title={isSynced ? 'Synced to Cloud' : 'Sync Pending'}
                                    className={`shrink-0 ${isSynced ? 'text-green-500' : 'text-red-500 animate-pulse'}`}
                                >
                                    <Server size={12} />
                                </span>
                            )}
                        </h3>
                        {supplier.category && (
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest">
                                    {supplier.category}
                                </span>
                                {/* Branch Label */}
                                <div className="flex flex-wrap items-center gap-1">
                                    {supplier.branchId === 'all' || supplier.branchIds?.includes('all') ? (
                                        <div className="flex items-center gap-1 px-1.5 py-0.5 bg-primary/5 rounded-md border border-primary/20">
                                            <Globe size={8} className="text-primary" />
                                            <span className="text-[8px] font-black text-primary uppercase tracking-tighter">Global</span>
                                        </div>
                                    ) : (
                                        (supplier.branchIds || (supplier.branchId ? [supplier.branchId] : [])).map(bid => {
                                            const branchName = useMenuStore.getState().branches.find(b => b.id === bid)?.name;
                                            if (!branchName) return null;
                                            return (
                                                <div key={bid} className="flex items-center gap-1 px-1.5 py-0.5 bg-surface-light rounded-md border border-border-subtle">
                                                    <Store size={8} className="text-text-muted" />
                                                    <span className="text-[8px] font-black text-text-muted uppercase tracking-tighter truncate max-w-[60px]">
                                                        {branchName}
                                                    </span>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="space-y-4">
                <div className="flex items-center gap-2 text-text-muted">
                    <Phone size={14} />
                    <span className="text-xs font-medium">{supplier.phone || 'No Contact Info'}</span>
                </div>

                <div className="pt-4 border-t border-border-subtle">
                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted mb-1">
                        Current Balance
                    </p>
                    <div className="flex items-center justify-between">
                        <span className={`text-2xl font-black tracking-tighter ${isPayable ? 'text-red-500' : isAdvance ? 'text-green-500' : 'text-text-main'
                            }`}>
                            {Math.abs(supplier.currentBalance).toLocaleString()}
                        </span>
                        <div className={`flex items-center gap-1 text-[10px] font-black uppercase px-2 py-1 rounded-full ${isPayable ? 'bg-red-500/10 text-red-500' : isAdvance ? 'bg-green-500/10 text-green-500' : 'bg-surface-light text-text-muted'
                            }`}>
                            {isPayable ? (
                                <>Payable <TrendingDown size={12} /></>
                            ) : isAdvance ? (
                                <>Advance <TrendingUp size={12} /></>
                            ) : (
                                'Settled'
                            )}
                        </div>
                    </div>
                </div>

                {/* Quick Transaction Actions */}
                <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t border-border-subtle">
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onAddTransaction(supplier, 'BILL');
                        }}
                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-red-500/5 text-red-600 hover:bg-red-500 hover:text-white transition-all duration-300 group/btn cursor-pointer"
                    >
                        <PlusCircle size={14} className="group-hover/btn:scale-110 transition-transform" />
                        <span className="text-[10px] font-black uppercase tracking-widest">New Bill</span>
                    </button>
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onAddTransaction(supplier, 'PAYMENT');
                        }}
                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-green-500/5 text-green-600 hover:bg-green-500 hover:text-white transition-all duration-300 group/btn cursor-pointer"
                    >
                        <CreditCard size={14} className="group-hover/btn:scale-110 transition-transform" />
                        <span className="text-[10px] font-black uppercase tracking-widest">Pay Now</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
