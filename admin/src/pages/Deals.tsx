import { useState, useEffect, useMemo } from 'react';
import { db } from '../firebase';
import {
    collection,
    onSnapshot,
    deleteDoc,
    doc,
    updateDoc,
    query,
    orderBy
} from 'firebase/firestore';
import { useSearch } from '../context/SearchContext';

import { Plus, Tag } from 'lucide-react';

import DealCard from '../components/deals/DealCard';
import DealModal from '../components/deals/DealModal';
import ConfirmationModal from '../components/ui/ConfirmationModal';

interface DealItem {
    id: string;
    title: string;
    description: string;
    price: number;
    originalPrice: number;
    imageUrl: string;
    isActive: boolean;
    items: {
        productId: string;
        productTitle: string;
        quantity: number;
        price: number;
        isFree?: boolean;
    }[];
    createdAt?: any;
    updatedAt?: any;
}

export default function Deals() {
    const { searchQuery } = useSearch();
    const [deals, setDeals] = useState<DealItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingDeal, setEditingDeal] = useState<DealItem | null>(null);

    // Confirmation Modal States
    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        type: 'delete' | 'toggle';
        dealId: string;
        currentStatus?: boolean;
        title: string;
        message: string;
        btnText: string;
        variant: 'danger' | 'primary';
    }>({
        isOpen: false,
        type: 'delete',
        dealId: '',
        title: '',
        message: '',
        btnText: '',
        variant: 'danger'
    });
    const [isActionLoading, setIsActionLoading] = useState(false);

    useEffect(() => {
        const q = query(collection(db, 'deals'), orderBy('createdAt', 'desc'));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const dealsData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as DealItem[];
            setDeals(dealsData);
            setLoading(false);
        }, (err) => {
            console.error("Firestore error:", err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    const filteredDeals = useMemo(() => {
        return deals.filter(deal => {
            const title = deal.title || '';
            const description = deal.description || '';
            const matchesSearch = title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                description.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesSearch;
        });
    }, [deals, searchQuery]);

    const handleDelete = (id: string) => {
        setConfirmModal({
            isOpen: true,
            type: 'delete',
            dealId: id,
            title: "Delete Deal",
            message: "Are you sure you want to remove this deal? This action cannot be undone.",
            btnText: "Delete Now",
            variant: 'danger'
        });
    };

    const handleToggleActive = (id: string, currentStatus: boolean) => {
        setConfirmModal({
            isOpen: true,
            type: 'toggle',
            dealId: id,
            currentStatus: currentStatus,
            title: currentStatus ? "Deactivate Deal" : "Activate Deal",
            message: currentStatus
                ? "This deal will be hidden from customers. Proceed?"
                : "This deal will be visible to customers. Proceed?",
            btnText: currentStatus ? "Deactivate" : "Activate",
            variant: 'primary'
        });
    };

    const processConfirm = async () => {
        setIsActionLoading(true);
        try {
            if (confirmModal.type === 'delete') {
                await deleteDoc(doc(db, 'deals', confirmModal.dealId));
            } else {
                await updateDoc(doc(db, 'deals', confirmModal.dealId), {
                    isActive: !confirmModal.currentStatus
                });
            }
            setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
            console.error("Action error:", err);
            alert("Failed to perform action.");
        } finally {
            setIsActionLoading(false);
        }
    };

    const handleEdit = (deal: DealItem) => {
        setEditingDeal(deal);
        setIsModalOpen(true);
    };

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-2">
                <div>
                    <h1 className="text-3xl md:text-4xl font-bold text-text-main mb-2 tracking-tight">Deals & Offers</h1>
                    <p className="text-text-muted">Create bundle offers and discounted deals for your customers.</p>
                </div>
                <button
                    onClick={() => {
                        setEditingDeal(null);
                        setIsModalOpen(true);
                    }}
                    className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg shadow-primary/20 hover:scale-105 transition-all cursor-pointer"
                >
                    <Plus className="mr-2" size={18} strokeWidth={3} />
                    Create New Deal
                </button>
            </div>

            {/* Deals Grid */}
            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                    {[...Array(4)].map((_, i) => (
                        <div key={i} className="bg-surface h-80 rounded-2xl border border-border-subtle animate-pulse"></div>
                    ))}
                </div>
            ) : filteredDeals.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-24 bg-surface rounded-3xl border border-border-subtle space-y-4 shadow-xl">
                    <div className="size-20 rounded-full bg-surface-light flex items-center justify-center">
                        <Tag className="w-10 h-10 text-text-muted" />
                    </div>
                    <div className="text-center">
                        <h3 className="text-xl font-bold text-text-main">No deals found</h3>
                        <p className="text-text-muted max-w-xs mx-auto">Start by creating your first promotional bundle.</p>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 pb-10">
                    {filteredDeals.map((deal) => (
                        <DealCard
                            key={deal.id}
                            deal={deal}
                            onDelete={handleDelete}
                            onEdit={handleEdit}
                            onToggle={handleToggleActive}
                        />
                    ))}
                </div>
            )}

            {/* Add/Edit Modal */}
            {isModalOpen && (
                <DealModal
                    editingDeal={editingDeal}
                    onClose={() => setIsModalOpen(false)}
                />
            )}

            {/* Confirmation Modal */}
            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                onConfirm={processConfirm}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText={confirmModal.btnText}
                isLoading={isActionLoading}
                variant={confirmModal.variant}
            />
        </div>
    );
}
