import { Timestamp } from 'firebase/firestore';
import { Phone, TrendingDown, TrendingUp, User, Edit2, Trash2 } from 'lucide-react';

interface Supplier {
    id: string;
    name: string;
    contactPerson?: string;
    phone?: string;
    category?: string;
    currentBalance: number; // Positive = Payable (Udhaar), Negative = Advance
    updatedAt: Timestamp;
}

interface SupplierCardProps {
    supplier: Supplier;
    onClick: (supplier: Supplier) => void;
    onEdit: (supplier: Supplier) => void;
    onDelete: (id: string) => void;
}

export default function SupplierCard({ supplier, onClick, onEdit, onDelete }: SupplierCardProps) {
    const isPayable = supplier.currentBalance > 0;
    const isAdvance = supplier.currentBalance < 0;

    return (
        <div
            onClick={() => onClick(supplier)}
            className="group relative bg-surface border border-border-subtle rounded-3xl p-6 cursor-pointer hover:shadow-xl hover:border-primary/30 transition-all duration-300 overflow-hidden"
        >
            {/* Hover Glow Effect */}
            <div className={`absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl opacity-10 rounded-bl-[4rem] transition-all group-hover:scale-110 ${isPayable ? 'from-red-500 to-transparent' : isAdvance ? 'from-green-500 to-transparent' : 'from-primary to-transparent'
                }`}></div>

            {/* Actions (Absolute Top Right) */}
            <div className="absolute top-4 right-4 flex gap-2 z-10 translate-x-12 group-hover:translate-x-0 transition-transform duration-300">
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
                    <div>
                        <h3 className="font-black text-lg text-text-main uppercase tracking-tight leading-none group-hover:text-primary transition-colors pr-8">
                            {supplier.name}
                        </h3>
                        {supplier.category && (
                            <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest">
                                {supplier.category}
                            </span>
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
                            Rs. {Math.abs(supplier.currentBalance).toLocaleString()}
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
            </div>
        </div>
    );
}
