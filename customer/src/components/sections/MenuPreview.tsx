import { Link } from 'react-router-dom';
import MenuItemCard from '../modules/menu/MenuItemCard';
import { useMenu } from '../../hooks/useMenu';
import { useCartStore } from '../../store/useCartStore';

export default function MenuPreview() {
    const { data: products = [], isLoading } = useMenu();
    const addItem = useCartStore(state => state.addItem);

    // Filter for Signature items and take the top 3
    const signatureItems = products
        .filter(p => p.category === 'signature')
        .slice(0, 3);

    if (isLoading) {
        return (
            <div className="w-full max-w-[1100px] px-4 md:px-10 lg:px-0 py-12 mx-auto">
                <div className="flex flex-col items-center text-center gap-3 mb-12">
                    <div className="h-8 w-64 rounded-xl shimmer"></div>
                    <div className="w-16 h-1 rounded-full shimmer"></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="aspect-[4/3] rounded-3xl shimmer"></div>
                    ))}
                </div>
            </div>
        );
    }

    if (signatureItems.length === 0) return null;

    return (
        <div className="w-full max-w-[1100px] px-4 md:px-10 lg:px-0 py-12 mx-auto">
            <div className="flex flex-col items-center text-center gap-3 mb-12">
                <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-main">Signature Masterpieces</h2>
                <div className="w-16 h-1 bg-primary rounded-full"></div>
                <p className="text-muted mt-2">Curated by our head chef for your exquisite taste.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                {signatureItems.map((item) => (
                    <MenuItemCard
                        key={item.id}
                        id={item.id}
                        title={item.title}
                        price={item.price}
                        description={item.description}
                        image={item.imageUrl}
                        badge={item.tags?.includes('Bestseller') ? "Bestseller" : undefined}
                        isAvailable={item.isAvailable}
                        variants={item.variants}
                        onAdd={(variant) => addItem(item, 1, variant)}
                    />
                ))}
            </div>

            <div className="flex justify-center mt-12">
                <Link to="/menu" className="text-sm font-bold uppercase tracking-widest text-main border-b border-primary pb-1 hover:text-primary transition-colors flex items-center gap-2">
                    View Full Menu <span className="material-symbols-outlined text-lg">arrow_forward</span>
                </Link>
            </div>
        </div>
    );
}
