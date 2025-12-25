
import { useDeals } from '../../hooks/useDeals';
import DealCard from '../modules/menu/DealCard';

export default function PromotionalDeals() {
    const { data: deals = [], isLoading } = useDeals();

    const showSkeleton = isLoading && deals.length === 0;

    if (showSkeleton) {
        return (
            <div className="w-full max-w-[1200px] px-4 md:px-10 lg:px-0 py-24 mx-auto">
                <div className="flex flex-col items-center text-center gap-3 mb-12">
                    <div className="h-10 w-64 rounded-xl shimmer"></div>
                    <div className="w-24 h-1 rounded-full shimmer"></div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="h-96 rounded-[2rem] shimmer border border-white/5"></div>
                    ))}
                </div>
            </div>
        );
    }

    if (deals.length === 0) return null;

    // Logic for premium feel when items are few
    const gridCols = deals.length === 1
        ? 'grid-cols-1 max-w-2xl mx-auto'
        : deals.length === 2
            ? 'grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto'
            : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

    return (
        <section className="relative w-full py-24 overflow-hidden">
            {/* Background elements */}
            <div className="absolute top-0 left-1/4 size-[500px] bg-primary/5 blur-[120px] rounded-full -z-10"></div>
            <div className="absolute bottom-0 right-1/4 size-[500px] bg-primary/5 blur-[120px] rounded-full -z-10 text-primary"></div>

            <div className="w-full max-w-[1200px] px-4 md:px-10 lg:px-0 mx-auto">
                <div className="flex flex-col items-center text-center gap-4 mb-16 px-4">
                    <span className="text-primary font-black uppercase tracking-[0.4em] text-[10px] bg-primary/10 px-4 py-2 rounded-full border border-primary/20">Limited Time Only</span>
                    <h2 className="text-4xl md:text-6xl font-black tracking-tighter text-main uppercase italic">
                        Master <span className="text-primary not-italic">Bundles</span>
                    </h2>
                    <p className="text-muted max-w-xl text-lg mt-2">
                        Unbeatable combinations crafted for the ultimate Bistro experience.
                    </p>
                </div>

                <div className={`grid ${gridCols} gap-10`}>
                    {deals.map((deal) => (
                        <div key={deal.id} className="animate-in fade-in slide-in-from-bottom-8 duration-1000">
                            <DealCard deal={deal} />
                        </div>
                    ))}
                </div>

                {deals.length > 3 && (
                    <div className="mt-16 text-center">
                        <div className="inline-flex items-center gap-4 text-muted text-xs font-bold uppercase tracking-widest">
                            <div className="w-12 h-px bg-dark/5"></div>
                            Scroll to see more hot offers
                            <div className="w-12 h-px bg-dark/5"></div>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
