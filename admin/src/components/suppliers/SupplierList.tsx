import SupplierCard from './SupplierCard';


interface Supplier {
    id: string;
    name: string;
    contactPerson?: string;
    phone?: string;
    category?: string;
    currentBalance: number;
    updatedAt: any;
    branchId: string;
    branchIds?: string[];
    businessId?: string;
}

interface SupplierListProps {
    suppliers: Supplier[];
    loading: boolean;
    searchQuery: string;
    onCardClick: (supplier: Supplier) => void;
    onEdit: (supplier: Supplier) => void;
    onDelete: (id: string) => void;
    onAddTransaction: (supplier: Supplier, type: 'BILL' | 'PAYMENT') => void;
}

export default function SupplierList({ 
    suppliers, 
    loading, 
    searchQuery, 
    onCardClick, 
    onEdit, 
    onDelete,
    onAddTransaction 
}: SupplierListProps) {
    if (loading) {
        return (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {[1, 2, 3, 4].map(i => (
                    <div key={i} className="h-64 rounded-3xl bg-surface border border-border-subtle animate-pulse"></div>
                ))}
            </div>
        );
    }

    const filtered = (Array.isArray(suppliers) ? suppliers : []).filter(s =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.phone?.includes(searchQuery) ||
        s.category?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="space-y-6">
            {/* Grid */}
            {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 opacity-40">
                    <p className="font-black uppercase tracking-widest text-lg">No Suppliers Found</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {filtered.map(supplier => (
                        <SupplierCard
                            key={supplier.id}
                            supplier={supplier}
                            onClick={onCardClick}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            onAddTransaction={onAddTransaction}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
