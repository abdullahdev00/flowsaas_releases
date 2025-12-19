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
            <div className="flex justify-between items-end mb-6 border-b border-white/10 pb-4">
                <div>
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                        <span className="material-symbols-outlined text-primary">favorite</span>
                        Favorite Products
                    </h3>
                    <p className="text-sm text-gray-400 mt-1">Quickly reorder your favorite dishes.</p>
                </div>
                {products.length > 0 && (
                    <Link to="/menu" className="text-primary text-sm font-bold hover:text-white transition-colors flex items-center gap-1 cursor-pointer">
                        View All
                    </Link>
                )}
            </div>

            {/* Empty State */}
            {products.length === 0 ? (
                <div className="bg-surface/50 border border-white/5 rounded-xl p-12 flex flex-col items-center justify-center text-center">
                    <div className="size-20 rounded-full bg-white/5 flex items-center justify-center mb-4">
                        <span className="material-symbols-outlined text-4xl text-gray-500">favorite_border</span>
                    </div>
                    <h4 className="text-white font-bold text-lg mb-2">No Favorites Yet</h4>
                    <p className="text-gray-400 text-sm max-w-md mb-6">
                        Start adding your favorite dishes to quickly reorder them later. Just click the heart icon on any menu item!
                    </p>
                    <Link to="/menu" className="bg-primary text-black px-6 py-2.5 rounded-lg font-bold text-sm hover:bg-primary-light transition-colors cursor-pointer">
                        Browse Menu
                    </Link>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {products.map((item) => (
                        <div key={item.id} className="bg-surface border border-white/10 rounded-xl overflow-hidden group hover:border-primary transition-all flex flex-col">
                            <Link to={`/menu/${item.title.toLowerCase().replace(/\s+/g, '-')}`} className="block relative h-40 overflow-hidden">
                                <OptimizedImage
                                    src={item.imageUrl}
                                    alt={item.title}
                                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                />
                                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/0 transition-colors"></div>
                                <button
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        toggleFavorite(item.id);
                                    }}
                                    className="absolute top-3 right-3 bg-primary p-1.5 rounded-full text-black hover:bg-white transition-colors cursor-pointer z-10"
                                >
                                    <span className="material-symbols-outlined text-[18px] fill-current">favorite</span>
                                </button>
                            </Link>
                            <div className="p-4 flex flex-col flex-1">
                                <div className="flex justify-between items-start mb-2">
                                    <h4 className="text-white font-bold text-base line-clamp-1">{item.title}</h4>
                                    <span className="text-primary font-bold text-sm">${item.price}</span>
                                </div>
                                <p className="text-gray-400 text-xs leading-relaxed mb-4 line-clamp-2">{item.description}</p>
                                <button
                                    onClick={() => addItem(item)}
                                    className="mt-auto w-full py-2 bg-white/5 hover:bg-primary hover:text-black text-white rounded-lg font-bold text-xs uppercase tracking-wide transition-colors flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[16px]">shopping_cart</span> Add to Cart
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
