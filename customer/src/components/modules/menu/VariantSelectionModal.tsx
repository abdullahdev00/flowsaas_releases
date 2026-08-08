import { useState, type FC } from 'react';
import type { MenuItem, Variant, Flavor } from '../../../types/menu';
import { useCartStore, getCartItemId } from '../../../store/useCartStore';
import { X, Check, Plus, Minus } from 'lucide-react';

interface VariantSelectionModalProps {
    item: MenuItem;
    onClose: () => void;
    onSelect: (variant?: Variant, flavor?: Flavor) => void;
}

const VariantSelectionModal: FC<VariantSelectionModalProps> = ({ item, onClose, onSelect }) => {
    const cart = useCartStore(state => state.items);
    const updateQuantity = useCartStore(state => state.updateQuantity);

    const [selectedVariant, setSelectedVariant] = useState<Variant | undefined>(
        item.variants && item.variants.length > 0 ? item.variants.find(v => v.isAvailable) : undefined
    );
    const [selectedFlavor, setSelectedFlavor] = useState<Flavor | undefined>(
        item.flavors && item.flavors.length > 0 ? item.flavors.find(f => f.isAvailable) : undefined
    );

    const getVariantCount = (variantId: string) => {
        return cart
            .filter(i => i.id === item.id && i.selectedVariant?.id === variantId)
            .reduce((sum, i) => sum + i.quantity, 0);
    };

    const getFlavorCount = (flavorId: string) => {
        return cart
            .filter(i => i.id === item.id && i.selectedFlavor?.id === flavorId)
            .reduce((sum, i) => sum + i.quantity, 0);
    };

    const getTotalCount = () => {
        return cart
            .filter(i => i.id === item.id)
            .reduce((sum, i) => sum + i.quantity, 0);
    };

    const handleVariantClick = (variant: Variant) => {
        if (!variant.isAvailable) return;
        setSelectedVariant(variant);
        onSelect(variant, selectedFlavor);
    };

    const handleFlavorClick = (flavor: Flavor) => {
        if (!flavor.isAvailable) return;
        setSelectedFlavor(flavor);
    };

    const handleDecrementVariant = (variantId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();
        const cartItem = cart.find(i => i.id === item.id && i.selectedVariant?.id === variantId);
        if (cartItem) {
            const cartItemId = getCartItemId(cartItem, cartItem.selectedVariant, cartItem.selectedFlavor, cartItem.selectedSelections);
            updateQuantity(cartItemId, cartItem.quantity - 1);
        }
    };

    const totalInCart = getTotalCount();

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/30 backdrop-blur-sm transition-opacity" onClick={onClose}></div>
            <div className="relative bg-surface border border-main/10 w-full max-w-sm rounded-[2rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 fade-in duration-300">
                <div className="px-6 py-4 border-b border-main/10 flex justify-between items-center bg-surface">
                    <div>
                        <h2 className="text-base font-black text-main tracking-tight italic uppercase">Select Options</h2>
                        <p className="text-[10px] text-primary font-bold uppercase tracking-widest mt-0.5 opacity-80">{item.title}</p>
                    </div>
                    <button onClick={onClose} className="size-8 rounded-full hover:bg-surface-light flex items-center justify-center text-muted transition-colors cursor-pointer border border-main/10">
                        <X size={16} />
                    </button>
                </div>

                <div className="p-5 space-y-5 max-h-[60vh] overflow-y-auto custom-scrollbar">
                    {/* Variants Section */}
                    {item.variants && item.variants.length > 0 && (
                        <div className="space-y-2.5">
                            <h3 className="text-[10px] font-black text-muted uppercase tracking-widest ml-1 italic">Choose Size / Variant</h3>
                            <div className="grid grid-cols-1 gap-2">
                                {item.variants.map((variant) => {
                                    const count = getVariantCount(variant.id);
                                    const isSelected = selectedVariant?.id === variant.id;
                                    return (
                                        <div
                                            key={variant.id}
                                            onClick={() => handleVariantClick(variant)}
                                            className={`w-full relative flex items-center justify-between p-3.5 rounded-xl transition-all duration-300 group overflow-hidden ${!variant.isAvailable
                                                ? 'bg-surface-light/50 border border-main/5 opacity-40 cursor-not-allowed'
                                                : isSelected 
                                                    ? 'bg-primary/10 border-primary cursor-pointer shadow-sm'
                                                    : 'bg-surface-light border border-main/10 hover:border-primary/50 hover:bg-primary/5 cursor-pointer'
                                                }`}
                                        >
                                            {count > 0 && (
                                                <div className="absolute top-0 right-0 bg-primary text-black text-[9px] font-black px-2.5 py-0.5 rounded-bl-lg shadow-md animate-in zoom-in duration-300 flex items-center gap-1">
                                                    <span>{count} IN CART</span>
                                                </div>
                                            )}
                                            <div className="flex flex-col items-start pr-8">
                                                <span className={`font-bold uppercase tracking-widest text-[11px] italic transition-colors ${!variant.isAvailable ? 'text-muted' : isSelected ? 'text-primary font-black' : 'text-main group-hover:text-primary'}`}>{variant.label}</span>
                                                {!variant.isAvailable ? (
                                                    <span className="text-[8px] font-black text-danger uppercase mt-0.5 tracking-tighter italic">Temporarily Out</span>
                                                ) : (
                                                    <span className="text-[8px] font-bold text-muted/60 uppercase mt-0.5 tracking-tighter italic">Tap to add</span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {count > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handleDecrementVariant(variant.id, e)}
                                                        className="size-6 rounded-full bg-surface border border-main/20 text-main flex items-center justify-center hover:bg-danger hover:text-white hover:border-danger transition-all cursor-pointer z-10"
                                                        title="Remove one"
                                                    >
                                                        <Minus size={10} strokeWidth={3} />
                                                    </button>
                                                )}
                                                <span className={`font-mono font-bold text-xs ${variant.isAvailable ? 'text-primary' : 'text-muted'}`}>{variant.price.toFixed(0)}</span>
                                                <div className={`size-6 rounded-full flex items-center justify-center transition-all ${count > 0 ? 'bg-primary text-black' : 'bg-surface-light border border-main/10 text-muted group-hover:bg-primary group-hover:text-black group-hover:border-primary'}`}>
                                                    <Plus size={12} strokeWidth={3} />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Flavors Section */}
                    {item.flavors && item.flavors.length > 0 && (
                        <div className="space-y-2.5">
                            <h3 className="text-[10px] font-black text-muted uppercase tracking-widest ml-1 italic">Choose Flavor</h3>
                            <div className="grid grid-cols-2 gap-2">
                                {item.flavors.map((flavor) => {
                                    const count = getFlavorCount(flavor.id);
                                    const isSelected = selectedFlavor?.id === flavor.id;
                                    return (
                                        <button
                                            key={flavor.id}
                                            disabled={!flavor.isAvailable}
                                            onClick={(e) => {
                                                e.preventDefault();
                                                handleFlavorClick(flavor);
                                            }}
                                            className={`relative flex items-center justify-between p-3 rounded-xl transition-all duration-300 group overflow-hidden ${!flavor.isAvailable
                                                ? 'bg-surface-light/50 border border-main/5 opacity-40 cursor-not-allowed'
                                                : isSelected 
                                                    ? 'bg-primary/10 border-primary cursor-pointer shadow-sm'
                                                    : 'bg-surface-light border border-main/10 hover:border-primary/50 hover:bg-primary/5 cursor-pointer'
                                                }`}
                                        >
                                            {count > 0 && (
                                                <div className="absolute top-0 right-0 bg-primary text-black text-[8px] font-black px-2 py-0.5 rounded-bl-lg shadow-md animate-in zoom-in duration-300">
                                                    {count} IN CART
                                                </div>
                                            )}
                                            <span className={`font-bold uppercase tracking-widest text-[10px] italic transition-colors truncate text-left ${!flavor.isAvailable ? 'text-muted' : isSelected ? 'text-primary font-black' : 'text-main group-hover:text-primary'}`}>{flavor.label}</span>
                                            {isSelected && (
                                                <div className="size-4 shrink-0 rounded-full bg-primary flex items-center justify-center text-black ml-2">
                                                    <Check size={10} strokeWidth={4} />
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-5 bg-surface-light border-t border-main/10 flex flex-col gap-3">
                    <button
                        onClick={onClose}
                        className="w-full h-11 rounded-full bg-primary text-black text-[11px] font-black uppercase tracking-[0.2em] shadow-lg shadow-primary/20 hover:bg-primary-light hover:scale-[1.02] transition-all cursor-pointer italic flex items-center justify-center gap-2"
                    >
                        <Check size={16} strokeWidth={3} />
                        {totalInCart > 0 ? `DONE (${totalInCart} IN CART)` : 'CLOSE'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default VariantSelectionModal;