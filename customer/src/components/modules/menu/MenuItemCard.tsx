import { Link } from 'react-router-dom';
import Button from '../../ui/Button';
import OptimizedImage from '../../ui/OptimizedImage';
import { useUserProfileStore } from '../../../store/useUserProfileStore';

interface MenuItemCardProps {
    id: string;
    title: string;
    price: string | number;
    description: string;
    image: string;
    badge?: string;
    onAdd?: () => void;
}

export default function MenuItemCard({ id, title, price, description, image, badge, onAdd }: MenuItemCardProps) {
    const { profile, toggleFavorite } = useUserProfileStore();
    const isFavorite = profile?.favorites?.includes(id);

    // Format price if it's a number
    const formattedPrice = typeof price === 'number' ? `$${price}` : price;
    const slug = title.toLowerCase().replace(/\s+/g, '-');

    const handleToggleFavorite = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!profile) {
            alert("Please login to save favorites");
            return;
        }
        toggleFavorite(id);
    };

    return (
        <div className="group bg-surface rounded-3xl overflow-hidden border border-white/5 hover:border-primary/40 transition-all duration-300 hover:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.7)] hover:-translate-y-1 flex flex-col h-full relative">
            <Link to={`/menu/${slug}`} className="block h-full flex flex-col">
                <div className="aspect-[4/3] overflow-hidden relative">
                    <OptimizedImage
                        src={image}
                        alt={title}
                        className="w-full h-full transition-transform duration-700 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-80 group-hover:opacity-60 transition-opacity pointer-events-none"></div>

                    <div className="absolute top-4 right-4 z-10">
                        <button
                            className={`size-10 backdrop-blur-md rounded-full flex items-center justify-center transition-colors border border-white/10 cursor-pointer ${isFavorite ? 'bg-primary text-black hover:bg-white' : 'bg-black/40 text-white hover:bg-primary hover:text-black'}`}
                            onClick={handleToggleFavorite}
                        >
                            <span className={`material-symbols-outlined text-lg ${isFavorite ? 'fill-current' : ''}`}>
                                {isFavorite ? 'favorite' : 'favorite_border'}
                            </span>
                        </button>
                    </div>

                    {badge && (
                        <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end z-10">
                            <span className="bg-primary text-black text-xs font-extrabold uppercase tracking-wider px-3 py-1.5 rounded-full shadow-lg">{badge}</span>
                        </div>
                    )}
                </div>

                <div className="p-6 flex flex-col flex-1">
                    <div className="flex justify-between items-start mb-3">
                        <h3 className="text-xl font-bold text-white group-hover:text-primary transition-colors">{title}</h3>
                        <span className="text-primary font-bold text-xl">{formattedPrice}</span>
                    </div>
                    <p className="text-gray-400 text-sm leading-relaxed mb-6 flex-1 line-clamp-3">{description}</p>
                    <div onClick={(e) => e.preventDefault()}>
                        <Button variant="outline" className="w-full cursor-pointer group-hover:bg-primary group-hover:text-black group-hover:border-primary" onClick={onAdd}>
                            Add to Order <span className="material-symbols-outlined text-lg ml-2">add_shopping_cart</span>
                        </Button>
                    </div>
                </div>
            </Link>
        </div>
    );
}
