import type { FC } from 'react';
import type { MenuItem, Variant } from '../../../types/menu';
import { useCartStore } from '../../../store/useCartStore';

interface VariantSelectionModalProps {
    item: MenuItem;
    onClose: () => void;
    onSelect: (variant: Variant) => void;
}

const VariantSelectionModal: FC<VariantSelectionModalProps> = ({ item, onClose, onSelect }) => {
    const cart = useCartStore(state => state.items);

    const getCount = (variantId: string) => {
        const cartItem = cart.find(i => i.id === item.id && i.selectedVariant?.id === variantId);
        return cartItem?.quantity || 0;
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose}></div>
            <div className="relative bg-surface border border-white/10 w-full max-w-sm rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 fade-in duration-300">
                <div className="p-8 border-b border-white/5 flex justify-between items-center bg-surface">
                    <div>
                        <h2 className="text-xl font-bold text-main tracking-tight italic uppercase">Select Options</h2>
                        <p className="text-[10px] text-primary font-black uppercase tracking-widest mt-1 opacity-70">{item.title}</p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-white/5 flex items-center justify-center text-muted transition-colors cursor-pointer border border-white/5">
                        <span className="material-symbols-outlined text-lg">close</span>
                    </button>
                </div>

                <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
                    {item.variants?.map((variant) => {
                        const count = getCount(variant.id);
                        return (
                            <button
                                key={variant.id}
                                disabled={!variant.isAvailable}
                                onClick={(e) => {
                                    e.preventDefault();
                                    onSelect(variant);
                                }}
                                className={`w-full relative flex items-center justify-between p-5 rounded-2xl transition-all duration-300 group overflow-hidden ${variant.isAvailable
                                    ? 'bg-darker border border-white/5 hover:border-primary/50 hover:bg-primary/5 cursor-pointer hover:translate-x-1'
                                    : 'bg-dark/5 border border-white/5 opacity-40 cursor-not-allowed'
                                    }`}
                            >
                                {count > 0 && (
                                    <div className="absolute top-0 right-0 bg-primary text-white text-[9px] font-black px-3 py-1 rounded-bl-xl shadow-lg animate-in zoom-in duration-300">
                                        {count} IN CART
                                    </div>
                                )}
                                <div className="flex flex-col items-start">
                                    <span className={`font-bold uppercase tracking-widest text-[11px] group-hover:text-primary transition-colors ${variant.isAvailable ? 'text-main' : 'text-muted'}`}>{variant.label}</span>
                                    {!variant.isAvailable && <span className="text-[8px] font-black text-red-500 uppercase mt-1 tracking-tighter">Temporarily Out</span>}
                                </div>
                                <span className={`font-mono font-bold text-sm ${variant.isAvailable ? 'text-primary' : 'text-muted'}`}>{variant.price.toFixed(0)}</span>
                            </button>
                        );
                    })}
                </div>

                <div className="p-6 bg-black/40 border-t border-white/5 flex flex-col gap-4">
                    <button
                        onClick={onClose}
                        className="w-full h-12 rounded-full bg-primary text-white text-[11px] font-black uppercase tracking-[0.2em] shadow-lg shadow-primary/20 hover:bg-primary-light hover:scale-[1.02] transition-all cursor-pointer"
                    >
                        Done / Close
                    </button>
                    <p className="text-[9px] text-muted font-black uppercase tracking-[0.2em] text-center">Crafted for your perfect taste</p>
                </div>
            </div>
        </div>
    );
};

export default VariantSelectionModal;
