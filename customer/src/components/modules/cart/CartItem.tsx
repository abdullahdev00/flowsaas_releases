import { useCartStore } from '../../../store/useCartStore';
import type { CartItem as CartItemType } from '../../../store/useCartStore';

interface CartItemProps {
    item: CartItemType;
}

export default function CartItem({ item }: CartItemProps) {
    const { updateQuantity, removeItem } = useCartStore();

    const increment = () => updateQuantity(item.id, item.quantity + 1);
    const decrement = () => updateQuantity(item.id, item.quantity - 1);
    const remove = () => removeItem(item.id);

    return (
        <div className="group relative flex flex-col sm:flex-row items-center gap-6 bg-surface p-5 rounded-3xl border border-white/5 hover:border-primary/20 transition-all duration-300 hover:bg-surface-light/50">
            <div className="w-full sm:w-32 h-48 sm:h-32 rounded-2xl bg-cover bg-center shrink-0 shadow-lg" style={{ backgroundImage: `url("${item.imageUrl}")` }}></div>

            <div className="flex-1 w-full flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="flex flex-col gap-2">
                    <h3 className="text-xl font-bold text-white group-hover:text-primary transition-colors">{item.title}</h3>
                    <p className="text-sm text-gray-400">{item.description}</p>
                    {item.tags?.includes('Bestseller') && (
                        <div className="flex items-center gap-2 text-xs text-primary bg-primary/10 w-fit px-2 py-1 rounded-full border border-primary/20">
                            <span className="material-symbols-outlined text-sm">star</span> Chef's Choice
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-between sm:gap-12 w-full sm:w-auto">
                    <div className="flex items-center gap-4 bg-black rounded-full px-4 py-2 border border-white/10 shadow-inner">
                        <button onClick={decrement} className="text-gray-400 hover:text-white hover:bg-white/10 rounded-full w-6 h-6 flex items-center justify-center transition-colors">
                            <span className="material-symbols-outlined text-sm">remove</span>
                        </button>
                        <span className="text-white font-bold w-4 text-center">{item.quantity}</span>
                        <button onClick={increment} className="text-gray-400 hover:text-white hover:bg-white/10 rounded-full w-6 h-6 flex items-center justify-center transition-colors">
                            <span className="material-symbols-outlined text-sm">add</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-6">
                        <span className="text-lg font-bold text-white">${(item.price * item.quantity).toFixed(2)}</span>
                        <button onClick={remove} className="text-gray-600 hover:text-red-500 transition-colors p-2 rounded-full hover:bg-red-500/10">
                            <span className="material-symbols-outlined">delete</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
