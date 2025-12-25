import { Link } from 'react-router-dom';
import { useMenu } from '../../../hooks/useMenu';
import { useUserProfileStore } from '../../../store/useUserProfileStore';
import { useCartStore } from '../../../store/useCartStore';
import OptimizedImage from '../../ui/OptimizedImage';

export default function FavoriteProducts() {
    const { data: menuItems = [] } = useMenu();
    const { profile, toggleFavorite } = useUserProfileStore();
    const addItem = useCartStore(state => state.addItem);

    const favoriteIds = profile?.favorites || [];
    const products = menuItems.filter(item => favoriteIds.includes(item.id));

    return (
        <div className="mb-10">
            <div className="flex justify-between items-end mb-6 border-b border-dark/10 pb-4">
                <div>
                    <h3 className="text-xl font-bold text-main flex items-center gap-2">
                        <span className="material-symbols-outlined text-primary">favorite</span>
                        Favorite Products
                    </h3>
                    <p className="text-sm text-muted mt-1">Quickly reorder your favorite dishes.</p>
                </div>
                {products.length > 0 && (
                    <Link to="/menu" className="text-primary text-sm font-bold hover:text-primary-light transition-colors flex items-center gap-1 cursor-pointer">
                        View All
                    </Link>
                )}
            </div>

            {/* Empty State */}
            {products.length === 0 ? (
                <div className="bg-dark/5 border border-dashed border-dark/10 rounded-xl p-12 flex flex-col items-center justify-center text-center">
                    <div className="size-20 rounded-full bg-dark/5 flex items-center justify-center mb-4">
                        <span className="material-symbols-outlined text-4xl text-muted/50">favorite_border</span>
                    </div>
                    <h4 className="text-main font-bold text-lg mb-2">No Favorites Yet</h4>
                    <p className="text-muted text-sm max-w-md mb-6">
                        Start adding your favorite dishes to quickly reorder them later. Just click the heart icon on any menu item!
                    </p>
                    <Link to="/menu" className="bg-primary text-white px-6 py-2.5 rounded-lg font-bold text-sm hover:bg-primary-light transition-colors cursor-pointer shadow-sm">
                        Browse Menu
                    </Link>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {products.map((item) => {
                        const isOutOfStock = item.isAvailable === false;
                        return (
                            <div key={item.id} className={`bg-surface border border-dark/10 rounded-xl overflow-hidden group hover:border-primary transition-all flex flex-col shadow-sm ${isOutOfStock ? 'opacity-60 grayscale saturate-50' : ''}`}>
                                <Link to={!isOutOfStock ? `/menu/${item.title.toLowerCase().replace(/\s+/g, '-')}` : '#'} className={`block relative h-40 overflow-hidden ${isOutOfStock ? 'cursor-not-allowed' : ''}`}>
                                    <OptimizedImage
                                        src={item.imageUrl}
                                        alt={item.title}
                                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                    />
                                    <div className="absolute inset-0 bg-black/5 group-hover:bg-black/0 transition-colors"></div>

                                    {isOutOfStock && (
                                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                            <span className="bg-danger text-white text-[8px] font-black uppercase tracking-widest px-2 py-1 rounded-full animate-pulse shadow-lg">Out of Stock</span>
                                        </div>
                                    )}

                                    <button
                                        onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            toggleFavorite(item.id);
                                        }}
                                        className="absolute top-3 right-3 bg-primary p-1.5 rounded-full text-white hover:bg-primary-light transition-colors cursor-pointer z-10 shadow-sm"
                                    >
                                        <span className="material-symbols-outlined text-[18px] fill-current">favorite</span>
                                    </button>
                                </Link>
                                <div className="p-4 flex flex-col flex-1">
                                    <div className="flex justify-between items-start mb-2">
                                        <h4 className={`text-main font-bold text-base line-clamp-1 ${isOutOfStock ? 'text-muted' : ''}`}>{item.title}</h4>
                                        <span className={`text-primary font-bold text-sm ${isOutOfStock ? 'text-muted line-through' : ''}`}>{item.price}</span>
                                    </div>
                                    <p className="text-muted text-xs leading-relaxed mb-4 line-clamp-2">{item.description}</p>
                                    <button
                                        onClick={() => !isOutOfStock && addItem(item)}
                                        disabled={isOutOfStock}
                                        className={`mt-auto w-full py-2 rounded-lg font-bold text-xs uppercase tracking-wide transition-colors flex items-center justify-center gap-2 ${isOutOfStock
                                            ? 'bg-darker text-muted cursor-not-allowed'
                                            : 'bg-dark/5 hover:bg-primary hover:text-white text-main cursor-pointer'
                                            }`}
                                    >
                                        <span className="material-symbols-outlined text-[16px]">
                                            {isOutOfStock ? 'block' : 'shopping_cart'}
                                        </span>
                                        {isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
