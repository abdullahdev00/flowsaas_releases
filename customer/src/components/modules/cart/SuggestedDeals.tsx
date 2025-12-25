import { Link } from 'react-router-dom';
import { useDeals } from '../../../hooks/useDeals';
import { useCartStore } from '../../../store/useCartStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import type { DealItem } from '../../../types/deals';
import OptimizedImage from '../../ui/OptimizedImage';

export default function SuggestedDeals() {
    const { data: deals = [] } = useDeals();
    const { items, addItem } = useCartStore();
    const { settings } = useSettingsStore();
    const isStoreClosed = settings?.isOpen === false;

    // Only show if we have deals and they aren't already in cart
    const filteredDeals = deals.filter((deal: DealItem) => !items.some(i => i.id === deal.id)).slice(0, 2);

    if (filteredDeals.length === 0) return null;

    return (
        <div className="mt-12 p-8 bg-primary/10 rounded-[2rem] border border-primary/20 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl"></div>

            <div className="flex items-center gap-3 mb-6">
                <span className="material-symbols-outlined text-primary text-2xl animate-bounce">magic_button</span>
                <h3 className="text-xl font-bold text-main tracking-tight">Upgrade to a Master Bundle?</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredDeals.map((deal: DealItem) => {
                    const dealSlug = deal.title.toLowerCase().replace(/\s+/g, '-');
                    return (
                        <Link
                            key={deal.id}
                            to={`/menu/${dealSlug}`}
                            className="flex items-center gap-4 bg-surface p-4 rounded-2xl border border-dark/5 hover:border-primary/50 transition-all group cursor-pointer"
                        >
                            <div className="size-16 rounded-xl overflow-hidden shrink-0 border border-dark/10">
                                <OptimizedImage src={deal.imageUrl} alt={deal.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h4 className="text-sm font-bold text-main truncate">{deal.title}</h4>
                                <p className="text-[10px] text-muted line-clamp-1 mb-1">{deal.description}</p>
                                <span className="text-xs font-black text-primary">{deal.price.toFixed(2)}</span>
                            </div>
                            <button
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (isStoreClosed) {
                                        alert("Sorry, we are currently closed.");
                                        return;
                                    }
                                    addItem({
                                        id: deal.id,
                                        title: deal.title,
                                        price: deal.price,
                                        imageUrl: deal.imageUrl,
                                        description: deal.description,
                                        category: 'deals',
                                        isAvailable: true
                                    } as any);
                                }}
                                className={`p-2 rounded-lg transition-all shadow-lg ${isStoreClosed ? 'bg-dark/10 text-muted cursor-not-allowed shadow-none' : 'bg-primary/20 text-primary hover:bg-primary hover:text-white cursor-pointer shadow-primary/10'}`}
                            >
                                <span className="material-symbols-outlined text-xl">add</span>
                            </button>
                        </Link>
                    )
                })}
            </div>
        </div>
    );
}
