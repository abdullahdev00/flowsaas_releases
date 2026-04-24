import { useCartStore } from '../../../store/useCartStore';
import type { CartItem as CartItemType } from '../../../store/useCartStore';
import OptimizedImage from '../../ui/OptimizedImage';
import { Sparkles, Minus, Plus, Trash2 } from 'lucide-react';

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
        <div className="group relative flex flex-row items-center gap-4 bg-surface p-4 rounded-2xl border border-dark/5 hover:border-primary/20 transition-all duration-300 hover:bg-surface-light">
            <OptimizedImage src={item.imageUrl} alt={item.title} className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl shrink-0 shadow-md object-cover" />

            <div className="flex-1 min-w-0 flex flex-col">
                <div className="flex justify-between items-start gap-2">
                    <div className="flex flex-col">
                        <h3 className="text-base sm:text-lg font-bold text-main group-hover:text-primary transition-colors truncate">{item.title}</h3>
                        {item.selectedVariant && (
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mt-0.5">{item.selectedVariant.label}</span>
                        )}
                    </div>
                    <button onClick={remove} className="text-muted hover:text-danger transition-colors p-1.5 -mr-1.5 -mt-1.5 rounded-full hover:bg-danger/10 cursor-pointer shrink-0">
                        <Trash2 size={16} />
                    </button>
                </div>

                <p className="text-xs text-muted line-clamp-1 mt-0.5 pr-2">{item.description}</p>

                {item.dealItems && item.dealItems.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                        {item.dealItems.map((dItem, idx) => (
                            <div key={idx} className="flex items-center gap-1 bg-dark/5 px-1.5 py-0.5 rounded-md border border-dark/10">
                                <span className="text-[9px] font-bold text-main">
                                    {dItem.quantity}x {dItem.productTitle}
                                </span>
                                {dItem.variantLabel && (
                                    <span className="text-[8px] font-black text-primary/60 uppercase tracking-tighter">
                                        ({dItem.variantLabel})
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {item.tags?.includes('Bestseller') && (
                    <div className="flex items-center gap-1.5 text-[10px] text-primary bg-primary/10 w-fit px-1.5 py-0.5 rounded-full border border-primary/20 mt-1">
                        <Sparkles size={10} /> Chef's Choice
                    </div>
                )}

                <div className="flex items-center justify-between mt-3">
                    <span className="text-primary font-black font-mono text-base">{item.price.toFixed(2)}</span>
                    
                    <div className="flex items-center gap-3 bg-dark/50 rounded-full px-2 py-1 border border-dark/10">
                        <button onClick={decrement} className="text-muted hover:text-primary hover:bg-dark/10 rounded-full w-6 h-6 flex items-center justify-center transition-colors cursor-pointer">
                            <Minus size={14} />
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
                            className="bg-transparent text-main font-bold w-6 text-center text-sm focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button onClick={increment} className="text-primary hover:bg-dark/10 rounded-full w-6 h-6 flex items-center justify-center transition-colors cursor-pointer">
                            <Plus size={14} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

