import type { FC } from 'react';
import { X, Plus } from 'lucide-react';
import type { MenuItem, Variant } from './types';

interface VariantSelectionModalProps {
    item: MenuItem;
    onClose: () => void;
    onSelect: (variant: Variant) => void;
    cart: any[];
}

const VariantSelectionModal: FC<VariantSelectionModalProps> = ({ item, onClose, onSelect, cart }) => {
    const getCount = (variantId: string) => {
        const cartItem = cart.find(i => i.id === item.id && i.selectedVariant?.id === variantId);
        return cartItem?.quantity || 0;
    };
    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-dark/80 backdrop-blur-sm cursor-default"
            onClick={onClose}
        >
            <div
                className="bg-surface border border-border-subtle w-full max-w-md rounded-3xl overflow-hidden shadow-2xl flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface">
                    <div>
                        <h2 className="text-xl font-black text-text-main uppercase tracking-tighter">Select Variant</h2>
                        <p className="text-[10px] text-primary font-black uppercase tracking-widest">{item.title}</p>
                    </div>
                    <button onClick={onClose} className="size-10 rounded-full hover:bg-surface-light flex items-center justify-center text-text-muted transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-4 space-y-3 flex-1 overflow-y-auto max-h-[60vh] custom-scrollbar">
                    {item.variants?.map((variant) => {
                        const count = getCount(variant.id);
                        return (
                            <button
                                key={variant.id}
                                disabled={!variant.isAvailable}
                                onClick={() => onSelect(variant)}
                                className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all relative overflow-hidden group border ${variant.isAvailable
                                    ? 'bg-surface-light border-border-subtle hover:border-primary/50 cursor-pointer active:scale-95'
                                    : 'bg-surface-lighter border-border-subtle opacity-50 cursor-not-allowed'
                                    }`}
                            >
                                {count > 0 && (
                                    <div className="absolute top-0 right-0 bg-primary text-black text-[10px] font-black px-3 py-1 rounded-bl-xl shadow-lg animate-in zoom-in duration-300">
                                        {count} IN CART
                                    </div>
                                )}
                                <div className="flex flex-col items-start">
                                    <span className="font-black uppercase tracking-widest text-xs text-text-main group-hover:text-primary transition-colors">{variant.label}</span>
                                    <span className="font-mono font-bold text-text-muted mt-1">Rs. {variant.price.toFixed(0)}</span>
                                    {!variant.isAvailable && <span className="text-[7px] font-black text-red-500 uppercase mt-1 tracking-tighter">Temporarily Unavailable</span>}
                                </div>
                                <div className={`size-10 rounded-xl flex items-center justify-center transition-all bg-surface-lighter group-hover:bg-primary group-hover:text-black group-active:scale-90`}>
                                    <Plus className="w-5 h-5" />
                                </div>
                            </button>
                        );
                    })}
                </div>

                <div className="p-4 bg-dark/40 border-t border-border-subtle flex flex-col gap-3">
                    <button
                        onClick={onClose}
                        className="w-full py-4 rounded-2xl bg-primary text-black font-black uppercase tracking-[0.2em] text-xs hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-primary/10"
                    >
                        DONE / CLOSE
                    </button>
                    <p className="text-[8px] text-text-muted font-black uppercase tracking-[0.3em]">Items are added as you click</p>
                </div>
            </div>
        </div>
    );
};

export default VariantSelectionModal;
