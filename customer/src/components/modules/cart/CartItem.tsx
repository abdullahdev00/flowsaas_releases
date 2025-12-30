import { useCartStore } from '../../../store/useCartStore';
import type { CartItem as CartItemType } from '../../../store/useCartStore';
import OptimizedImage from '../../ui/OptimizedImage';

interface CartItemProps {
    item: CartItemType;
}

export default function CartItem({ item }: CartItemProps) {
    const { updateQuantity, removeItem } = useCartStore();

    const cartItemId = item.selectedVariant ? `${item.id}-${item.selectedVariant.id}` : item.id;

    const increment = () => updateQuantity(cartItemId, item.quantity + 1);
    const decrement = () => updateQuantity(cartItemId, item.quantity - 1);
    const remove = () => removeItem(cartItemId);

    return (
        <div className="group relative flex flex-col sm:flex-row items-center gap-6 bg-surface p-5 rounded-3xl border border-dark/5 hover:border-primary/20 transition-all duration-300 hover:bg-surface-light">
            <OptimizedImage src={item.imageUrl} alt={item.title} className="w-full sm:w-32 h-48 sm:h-32 rounded-2xl shrink-0 shadow-lg" />

            <div className="flex-1 w-full flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="flex flex-col gap-1">
                    <div className="flex flex-col">
                        <h3 className="text-xl font-bold text-main group-hover:text-primary transition-colors">{item.title}</h3>
                        {item.selectedVariant && (
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mt-0.5">{item.selectedVariant.label}</span>
                        )}
                    </div>
                    <p className="text-sm text-muted line-clamp-1">{item.description}</p>

                    {item.dealItems && item.dealItems.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                            {item.dealItems.map((dItem, idx) => (
                                <div key={idx} className="flex items-center gap-1.5 bg-dark/5 px-2 py-1 rounded-lg border border-dark/10">
                                    <span className="text-[10px] font-bold text-main">
                                        {dItem.quantity}x {dItem.productTitle}
                                    </span>
                                    {dItem.variantLabel && (
                                        <span className="text-[9px] font-black text-primary/60 uppercase tracking-tighter">
                                            ({dItem.variantLabel})
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {item.tags?.includes('Bestseller') && (
                        <div className="flex items-center gap-2 text-xs text-primary bg-primary/10 w-fit px-2 py-1 rounded-full border border-primary/20 mt-1">
                            <span className="material-symbols-outlined text-sm">star</span> Chef's Choice
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-between sm:gap-12 w-full sm:w-auto">
                    <div className="flex items-center gap-4 bg-dark rounded-full px-4 py-2 border border-dark/10 shadow-inner">
                        <button onClick={decrement} className="text-muted hover:text-primary hover:bg-dark/10 rounded-full w-6 h-6 flex items-center justify-center transition-colors cursor-pointer">
                            <span className="material-symbols-outlined text-sm">remove</span>
                        </button>
                        <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => {
                                const val = parseInt(e.target.value);
                                if (!isNaN(val)) {
                                    updateQuantity(cartItemId, Math.max(0, val));
                                }
                            }}
                            className="bg-transparent text-main font-bold w-12 text-center focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button onClick={increment} className="text-muted hover:text-primary hover:bg-dark/10 rounded-full w-6 h-6 flex items-center justify-center transition-colors cursor-pointer">
                            <span className="material-symbols-outlined text-sm">add</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-6">
                        <div className="flex flex-col items-end min-w-[80px]">
                            <span className="text-primary font-black font-mono text-lg leading-none">{item.price.toFixed(2)}</span>
                        </div>
                        <button onClick={remove} className="text-muted hover:text-danger transition-colors p-2 rounded-full hover:bg-danger/10 cursor-pointer">
                            <span className="material-symbols-outlined">delete</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

